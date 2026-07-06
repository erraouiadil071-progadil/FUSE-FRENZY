// localStorage-backed persistence layer for Fuse Frenzy.
//
// Pure functions, SSR-safe (all `window`/`localStorage` access guarded by
// `typeof window === 'undefined'`). On SSR, `loadState()` returns a deep
// clone of `DEFAULT_STATE` so client components that import this module
// never crash during server render.
//
// Runtime dependency direction:
//   persistence.ts ──(runtime)──> achievements.ts (checkAchievements)
//   persistence.ts ──(runtime)──> settings.ts     (unlock maps + isUnlocked)
//   achievements.ts ──(type only)──> persistence.ts (PersistStats)
// No runtime circular dependency.

import type {
  MatchStats,
  MatchResult,
  Grade,
  GameMode,
  Skin,
  Theme,
  Personality,
  Difficulty,
} from './types'
import {
  SKIN_UNLOCK,
  THEME_UNLOCK,
  PERSONALITY_UNLOCK,
  isUnlocked,
  type UnlockReq,
} from './settings'
import { checkAchievements } from './achievements'
import type { Achievement } from './achievements'

// ---- Public types ----

export interface PersistStats {
  wins: number
  losses: number
  matches: number
  winStreak: number
  bestStreak: number
  totalSwaps: number
  totalDashes: number
  totalTimeSurvived: number // seconds
  bestTimeSurvived: number // seconds (max time survived in a single match)
  insaneWins: number
  hardWins: number
  flawlessWins: number // wins where player never held the bomb (stats.everTagged === false)
  cornerTrapWins: number
  jukeCount: number // cumulative dash-dodges
  comebacks: number
  botDefeatsByPersonality: Record<string, number>
  bestGradeCount: Record<string, number> // grade -> count
  dailyBest: Record<string, number> // 'YYYY-MM-DD' -> best seconds survived that day
  personalBests: Record<GameMode, number> // mode -> best score (see recordMatch docs)
}

export interface PersistUnlocks {
  skins: Skin[]
  themes: Theme[]
  personalities: Personality[]
}

export interface AchievementRecord {
  id: string
  unlockedAt: number // epoch ms
}

export interface PersistState {
  stats: PersistStats
  unlocked: PersistUnlocks
  achievements: AchievementRecord[]
  lastDailyDate: string // 'YYYY-MM-DD'
  dailySeed: number
  version: number
}

export interface RecordOutcome {
  newState: PersistState
  newAchievements: Achievement[] // achievements unlocked THIS match
  newUnlocks: { skins: Skin[]; themes: Theme[]; personalities: Personality[] }
  streakChanged: boolean
  streakBroken: boolean
}

// ---- Constants ----

const STORAGE_KEY = 'fuse-frenzy:v1'
const STATE_VERSION = 1

const ALL_SKINS: Skin[] = ['neon-blue', 'lava-red', 'toxic-green', 'gold', 'phantom']
const ALL_THEMES: Theme[] = ['cyber-grid', 'void', 'molten', 'aurora']
const ALL_PERSONALITIES: Personality[] = ['glitch', 'vyper', 'spectre', 'zeno']

const DEFAULT_STATS: PersistStats = {
  wins: 0,
  losses: 0,
  matches: 0,
  winStreak: 0,
  bestStreak: 0,
  totalSwaps: 0,
  totalDashes: 0,
  totalTimeSurvived: 0,
  bestTimeSurvived: 0,
  insaneWins: 0,
  hardWins: 0,
  flawlessWins: 0,
  cornerTrapWins: 0,
  jukeCount: 0,
  comebacks: 0,
  botDefeatsByPersonality: {},
  bestGradeCount: {},
  dailyBest: {},
  personalBests: {} as Record<GameMode, number>,
}

const DEFAULT_STATE: PersistState = {
  stats: DEFAULT_STATS,
  unlocked: {
    skins: ['neon-blue', 'lava-red', 'toxic-green'],
    themes: ['cyber-grid', 'void', 'molten'],
    personalities: [],
  },
  achievements: [],
  lastDailyDate: '',
  dailySeed: 0,
  version: STATE_VERSION,
}

/**
 * Returns a fresh deep clone of the default (empty) state. Use this to
 * initialize client stores so the first client render matches the server
 * render (both empty), avoiding hydration mismatches. Hydrate real values
 * from localStorage in a client-only effect via `loadState()`.
 */
export function getDefaultState(): PersistState {
  return deepClone(DEFAULT_STATE)
}

