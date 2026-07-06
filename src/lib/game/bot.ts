import type { Dir, GridData, Holder, Personality, TransferMode } from './types'
import { DIR_DELTA, ALL_DIRS } from './types'
import type { Difficulty } from './types'
import {
  bfsDistances,
  isWalkable,
  isAdjacent,
  nextStepToward,
  openNeighborCount,
  validMoves,
  type Cell,
} from './engine'

export interface BotContext {
  grid: GridData
  bot: Cell
  player: Cell
  bombHolder: Holder
  bomb: Cell
  decoy: Cell | null
  canSwap?: boolean
  transfer?: TransferMode
  /** Recent positions for anti-oscillation (last ~6 positions). */
  recentPositions?: Cell[]
}

// ---- Anti-oscillation helpers ----

/** Check if moving in `dir` would immediately reverse the last move (A→B→A).
 *  Only blocks the single cell the bot was in just before its current position.
 *  This prevents the most visible oscillation (back-and-forth) without
 *  trapping the bot on small grids where few cells are available. */
function wouldOscillate(bot: Cell, dir: Dir, recent: Cell[] | undefined): boolean {
  if (!recent || recent.length < 2) return false
  const { dx, dy } = DIR_DELTA[dir]
  const nx = bot.x + dx
  const ny = bot.y + dy
  // recent is appended AFTER the bot moves, so recent[length-1] is the
  // bot's current position and recent[length-2] is where it was before.
  // Block only the immediate backtrack.
  const prevCell = recent[recent.length - 2]
  return prevCell.x === nx && prevCell.y === ny
}

/** Pick the best move from candidates, filtering out oscillating moves. */
function pickBestNonOscillating(
  candidates: { dir: Dir; score: number }[],
  bot: Cell,
  recent: Cell[] | undefined,
): Dir | null {
  if (candidates.length === 0) return null
  candidates.sort((a, b) => b.score - a.score)
  // Try the best move first; if it oscillates, try the next best, etc.
  for (const c of candidates) {
    if (!wouldOscillate(bot, c.dir, recent)) return c.dir
  }
  // All moves oscillate — return the best one anyway (stuck otherwise).
  return candidates[0].dir
}

export function decideBotMove(
  ctx: BotContext,
  label: Difficulty | Personality | null,
): Dir | null {
  const { grid, bot, player, bombHolder, bomb, decoy, canSwap = true, transfer = 'swap', recentPositions } = ctx

  if (bombHolder === 'bot' && !canSwap) {
    return fleeMove(grid, bot, player, label === 'insane' || label === 'zeno' ? 'insane' : 'normal', { patient: label === 'spectre' }, recentPositions)
  }

  if (label === 'glitch') {
    const r = Math.random()
    // Reduced null chance (was 15%) to avoid visible standing-still
    if (r < 0.08) return null
    if (r < 0.4) return nonRepeatingRandom(grid, bot, recentPositions)
    return baseMove(grid, bot, player, bombHolder, bomb, decoy, 'easy', transfer, undefined, recentPositions)
  }
  if (label === 'vyper') {
    return baseMove(grid, bot, player, bombHolder, bomb, decoy, 'hard', transfer, { aggressive: true }, recentPositions)
  }
  if (label === 'spectre') {
    return baseMove(grid, bot, player, bombHolder, bomb, decoy, 'hard', transfer, { patient: true }, recentPositions)
  }
  if (label === 'zeno') {
    return baseMove(grid, bot, player, bombHolder, bomb, decoy, 'insane', transfer, undefined, recentPositions)
  }
  return baseMove(grid, bot, player, bombHolder, bomb, decoy, label ?? 'normal', transfer, undefined, recentPositions)
}

function baseMove(
  grid: GridData,
  bot: Cell,
  player: Cell,
  bombHolder: Holder,
  bomb: Cell,
  decoy: Cell | null,
  difficulty: Difficulty,
  transfer: TransferMode = 'swap',
  opts?: { aggressive?: boolean; patient?: boolean },
  recent?: Cell[],
): Dir | null {
  if (bombHolder === null) {
    if (decoy && difficulty !== 'insane' && Math.random() < 0.6) {
      const toDecoy = nextStepToward(grid, bot, decoy)
      if (toDecoy && !wouldOscillate(bot, toDecoy, recent)) return toDecoy
    }
    if (difficulty === 'easy') {
      if (Math.random() < 0.45) return nonRepeatingRandom(grid, bot, recent)
      return nextStepToward(grid, bot, bomb) ?? nonRepeatingRandom(grid, bot, recent)
    }
    return nextStepToward(grid, bot, bomb) ?? nonRepeatingRandom(grid, bot, recent)
  }

  if (bombHolder === 'bot') {
    return chaseMove(grid, bot, player, difficulty, transfer, opts, recent)
  }

  return fleeMove(grid, bot, player, difficulty, opts, recent)
}

