'use client'

import { create } from 'zustand'
import type {
  Dir,
  Entity,
  GridData,
  Holder,
  MatchResult,
  Phase,
  Settings,
  PowerUp,
  PowerType,
  GameMode,
  PlayerCount,
  Personality,
  Difficulty,
  RoundState,
  ComboState,
  MatchStats,
  Grade,
  GameSnapshot,
  Skin,
} from './game/types'
import {
  botCooldown,
  DEFAULT_SETTINGS,
  fuseDuration,
  playerCooldown,
  DASH_COOLDOWN,
  arenaSizeValue,
  POWERUP_INTERVAL,
  POWERUP_MAX_ON_BOARD,
  POWERUP_DURATION,
  SPEED_BOOST_DURATION,
  FREEZE_DURATION,
  DECOY_DURATION,
  SHRINK_INTERVAL,
  BO3_TARGET,
  ENDLESS_RESPAWN,
  SWAP_COOLDOWN,
  EXPLOSION_SEQUENCE,
  EXPLOSION_FREEZE,
  computeGrade,
  PERSONALITY_UNLOCK,
  SKIN_UNLOCK,
  THEME_UNLOCK,
  isUnlocked,
} from './game/settings'
import {
  generateGrid,
  mulberry32,
  resolveMove,
  resolveDash,
  spawnPositions,
  randomFreeCell,
  randomPowerType,
  adjacentFreeCell,
  isLethal,
  isCornerish,
  isAdjacent,
  type Cell,
} from './game/engine'
import { decideBotMove } from './game/bot'
import { sound } from './sound'
import {
  loadState,
  saveState,
  recordMatch,
  getDailySeed,
  getDefaultState,
  isUnlockedSkin,
  isUnlockedTheme,
  isUnlockedPersonality,
  type PersistState,
} from './game/persistence'
import type { Achievement } from './game/achievements'

export interface FxEvent {
  id: number
  kind: 'swap' | 'dash' | 'explosion' | 'pickup' | 'powerup' | 'shield'
  from: Cell
  to: Cell
  color?: string
  who?: 'player' | 'player2' | 'bot'
}

export interface ActiveEffects {
  shield: boolean
  speedUntil: number
  magnet: boolean
  decoyCell: { x: number; y: number } | null
}

let fxCounter = 0

function emptyEffects(): ActiveEffects {
  return { shield: false, speedUntil: 0, magnet: false, decoyCell: null }
}

function emptyStats(): MatchStats {
  return {
    swaps: 0,
    dashes: 0,
    jukeDodges: 0,
    closestCall: 99,
    timeSurvived: 0,
    everTagged: false,
    cornerWin: false,
    comebacks: 0,
    startedAt: 0,
  }
}

interface GameState {
  phase: Phase
  settings: Settings
  // persistence
  persist: PersistState
  // match state
  grid: GridData | null
  player: Entity
  player2: Entity | null
  bot: Entity | null
  bomb: { x: number; y: number; holder: Holder }
  fuse: number
  fuseTotal: number
  result: MatchResult | null
  grade: Grade | null
  countdown: number
  // power-ups
  powerUps: PowerUp[]
  nextPowerUpAt: number
  effects: { player: ActiveEffects; bot: ActiveEffects; player2: ActiveEffects; botFrozenUntil: number }
  // timing
  playerLastMoveAt: number
  player2LastMoveAt: number
  botLastMoveAt: number
  dashReadyAt: number
  p2DashReadyAt: number
  /** Swaps (bomb passes) are blocked until this performance.now() timestamp. */
  swapCooldownUntil: number
  lastTickSecond: number
  lastShrinkAt: number
  /** When >0, the shrink ring is in its warning phase (flashing border). Counts down via tick. */
  shrinkWarning: number
  matchStartAt: number
  /** Recent bot positions for anti-oscillation (last 6 cells). */
  botRecentPositions: Cell[]
  // combo / clutch
  combo: ComboState
  // per-match live stats
  matchStats: MatchStats
  // rounds (BO3)
  rounds: RoundState | null
  // fx
  fx: FxEvent | null
  fxSeq: number
  // hit-stop (freeze frame) until this performance.now() ms
  hitStopUntil: number
  // explosion sequence: flash + pending gameover
  explosionFlash: number
  pendingGameOver: {
    result: MatchResult
    grade: Grade
    stats: MatchStats
    outcome: ReturnType<typeof recordMatch> | null
    rounds: RoundState | null
    exploded: Cell
    loser: 'player' | 'player2' | 'bot'
  } | null
  pendingRoundOver: boolean
  // replay system
  replayBuffer: GameSnapshot[]
  replayBufferLen: number
  savedGameOver: { phase: Phase; result: MatchResult | null; grade: Grade | null; rounds: RoundState | null; lastRecordOutcome: ReturnType<typeof recordMatch> | null; matchStats: MatchStats } | null
  // Toast/popup system removed — no achievement, unlock, rank, streak,
  // trophy, combo, clutch, or progression popups are shown anywhere. The
  // game keeps its stats/unlocks/achievements in localStorage (for the
  // CUSTOMIZE drawer's locked-state logic), but never surfaces them as
  // floating notifications or post-match cards.
  // settings ui
  muted: boolean
  // post-match
  lastRecordOutcome: ReturnType<typeof recordMatch> | null
  // actions
  setSettings: (patch: Partial<Settings>) => void
  hydratePersist: () => void
  startCountdown: () => void
  beginPlay: () => void
  tick: (dt: number) => void
  movePlayer: (dir: Dir, who?: 'player' | 'player2') => boolean
  dashPlayer: (dir: Dir, who?: 'player' | 'player2') => boolean
  triggerExplosion: (forcedHolder?: Holder) => void
  nextRound: () => void
  replay: () => void
  goHome: () => void
  toggleMute: () => void

  getSnapshot: () => GameSnapshot
  // replay actions
  recordReplayFrame: () => void
  startReplay: () => void
  loadReplayFrame: (snap: GameSnapshot) => void
  stopReplay: () => void
}

const EMPTY_ENTITY: Entity = { x: 0, y: 0, hasBomb: false, facing: 'right', id: 'player' }

function effectiveOpponent(s: Settings): Difficulty | Personality | null {
  return s.personality ?? s.difficulty
}