// ---- Date / seed helpers ----

/** Returns today's date in 'YYYY-MM-DD' form using UTC. */
export function todayKeyUTC(): string {
  const d = new Date()
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Deterministic 32-bit hash of a date string (djb2-like). Same date → same
 * seed, so the daily challenge is stable across reloads within a day and
 * across players.
 */
function hashDateString(s: string): number {
  let h = 5381
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0
  }
  // Math.abs converts -2^31 to a positive number; fine for seed use.
  return Math.abs(h)
}

/** Mutates `state` so lastDailyDate/dailySeed refer to today. */
function ensureDaily(state: PersistState): void {
  const today = todayKeyUTC()
  if (state.lastDailyDate !== today || state.dailySeed === 0) {
    state.lastDailyDate = today
    state.dailySeed = hashDateString(today)
  }
}

// ---- Deep clone ----

function deepClone<T>(v: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(v)
    } catch {
      // fall through to JSON clone
    }
  }
  return JSON.parse(JSON.stringify(v)) as T
}

// ---- Public load / save / reset ----

export function loadState(): PersistState {
  // SSR guard: no localStorage on the server.
  if (typeof window === 'undefined') {
    return deepClone(DEFAULT_STATE)
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const fresh = deepClone(DEFAULT_STATE)
      ensureDaily(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw) as Partial<PersistState>
    // Shape guard: if the persisted blob is malformed, start fresh.
    if (!parsed || typeof parsed !== 'object' || !parsed.stats || !parsed.unlocked) {
      const fresh = deepClone(DEFAULT_STATE)
      ensureDaily(fresh)
      return fresh
    }
    // Merge with defaults to backfill any missing fields (forward-compat).
    const merged: PersistState = {
      ...deepClone(DEFAULT_STATE),
      ...parsed,
      stats: { ...deepClone(DEFAULT_STATE).stats, ...(parsed.stats ?? {}) },
      unlocked: {
        ...deepClone(DEFAULT_STATE).unlocked,
        ...(parsed.unlocked ?? {}),
      },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      version: STATE_VERSION,
    }
    ensureDaily(merged)
    return merged
  } catch {
    const fresh = deepClone(DEFAULT_STATE)
    ensureDaily(fresh)
    return fresh
  }
}

export function saveState(state: PersistState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage full / disabled / private mode — silently ignore.
  }
}

