// Core type definitions for Fuse Frenzy

export type Difficulty = 'easy' | 'normal' | 'hard' | 'insane'
export type ArenaSize = 'small' | 'medium' | 'large'
export type MatchSpeed = 'classic' | 'fast' | 'blitz'
export type Skin = 'neon-blue' | 'lava-red' | 'toxic-green' | 'gold' | 'phantom'
export type Theme = 'cyber-grid' | 'void' | 'molten' | 'aurora'

export type Personality = 'glitch' | 'vyper' | 'spectre' | 'zeno'

export type GameMode =
  | 'duel' // standard 1v1 to the blast
  | 'endless' // survive as long as possible; bot respawns
  | 'shrink' // duel + lethal closing ring
  | 'bo3' // best of 3 rounds
  | 'timeattack' // beat the bot as fast as possible
  | 'daily' // seeded duel of the day

export type PlayerCount = 1 | 2

/**
 * How the bomb is passed between players.
 *  - 'touch'  : Touch Contact — the bomb transfers automatically as soon as
 *               the holder and opponent are orthogonally adjacent (touching).
 *  - 'swap'   : Classic Swap — the bomb only transfers when the holder moves
 *               onto the opponent's tile (a full position swap).
 */
export type TransferMode = 'touch' | 'swap'

/** selectable fuse durations (seconds), as string literals for the option row */
export type FuseTime = '15s' | '20s' | '25s' | '30s' | '35s'

export interface Settings {
  difficulty: Difficulty
  arenaSize: ArenaSize
  matchSpeed: MatchSpeed
  skin: Skin
  theme: Theme
  mode: GameMode
  personality: Personality | null
  players: PlayerCount
  p2Skin: Skin
  transfer: TransferMode
  fuseTime: FuseTime
}

export type Phase = 'home' | 'countdown' | 'playing' | 'exploding' | 'roundover' | 'gameover' | 'replay'
export type Holder = 'player' | 'player2' | 'bot' | null
export type Dir = 'up' | 'down' | 'left' | 'right'

export interface Entity {
  x: number
  y: number
  hasBomb: boolean
  facing: Dir
  /** which side this entity is (for holder label + rendering). */
  id: 'player' | 'player2' | 'bot'
}

export interface GridData {
  size: number
  obstacles: boolean[][]
  /** For shrink mode: tiles at distance < shrinkRing from border are lethal. */
  shrinkRing?: number
}

export interface BombState {
  x: number
  y: number
  holder: Holder
}

export type MatchResult = 'win' | 'lose' | 'draw'

// ---- Power-ups ----
export type PowerType = 'shield' | 'freeze' | 'speed' | 'magnet' | 'decoy'

export interface PowerUp {
  id: number
  x: number
  y: number
  type: PowerType
  spawnedAt: number
}

export interface ActiveEffects {
  shield: boolean // survive one explosion
  speedUntil: number // performance.now() ms; faster moves until then
  magnet: boolean // next swap auto-passes from up to 2 tiles (line of sight)
  decoyCell: { x: number; y: number } | null // distracts hard/insane bots
}

export interface EntityEffects {
  player: ActiveEffects
  bot: ActiveEffects
  player2: ActiveEffects
  /** bot frozen (can't move) until this performance.now() ms timestamp. */
  botFrozenUntil: number
}

// ---- Combo / clutch ----
export interface ComboState {
  count: number
  lastSwapAt: number
  clutchShown: number // id of last clutch banner
}

// ---- BO3 rounds ----
export interface RoundState {
  round: number
  playerWins: number
  botWins: number
  target: number
}

// ---- Per-match stats ----
export interface MatchStats {
  swaps: number
  dashes: number
  jukeDodges: number // dashes that dodged a tag
  closestCall: number // smallest fuse remaining while player held bomb
  timeSurvived: number // seconds
  everTagged: boolean // player ever held the bomb
  cornerWin: boolean // bot was in a corner-ish cell when it exploded
  comebacks: number // wins after holding bomb with <2s
  startedAt: number
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D'

// ---- Snapshot for clip recorder / render ----
export interface GameSnapshot {
  size: number
  obstacles: boolean[][]
  shrinkRing: number
  player: { x: number; y: number; facing: Dir; hasBomb: boolean } | null
  player2: { x: number; y: number; facing: Dir; hasBomb: boolean } | null
  bot: { x: number; y: number; facing: Dir; hasBomb: boolean } | null
  bomb: { x: number; y: number; holder: Holder }
  powerUps: PowerUp[]
  effects: {
    playerShield: boolean
    botShield: boolean
    p2Shield: boolean
    botFrozen: boolean
  }
  fuse: number
  fuseTotal: number
  phase: Phase
  mode: GameMode
  skin: Skin
  p2Skin: Skin
  theme: Theme
  combo: number
  // explosion sequence state (for replaying the end-of-round blast)
  explosionFlash: number
  fxKind: string | null
  fxWho: 'player' | 'player2' | 'bot' | null
  fxFromX: number
  fxFromY: number
}

// Movement deltas per direction
export const DIR_DELTA: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
}

export const OPPOSITE_DIR: Record<Dir, Dir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
}

export const ALL_DIRS: Dir[] = ['up', 'down', 'left', 'right']