function freshMatch(
  settings: Settings,
  seed?: number,
): {
  grid: GridData
  player: Entity
  player2: Entity | null
  bot: Entity | null
  bomb: { x: number; y: number; holder: Holder }
} {
  const rng = seed != null ? mulberry32(seed) : Math.random
  const grid = generateGrid(settings.arenaSize, rng)
  const sp = spawnPositions(grid.size)
  const player: Entity = {
    x: sp.player.x,
    y: sp.player.y,
    hasBomb: false,
    facing: 'right',
    id: 'player',
  }
  if (settings.players === 2) {
    // P2 spawns at bot corner; bomb spawns on a random participant (50/50)
    const player2: Entity = {
      x: sp.bot.x,
      y: sp.bot.y,
      hasBomb: false,
      facing: 'left',
      id: 'player2',
    }
    let bomb: { x: number; y: number; holder: Holder }
    if (rng() < 0.5) {
      player.hasBomb = true
      bomb = { x: player.x, y: player.y, holder: 'player' }
    } else {
      player2.hasBomb = true
      bomb = { x: player2.x, y: player2.y, holder: 'player2' }
    }
    return { grid, player, player2, bot: null, bomb }
  }
  const bot: Entity = {
    x: sp.bot.x,
    y: sp.bot.y,
    hasBomb: false,
    facing: 'left',
    id: 'bot',
  }
  // Bomb spawns on a random participant (50/50 player or bot)
  let bomb: { x: number; y: number; holder: Holder }
  if (rng() < 0.5) {
    player.hasBomb = true
    bomb = { x: player.x, y: player.y, holder: 'player' }
  } else {
    bot.hasBomb = true
    bomb = { x: bot.x, y: bot.y, holder: 'bot' }
  }
  return { grid, player, player2: null, bot, bomb }
}

/**
 * Schedule the countdown sequence (3 beeps + beginPlay) using setTimeouts that
 * are independent of React's component lifecycle. The Countdown component can
 * unmount/remount during re-renders (e.g. when GameScreen re-renders), which
 * would clear its own timers, so the authoritative timers live here on the
 * store's `get` accessor. A subsequent call clears the previous timers first.
 *
 * This is shared by `startCountdown` (first match) AND `nextRound` (BO3 round
 * transitions) — without it, the countdown phase never advances to 'playing'.
 */
function scheduleCountdownTimers(get: () => GameState) {
  const slot = get as unknown as { _countdownTimers?: ReturnType<typeof setTimeout>[] }
  if (slot._countdownTimers) slot._countdownTimers.forEach(clearTimeout)
  const timers: ReturnType<typeof setTimeout>[] = []
  timers.push(setTimeout(() => sound.playCountdownBeep(false), 900))
  timers.push(setTimeout(() => sound.playCountdownBeep(false), 1800))
  timers.push(setTimeout(() => sound.playCountdownBeep(true), 2700))
  timers.push(setTimeout(() => { get().beginPlay() }, 3350))
  slot._countdownTimers = timers
}

