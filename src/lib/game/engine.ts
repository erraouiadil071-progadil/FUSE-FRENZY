import type { Dir, Entity, GridData, Holder, PowerType, TransferMode } from './types'
import { DIR_DELTA, ALL_DIRS } from './types'
import { arenaSizeValue, obstacleDensity } from './settings'
import type { ArenaSize } from './types'

export interface Cell {
  x: number
  y: number
}

// ---- Seeded RNG (mulberry32) for daily challenge ----
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function inBounds(grid: GridData, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.size && y < grid.size
}

export function isObstacle(grid: GridData, x: number, y: number): boolean {
  if (!inBounds(grid, x, y)) return true
  return grid.obstacles[y][x]
}

export function isWalkable(grid: GridData, x: number, y: number): boolean {
  return inBounds(grid, x, y) && !grid.obstacles[y][x]
}

/** In shrink mode, tiles within `shrinkRing` of the border are lethal. */
export function isLethal(grid: GridData, x: number, y: number): boolean {
  const ring = grid.shrinkRing ?? 0
  if (ring <= 0) return false
  const n = grid.size
  return x < ring || y < ring || x >= n - ring || y >= n - ring
}

/** BFS distance map from a source cell, avoiding obstacles. -1 = unreachable. */
export function bfsDistances(grid: GridData, source: Cell): number[][] {
  const n = grid.size
  const dist: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(-1),
  )
  if (!isWalkable(grid, source.x, source.y)) return dist
  const queue: Cell[] = [source]
  dist[source.y][source.x] = 0
  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]
    const d = dist[cur.y][cur.x]
    for (const key of ALL_DIRS) {
      const { dx, dy } = DIR_DELTA[key]
      const nx = cur.x + dx
      const ny = cur.y + dy
      if (isWalkable(grid, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = d + 1
        queue.push({ x: nx, y: ny })
      }
    }
  }
  return dist
}

/** Next step (as a direction) along the shortest path from `from` toward `to`. */
export function nextStepToward(
  grid: GridData,
  from: Cell,
  to: Cell,
): Dir | null {
  if (from.x === to.x && from.y === to.y) return null
  const dist = bfsDistances(grid, to)
  let best: Dir | null = null
  let bestD = Infinity
  for (const key of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[key]
    const nx = from.x + dx
    const ny = from.y + dy
    if (isWalkable(grid, nx, ny)) {
      const d = dist[ny][nx]
      if (d !== -1 && d < bestD) {
        bestD = d
        best = key
      }
    }
  }
  return best
}

export function openNeighborCount(
  grid: GridData,
  x: number,
  y: number,
): number {
  let c = 0
  for (const key of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[key]
    if (isWalkable(grid, x + dx, y + dy)) c++
  }
  return c
}

export function validMoves(grid: GridData, x: number, y: number): Dir[] {
  const out: Dir[] = []
  for (const key of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[key]
    if (isWalkable(grid, x + dx, y + dy)) out.push(key)
  }
  return out
}

export function manhattan(a: Cell, b: Cell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

/** Are two cells orthogonally adjacent (touching, not diagonal)? */
export function isAdjacent(a: Cell, b: Cell): boolean {
  return manhattan(a, b) === 1
}

/** Is this cell a corner / dead-end (<=1 open neighbors) — used for corner-trap detection. */
export function isCornerish(grid: GridData, x: number, y: number): boolean {
  return openNeighborCount(grid, x, y) <= 1
}

/**
 * Generate a connected grid with random obstacles.
 * If `rng` provided, uses it (deterministic) — for daily challenge.
 */
export function generateGrid(
  arenaSize: ArenaSize,
  rng: () => number = Math.random,
): GridData {
  const size = arenaSizeValue(arenaSize)
  const density = obstacleDensity(arenaSize)
  const center = Math.floor(size / 2)

  for (let attempt = 0; attempt < 80; attempt++) {
    const obstacles: boolean[][] = Array.from({ length: size }, () =>
      new Array<boolean>(size).fill(false),
    )

    const protectedCells = new Set<string>([
      `0,0`,
      `${size - 1},${size - 1}`,
      `${center},${center}`,
      `1,0`,
      `0,1`,
      `${size - 2},${size - 1}`,
      `${size - 1},${size - 2}`,
    ])

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (protectedCells.has(`${x},${y}`)) continue
        if (Math.abs(x - center) + Math.abs(y - center) <= 1) continue
        if (rng() < density) obstacles[y][x] = true
      }
    }

    const grid: GridData = { size, obstacles }
    if (!isWalkable(grid, 0, 0)) continue
    const dist = bfsDistances(grid, { x: 0, y: 0 })
    let freeCount = 0
    let reachable = 0
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!obstacles[y][x]) {
          freeCount++
          if (dist[y][x] !== -1) reachable++
        }
      }
    }
    if (reachable === freeCount && freeCount >= size * size * 0.6) {
      return grid
    }
  }
  return {
    size,
    obstacles: Array.from({ length: size }, () =>
      new Array<boolean>(size).fill(false),
    ),
  }
}