export function resetState(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

// ---- recordMatch ----

/**
 * Records the result of a finished match. Reads current state, clones it,
 * updates all cumulative counters + unlocks + achievements, persists, and
 * returns the outcome (new state + anything newly unlocked this match).
 *
 * `personalBests[mode]` semantics:
 *  - 'timeattack' → fastest WIN time in seconds (lower is better; 0 if never won).
 *  - all other modes ('duel','endless','shrink','bo3','daily') → best
 *    `stats.timeSurvived` seen in any match (higher is better; 0 if never played).
 */
export function recordMatch(args: {
  result: MatchResult
  grade: Grade
  mode: GameMode
  difficulty: Difficulty | Personality | null
  stats: MatchStats
  dailyKey?: string // 'YYYY-MM-DD' for daily mode
}): RecordOutcome {
  const { result, grade, mode, difficulty, stats, dailyKey } = args

  const prev = loadState()
  const state = deepClone(prev)
  const s = state.stats
  const prevStreak = s.winStreak

  // Matches + win/loss tallies (draw counts as neither win nor loss but
  // still increments matches).
  s.matches += 1
  if (result === 'win') s.wins += 1
  else if (result === 'lose') s.losses += 1

  // Streak tracking.
  s.winStreak = result === 'win' ? prevStreak + 1 : 0
  if (s.winStreak > s.bestStreak) s.bestStreak = s.winStreak

  // Cumulative totals.
  s.totalSwaps += stats.swaps
  s.totalDashes += stats.dashes
  s.totalTimeSurvived += stats.timeSurvived
  if (stats.timeSurvived > s.bestTimeSurvived) s.bestTimeSurvived = stats.timeSurvived

  // Win-only counters.
  if (result === 'win') {
    const diffStr = (difficulty ?? 'bot') as string
    if (diffStr === 'insane' || diffStr === 'zeno') s.insaneWins += 1
    if (diffStr === 'hard' || diffStr === 'vyper' || diffStr === 'spectre') s.hardWins += 1
    if (!stats.everTagged) s.flawlessWins += 1
    if (stats.cornerWin) s.cornerTrapWins += 1
    s.comebacks += stats.comebacks
    s.jukeCount += stats.jukeDodges
    s.botDefeatsByPersonality[diffStr] = (s.botDefeatsByPersonality[diffStr] ?? 0) + 1
  }

  // Grade tally.
  s.bestGradeCount[grade] = (s.bestGradeCount[grade] ?? 0) + 1

  // Daily best (max time survived for this calendar day).
  if (mode === 'daily' && dailyKey) {
    s.dailyBest[dailyKey] = Math.max(s.dailyBest[dailyKey] ?? 0, stats.timeSurvived)
  }

  // Personal bests (see doc comment above).
  const pb: Record<GameMode, number> = s.personalBests ?? ({} as Record<GameMode, number>)
  if (mode === 'timeattack') {
    if (result === 'win') {
      const cur = pb['timeattack'] ?? 0
      if (cur === 0 || stats.timeSurvived < cur) {
        pb['timeattack'] = stats.timeSurvived
      }
    }
  } else {
    const cur = pb[mode] ?? 0
    if (stats.timeSurvived > cur) {
      pb[mode] = stats.timeSurvived
    }
  }
  s.personalBests = pb

  // ---- Unlocks ----
  const newUnlocks: RecordOutcome['newUnlocks'] = {
    skins: [],
    themes: [],
    personalities: [],
  }

  // Build the small stats shape that `isUnlocked` expects.
  const statsForUnlock = {
    wins: s.wins,
    insaneWins: s.insaneWins,
    hardWins: s.hardWins,
    matches: s.matches,
    comebacks: s.comebacks,
    bestStreak: s.bestStreak,
    jukeCount: s.jukeCount,
    flawlessWins: s.flawlessWins,
  }

  const checkList = <T extends string>(
    all: T[],
    owned: T[],
    reqMap: Partial<Record<T, UnlockReq>>,
    bucket: T[],
  ): void => {
    for (const item of all) {
      if (owned.includes(item)) continue
      const req = reqMap[item]
      if (isUnlocked(req, statsForUnlock)) {
        owned.push(item)
        bucket.push(item)
      }
    }
  }

  checkList(ALL_SKINS, state.unlocked.skins, SKIN_UNLOCK, newUnlocks.skins)
  checkList(ALL_THEMES, state.unlocked.themes, THEME_UNLOCK, newUnlocks.themes)
  checkList(
    ALL_PERSONALITIES,
    state.unlocked.personalities,
    PERSONALITY_UNLOCK,
    newUnlocks.personalities,
  )

  // ---- Achievements ----
  const newAchievements: Achievement[] = []
  const earned = checkAchievements(s, {
    result,
    grade,
    mode,
    difficulty: (difficulty ?? 'bot') as string,
    matchStats: stats,
  })
  const existingIds = new Set(state.achievements.map((a) => a.id))
  for (const ach of earned) {
    if (!existingIds.has(ach.id)) {
      state.achievements.push({ id: ach.id, unlockedAt: Date.now() })
      newAchievements.push(ach)
    }
  }

  // Persist.
  saveState(state)

  // Streak deltas.
  const streakChanged = s.winStreak !== prevStreak
  const streakBroken = result !== 'win' && prevStreak > 0

  return {
    newState: state,
    newAchievements,
    newUnlocks,
    streakChanged,
    streakBroken,
  }
}

// ---- Daily seed ----

/**
 * Returns today's daily-challenge date + seed. If the stored date is stale
 * (or missing), computes a new seed for today and persists it so subsequent
 * calls within the same day return the same seed.
 */
export function getDailySeed(): { date: string; seed: number } {
  const state = loadState()
  const today = todayKeyUTC()
  if (state.lastDailyDate === today && state.dailySeed !== 0) {
    return { date: state.lastDailyDate, seed: state.dailySeed }
  }
  state.lastDailyDate = today
  state.dailySeed = hashDateString(today)
  saveState(state)
  return { date: today, seed: state.dailySeed }
}

// ---- Membership helpers ----

export function isUnlockedSkin(skin: Skin, state: PersistState): boolean {
  return state.unlocked.skins.includes(skin)
}

export function isUnlockedTheme(theme: Theme, state: PersistState): boolean {
  return state.unlocked.themes.includes(theme)
}

export function isUnlockedPersonality(p: Personality, state: PersistState): boolean {
  return state.unlocked.personalities.includes(p)
}