export const useGame = create<GameState>((set, get) => ({
  phase: 'home',
  settings: DEFAULT_SETTINGS,
  persist: getDefaultState(),
  grid: null,
  player: { ...EMPTY_ENTITY },
  player2: null,
  bot: null,
  bomb: { x: 0, y: 0, holder: null },
  fuse: 0,
  fuseTotal: 0,
  result: null,
  grade: null,
  countdown: 3,
  powerUps: [],
  nextPowerUpAt: 0,
  effects: {
    player: emptyEffects(),
    bot: emptyEffects(),
    player2: emptyEffects(),
    botFrozenUntil: 0,
  },
  playerLastMoveAt: 0,
  player2LastMoveAt: 0,
  botLastMoveAt: 0,
  dashReadyAt: 0,
  p2DashReadyAt: 0,
  lastTickSecond: -1,
  lastShrinkAt: 0,
  shrinkWarning: 0,
  matchStartAt: 0,
  botRecentPositions: [],
  combo: { count: 0, lastSwapAt: 0, clutchShown: 0 },
  matchStats: emptyStats(),
  rounds: null,
  fx: null,
  fxSeq: 0,
  hitStopUntil: 0,
  swapCooldownUntil: 0,
  explosionFlash: 0,
  pendingGameOver: null,
  pendingRoundOver: false,
  replayBuffer: [],
  replayBufferLen: 0,
  savedGameOver: null,

  muted: false,
  lastRecordOutcome: null,

  setSettings: (patch) =>
    set((s) => {
      const next = { ...s.settings, ...patch }
      // clamp: daily mode forces seed; 2p hides opponent
      return { settings: next }
    }),

  hydratePersist: () => set({ persist: loadState() }),

  startCountdown: () => {
    // Clear any existing countdown timers from a previous match
    const existing = (get as unknown as { _countdownTimers?: ReturnType<typeof setTimeout>[] })._countdownTimers
    if (existing) existing.forEach(clearTimeout)
    const { settings, persist } = get()
    sound.init()
    sound.resume()
    sound.stopMusic()
    let seed: number | undefined
    if (settings.mode === 'daily') {
      const d = getDailySeed()
      seed = d.seed
    }
    const m = freshMatch(settings, seed)
    const total = fuseDuration(settings.matchSpeed, settings.mode, settings.fuseTime)
    const rounds =
      settings.mode === 'bo3'
        ? { round: 1, playerWins: 0, botWins: 0, target: BO3_TARGET }
        : null
    set({
      phase: 'countdown',
      grid: m.grid,
      player: m.player,
      player2: m.player2,
      bot: m.bot,
      bomb: m.bomb,
      fuse: total,
      fuseTotal: total,
      result: null,
      grade: null,
      countdown: 3,
      powerUps: [],
      nextPowerUpAt: 0,
      effects: {
        player: emptyEffects(),
        bot: emptyEffects(),
        player2: emptyEffects(),
        botFrozenUntil: 0,
      },
      playerLastMoveAt: 0,
      player2LastMoveAt: 0,
      botLastMoveAt: 0,
      dashReadyAt: 0,
      p2DashReadyAt: 0,
      lastTickSecond: -1,
      lastShrinkAt: 0,
      shrinkWarning: 0,
      matchStartAt: 0,
      botRecentPositions: [],
      combo: { count: 0, lastSwapAt: 0, clutchShown: 0 },
      matchStats: emptyStats(),
      rounds,
      fx: null,
      hitStopUntil: 0,
      swapCooldownUntil: 0,
      explosionFlash: 0,
      pendingGameOver: null,
      pendingRoundOver: false,
      replayBuffer: [],
      replayBufferLen: 0,
      savedGameOver: null,
      lastRecordOutcome: null,
    })
    void persist

    // Schedule countdown beeps + beginPlay (shared with nextRound so BO3
    // round transitions resume play correctly).
    scheduleCountdownTimers(get)
  },

  beginPlay: () => {
    sound.startMusic()
    sound.setIntensity(0)
    // Use a single timestamp for all three so shrink mode can't fire
    // instantly (lastShrinkAt must be a real "now", not 0).
    const t = performance.now()
    set({
      phase: 'playing',
      botLastMoveAt: t + 250,
      matchStartAt: t,
      nextPowerUpAt: t + 2500,
      lastShrinkAt: t,
    })
  },

  tick: (dt) => {
    const s = get()
    const now = performance.now()
    // --- exploding phase: freeze, then decay flash, then resolve ---
    if (s.phase === 'exploding') {
      if (now < s.hitStopUntil) return
      const freezeEnd = s.hitStopUntil
      const elapsedSinceFreeze = (now - freezeEnd) / 1000
      const flash = Math.max(0, 1 - elapsedSinceFreeze / EXPLOSION_SEQUENCE)
      if (flash > 0) {
        set({ explosionFlash: flash } as Partial<GameState>)
        return
      }
      const pending = s.pendingGameOver
      set({ explosionFlash: 0 })
      if (pending) {
        if (s.pendingRoundOver) {
          set({ phase: 'roundover', rounds: pending.rounds, pendingGameOver: null, pendingRoundOver: false, hitStopUntil: 0 })
        } else if (pending.outcome) {
          set({ phase: 'gameover', result: pending.result, grade: pending.grade, rounds: pending.rounds, persist: pending.outcome.newState, lastRecordOutcome: pending.outcome, pendingGameOver: null, pendingRoundOver: false, hitStopUntil: 0 })
        } else {
          set({ phase: 'gameover', result: pending.result, grade: pending.grade, rounds: pending.rounds, pendingGameOver: null, pendingRoundOver: false, hitStopUntil: 0 })
        }
      } else {
        set({ phase: 'gameover', pendingRoundOver: false })
      }
      return
    }

    if (s.phase !== 'playing' || !s.grid) return
    // hit-stop freeze frame: skip simulation but keep rendering
    if (now < s.hitStopUntil) return

    // Decay any lingering explosion flash (Endless mode sets flash=1 but
    // stays in 'playing' phase, so the 'exploding' branch won't handle it).
    if (s.explosionFlash > 0) {
      const flashDecay = dt / 0.5 // decay over 0.5s
      const flash = Math.max(0, s.explosionFlash - flashDecay)
      set({ explosionFlash: flash } as Partial<GameState>)
    }

    // --- fuse ---
    let fuse = s.fuse - dt
    const total = s.fuseTotal
    const intensity = Math.max(0, Math.min(1, 1 - fuse / total))
    sound.setIntensity(intensity)

    // closest-call tracking while player holds bomb
    let matchStats = s.matchStats
    if (s.bomb.holder === 'player' && fuse < matchStats.closestCall) {
      matchStats = { ...matchStats, closestCall: Math.max(0, fuse), everTagged: true }
    } else if (s.bomb.holder === 'player' && !matchStats.everTagged) {
      matchStats = { ...matchStats, everTagged: true }
    }
    // accumulate time survived
    matchStats = { ...matchStats, timeSurvived: (now - s.matchStartAt) / 1000 }

    const sec = Math.ceil(fuse)
    if (sec !== s.lastTickSecond) {
      if (sec <= 3 && sec > 0) sound.playTick()
      set({ lastTickSecond: sec, matchStats })
    } else {
      set({ matchStats })
    }

    if (fuse <= 0) {
      fuse = 0
      set({ fuse: 0 })
      get().triggerExplosion()
      return
    }

    // --- power-up spawning ---
    let powerUps = s.powerUps
    let nextPowerUpAt = s.nextPowerUpAt
    if (
      now >= nextPowerUpAt &&
      powerUps.length < POWERUP_MAX_ON_BOARD &&
      s.settings.mode !== 'timeattack'
    ) {
      const occ: Cell[] = [
        { x: s.player.x, y: s.player.y },
        { x: s.bomb.x, y: s.bomb.y },
      ]
      if (s.bot) occ.push({ x: s.bot.x, y: s.bot.y })
      if (s.player2) occ.push({ x: s.player2.x, y: s.player2.y })
      occ.push(...powerUps.map((p) => ({ x: p.x, y: p.y })))
      const cell = randomFreeCell(s.grid, occ)
      if (cell) {
        const pu: PowerUp = {
          id: fxCounter++ + 100000,
          x: cell.x,
          y: cell.y,
          type: randomPowerType(),
          spawnedAt: now,
        }
        powerUps = [...powerUps, pu]
        nextPowerUpAt = now + POWERUP_INTERVAL
      } else {
        nextPowerUpAt = now + 1500
      }
    }
    // expire old powerups
    if (powerUps.some((p) => now - p.spawnedAt > POWERUP_DURATION)) {
      powerUps = powerUps.filter((p) => now - p.spawnedAt <= POWERUP_DURATION)
    }

    // --- shrink mode ---
    let grid = s.grid
    let lastShrinkAt = s.lastShrinkAt
    let shrinkWarning = s.shrinkWarning
    const SHRINK_WARN_DURATION = 1.5 // seconds of flashing warning before ring activates
    if (s.settings.mode === 'shrink') {
      const timeSinceShrink = now - lastShrinkAt
      const shrinkTimeSec = timeSinceShrink / 1000
      const shrinkIntervalSec = SHRINK_INTERVAL / 1000
      // Start warning phase 1.5s before the shrink interval expires
      if (shrinkWarning <= 0 && shrinkTimeSec >= shrinkIntervalSec - SHRINK_WARN_DURATION && (grid.shrinkRing ?? 0) < Math.floor(grid.size / 2) - 1) {
        shrinkWarning = SHRINK_WARN_DURATION
      }
      // Decay warning timer
      if (shrinkWarning > 0) {
        shrinkWarning = Math.max(0, shrinkWarning - dt)
      }
      // When the full interval has elapsed, activate the ring
      if (timeSinceShrink >= SHRINK_INTERVAL) {
        const ring = (grid.shrinkRing ?? 0) + 1
        shrinkWarning = 0
        // don't shrink past half
        if (ring < Math.floor(grid.size / 2)) {
          grid = { ...grid, shrinkRing: ring }
        }
        lastShrinkAt = now
        // lethal check: if player on lethal -> lose; if bot on lethal -> win-ish (bot dies)
        if (isLethal(grid, s.player.x, s.player.y)) {
          set({ grid, powerUps, nextPowerUpAt, lastShrinkAt, shrinkWarning, fuse })
          get().triggerExplosion('player')
          return
        }
        if (s.bot && isLethal(grid, s.bot.x, s.bot.y)) {
          set({ grid, powerUps, nextPowerUpAt, lastShrinkAt, shrinkWarning, fuse })
          get().triggerExplosion('bot')
          return
        }
      }
    }

    // --- bot movement (1p only) ---
    const bc = botCooldown(
      s.settings.difficulty,
      s.settings.matchSpeed,
      s.settings.personality,
    )
    let bot = s.bot
    let player = s.player
    let player2 = s.player2
    let bomb = s.bomb
    let fx = s.fx
    let fxSeq = s.fxSeq
    let effects = s.effects
    let combo = s.combo

    if (bot && now - s.botLastMoveAt >= bc && now >= s.effects.botFrozenUntil) {
      // Clone the entities we may mutate BEFORE reading `opponent` from them —
      // otherwise `opponent` would alias the original s.player/s.player2 object
      // and the swap-cooldown check below could mutate live state mid-tick.
      bot = { ...bot }
      player = { ...player }
      if (player2) player2 = { ...player2 }
      bomb = { ...bomb }
      const opponent = player2 ?? player
      const dir = decideBotMove(
        {
          grid,
          bot: { x: bot.x, y: bot.y },
          player: { x: opponent.x, y: opponent.y },
          bombHolder: bomb.holder,
          bomb: { x: bomb.x, y: bomb.y },
          decoy: effects.bot.decoyCell,
          canSwap: now >= s.swapCooldownUntil,
          transfer: s.settings.transfer,
          recentPositions: s.botRecentPositions,
        },
        effectiveOpponent(s.settings),
      )
      if (dir) {
        const oppId = opponent.id
        let outcome = resolveMove(grid, bot, opponent, bomb, dir, 'bot', oppId, now >= s.swapCooldownUntil, s.settings.transfer)
        // If the chosen direction is blocked (wall/obstacle/opponent in touch
        // mode), try alternate directions before giving up. This prevents the
        // bot from repeatedly trying the same blocked direction every tick.
        if (outcome.kind === 'blocked') {
          const allDirs: Dir[] = ['up', 'down', 'left', 'right']
          for (const altDir of allDirs) {
            if (altDir === dir) continue
            // Reset bot/opponent/bomb to pre-move state for the retry
            bot = { ...s.bot! }
            player = { ...s.player }
            if (player2) player2 = s.player2 ? { ...s.player2 } : null
            bomb = { ...s.bomb }
            outcome = resolveMove(grid, bot, opponent, bomb, altDir, 'bot', oppId, now >= s.swapCooldownUntil, s.settings.transfer)
            if (outcome.kind !== 'blocked') break
          }
        }
        if (outcome.kind === 'blocked') {
          // All directions blocked — retry soon
          set({
            bot,
            player,
            player2,
            bomb,
            botLastMoveAt: now + bc * 0.3,
            fuse,
            fx,
            fxSeq,
            grid,
            powerUps,
            nextPowerUpAt,
            lastShrinkAt,
            shrinkWarning,
            effects,
            combo,
            matchStats,
          })
          return
        }
        // Bot actually moved — track position for anti-oscillation
        const newBotPos = { x: bot.x, y: bot.y }
        const updatedRecent = [...s.botRecentPositions, newBotPos].slice(-6)
        if (outcome.kind === 'swap') {
          fxCounter++
          fx = {
            id: fxCounter,
            kind: 'swap',
            from: { x: opponent.x, y: opponent.y },
            to: { x: bot.x, y: bot.y },
            who: 'bot',
          }
          fxSeq = fxCounter
          sound.playWhoosh()
          vibrate(18)
          // hit-stop on swap + enforce swap cooldown
          set({ hitStopUntil: now + 70, swapCooldownUntil: now + SWAP_COOLDOWN } as Partial<GameState>)
          combo = { ...combo, count: combo.count + 1, lastSwapAt: now }
          matchStats = { ...matchStats, swaps: matchStats.swaps + 1 }
        }
        // bot powerup pickup
        const picked = powerUps.find((p) => p.x === bot!.x && p.y === bot!.y)
        if (picked) applyPowerUp(get, set, picked, 'bot')
        set({
          bot,
          player,
          player2,
          bomb,
          botLastMoveAt: now,
          fuse,
          fx,
          fxSeq,
          grid,
          powerUps,
          nextPowerUpAt,
          lastShrinkAt,
          shrinkWarning,
          botRecentPositions: updatedRecent,
          effects,
          combo,
          matchStats,
        })
        return
      }
      // dir was null — bot didn't move, just update timing
      set({
        bot,
        player,
        player2,
        bomb,
        botLastMoveAt: now,
        fuse,
        fx,
        fxSeq,
        grid,
        powerUps,
        nextPowerUpAt,
        lastShrinkAt,
        shrinkWarning,
        effects,
        combo,
        matchStats,
      })
      return
    }

    set({
      fuse,
      grid,
      powerUps,
      nextPowerUpAt,
      lastShrinkAt,
      shrinkWarning,
    })
  },

  movePlayer: (dir, who = 'player') => {
    const s = get()
    if (s.phase !== 'playing' || !s.grid) return false
    const now = performance.now()
    if (now < s.hitStopUntil) return false

    const moverId: 'player' | 'player2' = who
    const mover =
      moverId === 'player' ? { ...s.player } : s.player2 ? { ...s.player2 } : null
    if (!mover) return false
    const opponent =
      moverId === 'player'
        ? s.player2
          ? { ...s.player2 }
          : s.bot
            ? { ...s.bot }
            : null
        : { ...s.player }
    if (!opponent) return false

    const boost = now < s.effects[moverId].speedUntil
    const cd = playerCooldown(s.settings.matchSpeed, boost)
    const lastAt = moverId === 'player' ? s.playerLastMoveAt : s.player2LastMoveAt
    if (now - lastAt < cd) return false

    const bomb = { ...s.bomb }
    const oppId = opponent.id
    const outcome = resolveMove(s.grid, mover, opponent, bomb, dir, moverId, oppId, now >= s.swapCooldownUntil, s.settings.transfer)
    if (outcome.kind === 'blocked') return false

    let fx = s.fx
    let fxSeq = s.fxSeq
    let combo = s.combo
    let matchStats = s.matchStats
    const effects = s.effects

    if (outcome.kind === 'swap') {
      fxCounter++
      fx = {
        id: fxCounter,
        kind: 'swap',
        from: { x: opponent.x, y: opponent.y },
        to: { x: mover.x, y: mover.y },
        who: moverId,
      }
      fxSeq = fxCounter
      sound.playWhoosh()
      vibrate(18)
      set({ hitStopUntil: now + 70, swapCooldownUntil: now + SWAP_COOLDOWN } as Partial<GameState>)
      matchStats = { ...matchStats, swaps: matchStats.swaps + 1 }
      // combo + clutch detection
      const sinceLast = now - combo.lastSwapAt
      const newCount = sinceLast < 4000 ? combo.count + 1 : 1
      combo = { ...combo, count: newCount, lastSwapAt: now }
      // clutch: swap in final 1s (track comeback stat, no popup)
      if (s.fuse <= 1 && s.fuse > 0) {
        matchStats = { ...matchStats, comebacks: matchStats.comebacks + 1 }
        sound.playCountdownBeep(true)
        vibrate([30, 20, 30])
      }
    } else if (outcome.kind === 'pickup') {
      fxCounter++
      fx = {
        id: fxCounter,
        kind: 'pickup',
        from: { x: mover.x, y: mover.y },
        to: { x: mover.x, y: mover.y },
        who: moverId,
      }
      fxSeq = fxCounter
    }

    // powerup pickup
    const picked = s.powerUps.find((p) => p.x === mover.x && p.y === mover.y)
    if (picked) applyPowerUp(get, set, picked, moverId)

    const patch: Partial<GameState> = {
      fx,
      fxSeq,
      combo,
      bomb,
      matchStats,
      hitStopUntil: s.hitStopUntil,
    }
    if (moverId === 'player') {
      patch.player = mover
      patch.bot = opponent.id === 'bot' ? opponent : s.bot
      patch.player2 = opponent.id === 'player2' ? opponent : s.player2
      patch.playerLastMoveAt = now
    } else {
      patch.player2 = mover
      patch.player = opponent
      patch.player2LastMoveAt = now
    }
    set(patch)
    return true
  },

  dashPlayer: (dir, who = 'player') => {
    const s = get()
    if (s.phase !== 'playing' || !s.grid) return false
    const now = performance.now()
    if (now < s.hitStopUntil) return false
    const moverId: 'player' | 'player2' = who
    const readyAt = moverId === 'player' ? s.dashReadyAt : s.p2DashReadyAt
    if (now < readyAt) return false

    const mover =
      moverId === 'player' ? { ...s.player } : s.player2 ? { ...s.player2 } : null
    if (!mover) return false
    const opponent =
      moverId === 'player'
        ? s.player2
          ? { ...s.player2 }
          : s.bot
            ? { ...s.bot }
            : null
        : { ...s.player }
    if (!opponent) return false
    const bomb = { ...s.bomb }
    const start = { x: mover.x, y: mover.y }
    const oppId = opponent.id
    const outcomes = resolveDash(s.grid, mover, opponent, bomb, dir, moverId, oppId, now >= s.swapCooldownUntil, s.settings.transfer)
    if (outcomes.length === 0) return false

    // juke-dodge detection: if bot was adjacent before dash and not after
    let jukeDodges = 0
    if (s.bot) {
      const beforeDist = Math.abs(s.bot.x - start.x) + Math.abs(s.bot.y - start.y)
      const afterDist = Math.abs(s.bot.x - mover.x) + Math.abs(s.bot.y - mover.y)
      if (beforeDist === 1 && afterDist >= 2) jukeDodges = 1
    }

    let fx = s.fx
    let fxSeq = s.fxSeq
    let combo = s.combo
    let matchStats = { ...s.matchStats, dashes: s.matchStats.dashes + 1, jukeDodges: s.matchStats.jukeDodges + jukeDodges }
    const last = outcomes[outcomes.length - 1]
    if (last.kind === 'swap') {
      fxCounter++
      fx = {
        id: fxCounter,
        kind: 'swap',
        from: { x: opponent.x, y: opponent.y },
        to: { x: mover.x, y: mover.y },
        who: moverId,
      }
      fxSeq = fxCounter
      sound.playWhoosh()
      vibrate(20)
      set({ hitStopUntil: now + 70, swapCooldownUntil: now + SWAP_COOLDOWN } as Partial<GameState>)
      combo = { ...combo, count: combo.count + 1, lastSwapAt: now }
      matchStats = { ...matchStats, swaps: matchStats.swaps + 1 }
    } else {
      fxCounter++
      fx = {
        id: fxCounter,
        kind: 'dash',
        from: start,
        to: { x: mover.x, y: mover.y },
        who: moverId,
      }
      fxSeq = fxCounter
    }
    sound.playDash()
    vibrate(12)

    const picked = s.powerUps.find((p) => p.x === mover.x && p.y === mover.y)
    if (picked) applyPowerUp(get, set, picked, moverId)

    const patch: Partial<GameState> = {
      fx,
      fxSeq,
      combo,
      bomb,
      matchStats,
      dashReadyAt: moverId === 'player' ? now + DASH_COOLDOWN : s.dashReadyAt,
      p2DashReadyAt: moverId === 'player2' ? now + DASH_COOLDOWN : s.p2DashReadyAt,
      playerLastMoveAt: moverId === 'player' ? now : s.playerLastMoveAt,
      player2LastMoveAt: moverId === 'player2' ? now : s.player2LastMoveAt,
    }
    if (moverId === 'player') {
      patch.player = mover
      patch.bot = opponent.id === 'bot' ? opponent : s.bot
      patch.player2 = opponent.id === 'player2' ? opponent : s.player2
    } else {
      patch.player2 = mover
      patch.player = opponent
    }
    set(patch)
    return true
  },

  triggerExplosion: (forcedHolder) => {
    const s = get()
    if (s.phase === 'gameover' || s.phase === 'roundover') return
    if (!s.grid) return
    const holder = forcedHolder ?? s.bomb.holder
    const now = performance.now()

    // Shield absorbs one explosion: consume shield, pass bomb to opponent.
    if (holder === 'player' && s.effects.player.shield) {
      const opp = s.bot ?? s.player2
      if (opp) {
        const newEffects = {
          ...s.effects,
          player: { ...s.effects.player, shield: false },
        }
        fxCounter++
        sound.playWhoosh()
        vibrate([20, 30, 20])
        set({
          effects: newEffects,
          bomb: { x: opp.x, y: opp.y, holder: opp.id },
          player: { ...s.player, hasBomb: false },
          [opp.id === 'bot' ? 'bot' : 'player2']: { ...opp, hasBomb: true },
          fuse: Math.min(s.fuseTotal, s.fuse + 3),
          fx: {
            id: fxCounter,
            kind: 'shield',
            from: { x: s.player.x, y: s.player.y },
            to: { x: opp.x, y: opp.y },
            who: 'player',
          },
          fxSeq: fxCounter,
          hitStopUntil: now + 120,
        })
        return
      }
    }
    if (holder === 'bot' && s.bot && s.effects.bot.shield) {
      const newEffects = {
        ...s.effects,
        bot: { ...s.effects.bot, shield: false },
      }
      fxCounter++
      sound.playWhoosh()
      set({
        effects: newEffects,
        bomb: { x: s.player.x, y: s.player.y, holder: 'player' },
        bot: { ...s.bot, hasBomb: false },
        player: { ...s.player, hasBomb: true },
        fuse: Math.min(s.fuseTotal, s.fuse + 3),
        fx: {
          id: fxCounter,
          kind: 'shield',
          from: { x: s.bot!.x, y: s.bot!.y },
          to: { x: s.player.x, y: s.player.y },
          who: 'bot',
        },
        fxSeq: fxCounter,
        hitStopUntil: now + 120,
      })
      return
    }
    if (holder === 'player2' && s.player2 && s.effects.player2.shield) {
      const newEffects = {
        ...s.effects,
        player2: { ...s.effects.player2, shield: false },
      }
      fxCounter++
      sound.playWhoosh()
      set({
        effects: newEffects,
        bomb: { x: s.player.x, y: s.player.y, holder: 'player' },
        player2: { ...s.player2, hasBomb: false },
        player: { ...s.player, hasBomb: true },
        fuse: Math.min(s.fuseTotal, s.fuse + 3),
        fx: {
          id: fxCounter,
          kind: 'shield',
          from: { x: s.player2!.x, y: s.player2!.y },
          to: { x: s.player.x, y: s.player.y },
          who: 'player2',
        },
        fxSeq: fxCounter,
        hitStopUntil: now + 120,
      })
      return
    }

    // Real explosion.
    const loser = holder
    const winner =
      holder === 'player'
        ? s.bot
          ? 'bot'
          : s.player2
            ? 'player2'
            : null
        : holder === 'bot'
          ? 'player'
          : holder === 'player2'
            ? 'player'
            : null

    const result: MatchResult =
      loser === 'player'
        ? 'lose'
        : loser === 'bot' || loser === 'player2'
          ? 'win'
          : 'lose' // loose bomb at zero = player loses

    const exploded: Cell =
      loser === 'bot'
        ? { x: s.bot!.x, y: s.bot!.y }
        : loser === 'player2'
          ? { x: s.player2!.x, y: s.player2!.y }
          : { x: s.player.x, y: s.player.y }

    fxCounter++
    sound.stopMusic()
    sound.playExplosion()
    vibrate([60, 40, 80, 40, 120])

    // mode-specific handling
    const mode = s.settings.mode
    const timeSurvived = (now - s.matchStartAt) / 1000

    // build match stats from live tracking
    const liveStats = s.matchStats
    const stats: MatchStats = {
      swaps: liveStats.swaps,
      dashes: liveStats.dashes,
      jukeDodges: liveStats.jukeDodges,
      closestCall: liveStats.closestCall === 99 ? timeSurvived : liveStats.closestCall,
      timeSurvived,
      everTagged: liveStats.everTagged,
      cornerWin:
        loser === 'bot' || loser === 'player2'
          ? s.grid
            ? isCornerish(s.grid, exploded.x, exploded.y)
            : false
          : false,
      comebacks: liveStats.comebacks,
      startedAt: s.matchStartAt,
    }
    void winner

    // Endless: bot explodes → respawn bot + new bomb, no game over.
    // The bomb is reassigned to a random participant (50/50 player or respawned bot)
    // so the next leg starts with someone holding the bomb instead of a loose
    // center bomb. Stays in 'playing' phase but flashes the explosion overlay.
    if (mode === 'endless' && loser === 'bot' && s.bot) {
      // respawn
      const sp = spawnPositions(s.grid.size)
      const newBot: Entity = { ...s.bot!, x: sp.bot.x, y: sp.bot.y, hasBomb: false, facing: 'left' }
      const newPlayer = { ...s.player, hasBomb: false }
      let respawnBomb: { x: number; y: number; holder: Holder }
      let respawnBot = newBot
      if (Math.random() < 0.5) {
        newPlayer.hasBomb = true
        respawnBomb = { x: newPlayer.x, y: newPlayer.y, holder: 'player' }
      } else {
        respawnBot = { ...newBot, hasBomb: true }
        respawnBomb = { x: respawnBot.x, y: respawnBot.y, holder: 'bot' }
      }
      set({
        bot: respawnBot,
        player: newPlayer,
        bomb: respawnBomb,
        fuse: s.fuseTotal,
        effects: {
          ...s.effects,
          bot: emptyEffects(),
        },
        fx: {
          id: fxCounter,
          kind: 'explosion',
          from: exploded,
          to: exploded,
          who: 'bot',
        },
        fxSeq: fxCounter,
        hitStopUntil: now + 220,
        explosionFlash: 1,
      })
      return
    }

    // BO3: round over → check match end
    if (mode === 'bo3' && s.rounds) {
      const playerWonRound = loser === 'bot' || loser === 'player2'
      const newRounds: RoundState = {
        ...s.rounds,
        playerWins: s.rounds.playerWins + (playerWonRound ? 1 : 0),
        botWins: s.rounds.botWins + (playerWonRound ? 0 : 1),
      }
      const matchOver =
        newRounds.playerWins >= newRounds.target ||
        newRounds.botWins >= newRounds.target
      if (!matchOver) {
        // Round over but match continues — short explosion sequence, then roundover.
        set({
          phase: 'exploding',
          explosionFlash: 1,
          hitStopUntil: now + EXPLOSION_FREEZE * 1000,
          pendingGameOver: {
            result,
            grade: 'C',
            stats,
            outcome: null,
            rounds: newRounds,
            exploded,
            loser: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
          },
          pendingRoundOver: true,
          rounds: newRounds,
          fx: {
            id: fxCounter,
            kind: 'explosion',
            from: exploded,
            to: exploded,
            who: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
          },
          fxSeq: fxCounter,
        })
        return
      }
      const finalResult: MatchResult = newRounds.playerWins > newRounds.botWins ? 'win' : 'lose'
      const grade = computeGrade(
        finalResult,
        stats,
        effectiveOpponent(s.settings) ?? 'normal',
        mode,
      )
      const outcome = recordMatch({
        result: finalResult,
        grade,
        mode,
        difficulty: effectiveOpponent(s.settings),
        stats,
      })
      sound.stopMusic()
      set({
        phase: 'exploding',
        explosionFlash: 1,
        hitStopUntil: now + EXPLOSION_FREEZE * 1000,
        pendingGameOver: {
          result: finalResult,
          grade,
          stats,
          outcome,
          rounds: newRounds,
          exploded,
          loser: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
        },
        pendingRoundOver: false,
        rounds: newRounds,
        result: finalResult,
        grade,
        fx: {
          id: fxCounter,
          kind: 'explosion',
          from: exploded,
          to: exploded,
          who: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
        },
        fxSeq: fxCounter,
      })
      return
    }

    // standard / shrink / timeattack / daily
    const grade = computeGrade(
      result,
      stats,
      effectiveOpponent(s.settings) ?? 'normal',
      mode,
    )
    const outcome = recordMatch({
      result,
      grade,
      mode,
      difficulty: effectiveOpponent(s.settings),
      stats,
      dailyKey: mode === 'daily' ? getDailySeed().date : undefined,
    })
    set({
      phase: 'exploding',
      explosionFlash: 1,
      hitStopUntil: now + EXPLOSION_FREEZE * 1000,
      pendingGameOver: {
        result,
        grade,
        stats,
        outcome,
        rounds: s.rounds,
        exploded,
        loser: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
      },
      pendingRoundOver: false,
      result,
      grade,
      fx: {
        id: fxCounter,
        kind: 'explosion',
        from: exploded,
        to: exploded,
        who: (loser as 'player' | 'bot' | 'player2') ?? 'bot',
      },
      fxSeq: fxCounter,
    })
  },

  nextRound: () => {
    const { settings, persist } = get()
    const m = freshMatch(settings)
    const total = fuseDuration(settings.matchSpeed, settings.mode, settings.fuseTime)
    set({
      phase: 'countdown',
      grid: m.grid,
      player: m.player,
      player2: m.player2,
      bot: m.bot,
      bomb: m.bomb,
      fuse: total,
      fuseTotal: total,
      result: null,
      grade: null,
      countdown: 3,
      powerUps: [],
      nextPowerUpAt: 0,
      effects: {
        player: emptyEffects(),
        bot: emptyEffects(),
        player2: emptyEffects(),
        botFrozenUntil: 0,
      },
      playerLastMoveAt: 0,
      player2LastMoveAt: 0,
      botLastMoveAt: 0,
      dashReadyAt: 0,
      p2DashReadyAt: 0,
      lastTickSecond: -1,
      lastShrinkAt: 0,
      shrinkWarning: 0,
      matchStartAt: 0,
      botRecentPositions: [],
      combo: { count: 0, lastSwapAt: 0, clutchShown: 0 },
      matchStats: emptyStats(),
      fx: null,
      hitStopUntil: 0,
      swapCooldownUntil: 0,
      explosionFlash: 0,
      pendingGameOver: null,
      pendingRoundOver: false,
      replayBuffer: [],
      replayBufferLen: 0,
      savedGameOver: null,
      lastRecordOutcome: null,
    })
    void persist
    // Schedule the countdown beeps + beginPlay. Without this the countdown
    // phase never transitions to 'playing' and the round freezes (the BO3
    // round-transition bug). `rounds` is intentionally NOT reset here so the
    // running win tally carries into the next round.
    scheduleCountdownTimers(get)
  },

  replay: () => {
    sound.stopMusic()
    get().startCountdown()
  },

  goHome: () => {
    sound.stopMusic()
    set({ phase: 'home', result: null, grid: null, lastRecordOutcome: null })
  },

  toggleMute: () => {
    const m = !get().muted
    sound.setEnabled(!m)
    if (m) sound.stopMusic()
    set({ muted: m })
  },


  getSnapshot: () => {
    const s = get()
    return {
      size: s.grid?.size ?? arenaSizeValue(s.settings.arenaSize),
      obstacles: s.grid?.obstacles ?? [],
      shrinkRing: s.grid?.shrinkRing ?? 0,
      player: s.player
        ? { x: s.player.x, y: s.player.y, facing: s.player.facing, hasBomb: s.player.hasBomb }
        : null,
      player2: s.player2
        ? { x: s.player2.x, y: s.player2.y, facing: s.player2.facing, hasBomb: s.player2.hasBomb }
        : null,
      bot: s.bot
        ? { x: s.bot.x, y: s.bot.y, facing: s.bot.facing, hasBomb: s.bot.hasBomb }
        : null,
      bomb: s.bomb,
      powerUps: s.powerUps,
      effects: {
        playerShield: s.effects.player.shield,
        botShield: s.effects.bot.shield,
        p2Shield: s.effects.player2.shield,
        botFrozen: performance.now() < s.effects.botFrozenUntil,
      },
      fuse: s.fuse,
      fuseTotal: s.fuseTotal,
      phase: s.phase,
      mode: s.settings.mode,
      skin: s.settings.skin,
      p2Skin: s.settings.p2Skin,
      theme: s.settings.theme,
      combo: s.combo.count,
      explosionFlash: s.explosionFlash,
      fxKind: s.fx?.kind ?? null,
      fxWho: s.fx?.who ?? null,
      fxFromX: s.fx?.from.x ?? 0,
      fxFromY: s.fx?.from.y ?? 0,
    }
  },

  recordReplayFrame: () => {
    const snap = get().getSnapshot()
    set((s) => ({ replayBuffer: [...s.replayBuffer, snap], replayBufferLen: s.replayBuffer.length + 1 }))
  },

  startReplay: () => {
    const s = get()
    set({
      savedGameOver: { phase: s.phase, result: s.result, grade: s.grade, rounds: s.rounds, lastRecordOutcome: s.lastRecordOutcome, matchStats: s.matchStats },
      phase: 'replay',
    })
    if (s.replayBuffer.length > 0) get().loadReplayFrame(s.replayBuffer[0])
    // Don't start music here unconditionally — the replay buffer now begins
    // with countdown frames, and music should only start when playback reaches
    // the playing phase. The ReplayViewer's frame-diffing detects the
    // countdown→playing transition and calls sound.startMusic() at the right
    // moment (or immediately if the first frame is already mid-playing).
  },

  loadReplayFrame: (snap: GameSnapshot) => {
    const prevSeq = get().fxSeq
    const newSeq = prevSeq + 1
    set({
      phase: 'replay',
      grid: { size: snap.size, obstacles: snap.obstacles, shrinkRing: snap.shrinkRing },
      player: snap.player ? { x: snap.player.x, y: snap.player.y, facing: snap.player.facing, hasBomb: snap.player.hasBomb, id: 'player' as const } : { ...EMPTY_ENTITY },
      player2: snap.player2 ? { x: snap.player2.x, y: snap.player2.y, facing: snap.player2.facing, hasBomb: snap.player2.hasBomb, id: 'player2' as const } : null,
      bot: snap.bot ? { x: snap.bot.x, y: snap.bot.y, facing: snap.bot.facing, hasBomb: snap.bot.hasBomb, id: 'bot' as const } : null,
      bomb: snap.bomb,
      powerUps: snap.powerUps,
      effects: { player: { shield: snap.effects.playerShield, speedUntil: 0, magnet: false, decoyCell: null }, bot: { shield: snap.effects.botShield, speedUntil: 0, magnet: false, decoyCell: null }, player2: { shield: snap.effects.p2Shield, speedUntil: 0, magnet: false, decoyCell: null }, botFrozenUntil: snap.effects.botFrozen ? Number.MAX_SAFE_INTEGER : 0 },
      fuse: snap.fuse,
      fuseTotal: snap.fuseTotal,
      explosionFlash: snap.explosionFlash,
      fx: snap.fxKind ? { id: newSeq, kind: snap.fxKind as any, from: { x: snap.fxFromX, y: snap.fxFromY }, to: { x: snap.fxFromX, y: snap.fxFromY }, who: (snap.fxWho ?? undefined) as any } : null,
      fxSeq: newSeq,
      settings: { ...get().settings, mode: snap.mode, skin: snap.skin, p2Skin: snap.p2Skin, theme: snap.theme },
    })
    const ratio = snap.fuseTotal > 0 ? snap.fuse / snap.fuseTotal : 0
    sound.setIntensity(1 - ratio)
  },

  stopReplay: () => {
    const s = get()
    sound.stopMusic()
    const saved = s.savedGameOver
    if (saved) {
      set({
        phase: saved.phase,
        result: saved.result,
        grade: saved.grade,
        rounds: saved.rounds,
        lastRecordOutcome: saved.lastRecordOutcome,
        matchStats: saved.matchStats,
        savedGameOver: null,
        // Clear any leftover replay effects so the Board's shake/zoom-punch
        // don't re-fire when the fx state changes on restore.
        fx: null,
        fxSeq: 0,
        explosionFlash: 0,
      })
    } else {
      set({ phase: 'gameover', fx: null, fxSeq: 0, explosionFlash: 0 })
    }
  },
}))