export function spawnPositions(
  size: number,
): { player: Cell; bot: Cell; bomb: Cell } {
  const center = Math.floor(size / 2)
  return {
    player: { x: 0, y: 0 },
    bot: { x: size - 1, y: size - 1 },
    bomb: { x: center, y: center },
  }
}

export type MoveOutcome =
  | { kind: 'move'; dir: Dir }
  | { kind: 'swap' }
  | { kind: 'pickup' }
  | { kind: 'blocked' }

/**
 * Resolve a single-tile move. Mutates mover/opponent/bomb. `moverId` and
 * `opponentId` are the holder-labels of each ('player' | 'player2' | 'bot').
 * Only the bomb holder may initiate a swap (tag to pass the bomb).
 */
export function resolveMove(
  grid: GridData,
  mover: Entity,
  opponent: Entity,
  bomb: { x: number; y: number; holder: Holder },
  dir: Dir,
  moverId: Exclude<Holder, null>,
  opponentId: Exclude<Holder, null>,
  canSwap = true,
  transfer: TransferMode = 'swap',
): MoveOutcome {
  const { dx, dy } = DIR_DELTA[dir]
  const nx = mover.x + dx
  const ny = mover.y + dy
  mover.facing = dir
  if (!isWalkable(grid, nx, ny)) return { kind: 'blocked' }

  if (nx === opponent.x && ny === opponent.y) {
    if (transfer === 'touch') return { kind: 'blocked' }
    if (!mover.hasBomb || !canSwap) return { kind: 'blocked' }
    mover.x = nx
    mover.y = ny
    opponent.x = nx - dx
    opponent.y = ny - dy
    mover.hasBomb = false
    opponent.hasBomb = true
    bomb.holder = opponentId
    bomb.x = opponent.x
    bomb.y = opponent.y
    return { kind: 'swap' }
  }

  mover.x = nx
  mover.y = ny

  if (bomb.holder === null && nx === bomb.x && ny === bomb.y) {
    mover.hasBomb = true
    bomb.holder = moverId
    bomb.x = nx
    bomb.y = ny
    return { kind: 'pickup' }
  }

  if (mover.hasBomb) {
    bomb.x = nx
    bomb.y = ny
  }

  if (transfer === 'touch' && canSwap && bomb.holder !== null && bomb.holder === moverId && isAdjacent(mover, opponent)) {
    mover.hasBomb = false
    opponent.hasBomb = true
    bomb.holder = opponentId
    bomb.x = opponent.x
    bomb.y = opponent.y
    return { kind: 'swap' }
  }

  return { kind: 'move', dir }
}

export function resolveDash(
  grid: GridData,
  mover: Entity,
  opponent: Entity,
  bomb: { x: number; y: number; holder: Holder },
  dir: Dir,
  moverId: Exclude<Holder, null>,
  opponentId: Exclude<Holder, null>,
  canSwap = true,
  transfer: TransferMode = 'swap',
): MoveOutcome[] {
  const out: MoveOutcome[] = []
  const first = resolveMove(grid, mover, opponent, bomb, dir, moverId, opponentId, canSwap, transfer)
  if (first.kind === 'blocked') return out
  out.push(first)
  if (first.kind === 'swap') return out
  const second = resolveMove(grid, mover, opponent, bomb, dir, moverId, opponentId, canSwap, transfer)
  if (second.kind === 'blocked') return out
  out.push(second)
  return out
}

// ---- Power-ups ----
const POWER_TYPES: PowerType[] = [
  'shield',
  'freeze',
  'speed',
  'magnet',
  'decoy',
]

/** Pick a random free cell not occupied by entities, bomb, or existing powerups. */
export function randomFreeCell(
  grid: GridData,
  occupied: Cell[],
  rng: () => number = Math.random,
): Cell | null {
  const n = grid.size
  const free: Cell[] = []
  const occ = new Set(occupied.map((c) => `${c.x},${c.y}`))
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (grid.obstacles[y][x]) continue
      if (occ.has(`${x},${y}`)) continue
      // avoid spawn corners & center
      free.push({ x, y })
    }
  }
  if (free.length === 0) return null
  return free[Math.floor(rng() * free.length)]
}

export function randomPowerType(rng: () => number = Math.random): PowerType {
  return POWER_TYPES[Math.floor(rng() * POWER_TYPES.length)]
}

/** Find an open tile adjacent to `around` for the magnet pull. */
export function adjacentFreeCell(
  grid: GridData,
  around: Cell,
  blocked: Cell[] = [],
): Cell | null {
  const bl = new Set(blocked.map((c) => `${c.x},${c.y}`))
  for (const key of ALL_DIRS) {
    const { dx, dy } = DIR_DELTA[key]
    const nx = around.x + dx
    const ny = around.y + dy
    if (isWalkable(grid, nx, ny) && !bl.has(`${nx},${ny}`)) return { x: nx, y: ny }
  }
  return null
}