function chaseMove(
  grid: GridData,
  bot: Cell,
  player: Cell,
  difficulty: Difficulty,
  transfer: TransferMode = 'swap',
  opts?: { aggressive?: boolean },
  recent?: Cell[],
): Dir | null {
  const target = transfer === 'touch' ? nearestAdjacentTile(grid, bot, player) : player
  const step = nextStepToward(grid, bot, target)

  // If the step would oscillate, try alternate approach
  if (step && wouldOscillate(bot, step, recent)) {
    // Try to find an alternate path that doesn't oscillate
    const altStep = findAlternateStep(grid, bot, target, recent)
    if (altStep) return altStep
  }

  if (opts?.aggressive) {
    return step ?? nonRepeatingRandom(grid, bot, recent)
  }
  if (difficulty === 'easy') {
    if (Math.random() < 0.5) return nonRepeatingRandom(grid, bot, recent)
    return step ?? nonRepeatingRandom(grid, bot, recent)
  }
  if (difficulty === 'normal') {
    return step ?? nonRepeatingRandom(grid, bot, recent)
  }
  return computeInterception(grid, bot, player, difficulty, recent)
}

/**
 * Find an alternate step toward `target` that doesn't revisit recent positions.
 * Evaluates all valid moves by their BFS distance to the target, picks the
 * best non-oscillating one.
 */
function findAlternateStep(
  grid: GridData,
  bot: Cell,
  target: Cell,
  recent: Cell[] | undefined,
): Dir | null {
  const dist = bfsDistances(grid, target)
  const candidates: { dir: Dir; score: number }[] = []
  for (const dir of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[dir]
    const nx = bot.x + dx
    const ny = bot.y + dy
    if (!isWalkable(grid, nx, ny)) continue
    const d = dist[ny][nx]
    if (d === -1) continue
    let score = -d * 10 // closer to target = higher score
    // Penalize oscillation heavily
    if (wouldOscillate(bot, dir, recent)) score -= 100
    candidates.push({ dir, score })
  }
  if (candidates.length === 0) return null
  candidates.sort((a, b) => b.score - a.score)
  return candidates[0].dir
}

function nearestAdjacentTile(grid: GridData, from: Cell, target: Cell): Cell {
  let best: Cell = target
  let bestD = Infinity
  const dist = bfsDistances(grid, from)
  for (const key of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[key]
    const nx = target.x + dx
    const ny = target.y + dy
    if (isWalkable(grid, nx, ny)) {
      const d = dist[ny][nx]
      if (d !== -1 && d < bestD) {
        bestD = d
        best = { x: nx, y: ny }
      }
    }
  }
  return best
}

function fleeMove(
  grid: GridData,
  bot: Cell,
  player: Cell,
  difficulty: Difficulty,
  opts?: { patient?: boolean },
  recent?: Cell[],
): Dir | null {
  const playerDist = bfsDistances(grid, player)
  const moves = validMoves(grid, bot.x, bot.y)
  if (moves.length === 0) return null

  if (opts?.patient) {
    const curDist = playerDist[bot.y][bot.x]
    // Reduced null chance (was 50%) and only when far away
    if (curDist >= 4 && Math.random() < 0.25) return null
    return pickFlee(grid, bot, playerDist, 0.7, true, recent)
  }

  if (difficulty === 'easy') {
    if (Math.random() < 0.6) return nonRepeatingRandom(grid, bot, recent)
    return pickFlee(grid, bot, playerDist, 0.0, false, recent)
  }
  if (difficulty === 'normal') {
    return pickFlee(grid, bot, playerDist, 0.4, false, recent)
  }
  if (difficulty === 'hard') {
    return pickFlee(grid, bot, playerDist, 0.85, true, recent)
  }
  return insaneFlee(grid, bot, playerDist, recent)
}

interface Scored { dir: Dir; score: number }

function pickFlee(
  grid: GridData,
  bot: Cell,
  playerDist: number[][],
  deadEndWeight: number,
  keepSeparation: boolean,
  recent?: Cell[],
): Dir | null {
  const curDist = playerDist[bot.y][bot.x]
  const curOpen = openNeighborCount(grid, bot.x, bot.y)
  const candidates: Scored[] = []
  for (const dir of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[dir]
    const nx = bot.x + dx
    const ny = bot.y + dy
    if (!isWalkable(grid, nx, ny)) continue
    const d = playerDist[ny][nx]
    if (d === -1) continue
    const openN = openNeighborCount(grid, nx, ny)
    let score = d * 10
    score -= (4 - openN) * 6 * deadEndWeight
    if (keepSeparation && openN < curOpen) score -= 4
    if (d < curDist) score -= 3
    // Penalize oscillation
    if (wouldOscillate(bot, dir, recent)) score -= 50
    candidates.push({ dir, score })
  }
  return pickBestNonOscillating(candidates, bot, recent)
}