// ---- helpers (outside store) ----

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern)
    } catch {
      /* ignore */
    }
  }
}

function applyPowerUp(
  get: () => GameState,
  set: (partial: Partial<GameState>) => void,
  pu: PowerUp,
  who: 'player' | 'player2' | 'bot',
) {
  const s = get()
  const now = performance.now()
  const effects = {
    ...s.effects,
    [who]: { ...s.effects[who] },
  } as GameState['effects']
  const toastColor =
    pu.type === 'shield'
      ? '#38bdf8'
      : pu.type === 'freeze'
        ? '#7dd3fc'
        : pu.type === 'speed'
          ? '#fbbf24'
          : pu.type === 'magnet'
            ? '#a78bfa'
            : '#f472b6'
  const toastIcon =
    pu.type === 'shield'
      ? '🛡'
      : pu.type === 'freeze'
        ? '❄'
        : pu.type === 'speed'
          ? '⚡'
          : pu.type === 'magnet'
            ? '🧲'
            : '👻'

  if (pu.type === 'shield') {
    effects[who].shield = true
  } else if (pu.type === 'speed') {
    effects[who].speedUntil = now + SPEED_BOOST_DURATION
  } else if (pu.type === 'magnet') {
    // pull loose bomb adjacent to the picker (only if bomb is loose)
    if (s.bomb.holder === null && s.grid) {
      const pickerCell =
        who === 'player' ? s.player : who === 'bot' ? s.bot! : s.player2!
      const target = adjacentFreeCell(
        s.grid,
        { x: pickerCell.x, y: pickerCell.y },
        [{ x: pickerCell.x, y: pickerCell.y }],
      )
      if (target) {
        const newBomb = { x: target.x, y: target.y, holder: null as Holder }
        set({ bomb: newBomb, effects })
      } else {
        set({ effects })
      }
    } else {
      set({ effects })
    }
  } else if (pu.type === 'freeze') {
    if (who !== 'bot') {
      // freeze the bot
      const newEffects = { ...effects, botFrozenUntil: now + FREEZE_DURATION }
      set({ effects: newEffects })
      // remove the powerup
      set({ powerUps: s.powerUps.filter((p) => p.id !== pu.id) })
      return
    }
  } else if (pu.type === 'decoy') {
    // drop a decoy at picker's current cell (distracts bot)
    const pickerCell = who === 'player' ? s.player : who === 'bot' ? s.bot! : s.player2!
    effects[who].decoyCell = { x: pickerCell.x, y: pickerCell.y }
    // expire decoy after duration
    setTimeout(() => {
      const cur = get().effects
      if (cur[who].decoyCell) {
        set({ effects: { ...cur, [who]: { ...cur[who], decoyCell: null } } as GameState['effects'] })
      }
    }, DECOY_DURATION)
  }

  set({
    effects,
    powerUps: s.powerUps.filter((p) => p.id !== pu.id),
  })
  sound.playWhoosh()
}

// re-export helpers used by components
export function fuseRatio(state: GameState): number {
  if (state.fuseTotal <= 0) return 0
  return Math.max(0, Math.min(1, state.fuse / state.fuseTotal))
}

export function dashReadyRatio(who: 'player' | 'player2' = 'player'): (state: GameState) => number {
  return (state) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0
    const readyAt = who === 'player' ? state.dashReadyAt : state.p2DashReadyAt
    if (now >= readyAt) return 1
    const remaining = readyAt - now
    return Math.max(0, 1 - remaining / DASH_COOLDOWN)
  }
}

export function arenaSize(state: GameState): number {
  return state.grid?.size ?? arenaSizeValue(state.settings.arenaSize)
}


export type { Achievement, Achievement as PersistAchievement }
export {
  isUnlockedSkin,
  isUnlockedTheme,
  isUnlockedPersonality,
  PERSONALITY_UNLOCK,
  SKIN_UNLOCK,
  THEME_UNLOCK,
  isUnlocked,
}
export type { Skin }