function insaneFlee(grid: GridData, bot: Cell, playerDist: number[][], recent?: Cell[]): Dir | null {
  const firstMoves = validMoves(grid, bot.x, bot.y)
  if (firstMoves.length === 0) return null
  let best: Dir | null = null
  let bestScore = -Infinity
  for (const d1 of firstMoves) {
    const { dx, dy } = DIR_DELTA[d1]
    const x1 = bot.x + dx
    const y1 = bot.y + dy
    const openN1 = openNeighborCount(grid, x1, y1)
    const dist1 = playerDist[y1][x1]
    if (dist1 === -1) continue
    let worst = Infinity
    const secondMoves = validMoves(grid, x1, y1)
    const seconds = secondMoves.length > 0 ? secondMoves : [null]
    for (const d2 of seconds) {
      let x2 = x1, y2 = y1, openN2 = openN1, dist2 = dist1
      if (d2) {
        const dd = DIR_DELTA[d2]
        x2 = x1 + dd.dx; y2 = y1 + dd.dy
        openN2 = openNeighborCount(grid, x2, y2)
        dist2 = playerDist[y2][x2]
      }
      if (dist2 === -1) continue
      let s = dist2 * 10
      s -= (4 - openN2) * 7
      worst = Math.min(worst, s)
    }
    if (worst === Infinity) worst = dist1 * 10 - (4 - openN1) * 7
    let score = worst + (openN1 - 2) * 2
    // Penalize oscillation
    if (wouldOscillate(bot, d1, recent)) score -= 50
    if (score > bestScore) { bestScore = score; best = d1 }
  }
  return best ?? firstMoves[0]
}

function computeInterception(grid: GridData, bot: Cell, player: Cell, difficulty: Difficulty, recent?: Cell[]): Dir | null {
  const botDist = bfsDistances(grid, bot)
  const playerReach = bfsDistances(grid, player)
  let escapeTile: Cell = player
  let bestFar = -1
  for (let y = 0; y < grid.size; y++) {
    for (let x = 0; x < grid.size; x++) {
      if (playerReach[y][x] !== -1) {
        const bd = botDist[y][x]
        if (bd > bestFar) { bestFar = bd; escapeTile = { x, y } }
      }
    }
  }
  if (difficulty === 'hard') {
    if (Math.random() < 0.6) {
      const step = nextStepToward(grid, bot, player)
      if (step && !wouldOscillate(bot, step, recent)) return step
      return findAlternateStep(grid, bot, player, recent) ?? step
    }
    const step = nextStepToward(grid, bot, escapeTile)
    if (step && !wouldOscillate(bot, step, recent)) return step
    return findAlternateStep(grid, bot, escapeTile, recent) ?? step
  }
  const predicted = predictPlayerNext(grid, player, bot)
  const stepToPred = nextStepToward(grid, bot, predicted)
  if (stepToPred) {
    if (Math.abs(bot.x - player.x) + Math.abs(bot.y - player.y) === 1) {
      const directStep = nextStepToward(grid, bot, player)
      if (directStep && !wouldOscillate(bot, directStep, recent)) return directStep
      return findAlternateStep(grid, bot, player, recent) ?? directStep
    }
    if (!wouldOscillate(bot, stepToPred, recent)) return stepToPred
    return findAlternateStep(grid, bot, predicted, recent) ?? stepToPred
  }
  const directStep = nextStepToward(grid, bot, player)
  if (directStep && !wouldOscillate(bot, directStep, recent)) return directStep
  return findAlternateStep(grid, bot, player, recent) ?? directStep
}

function predictPlayerNext(grid: GridData, player: Cell, bot: Cell): Cell {
  const botDist = bfsDistances(grid, bot)
  const moves = validMoves(grid, player.x, player.y)
  if (moves.length === 0) return player
  let best = player
  let bestD = botDist[player.y][player.x]
  for (const dir of moves) {
    const { dx, dy } = DIR_DELTA[dir]
    const nx = player.x + dx
    const ny = player.y + dy
    const d = botDist[ny][nx]
    if (d > bestD) { bestD = d; best = { x: nx, y: ny } }
  }
  return best
}

/** Random move that avoids revisiting recent positions. */
function nonRepeatingRandom(grid: GridData, c: Cell, recent?: Cell[]): Dir | null {
  const moves = validMoves(grid, c.x, c.y)
  if (moves.length === 0) return null
  // Filter out moves that would oscillate
  const safe = moves.filter((dir) => !wouldOscillate(c, dir, recent))
  if (safe.length > 0) return safe[Math.floor(Math.random() * safe.length)]
  // All moves oscillate — pick random anyway
  return moves[Math.floor(Math.random() * moves.length)]
}
