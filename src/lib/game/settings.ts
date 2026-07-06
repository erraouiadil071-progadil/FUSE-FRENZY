import type {
  Difficulty,
  ArenaSize,
  MatchSpeed,
  Skin,
  Theme,
  Settings,
  Personality,
  GameMode,
  Grade,
  MatchStats,
  MatchResult,
  TransferMode,
  FuseTime,
} from './types'

export interface OptionDef<T extends string> {
  value: T
  label: string
  desc?: string
  accent: string // hex neon color
}

export const DIFFICULTY_OPTIONS: OptionDef<Difficulty>[] = [
  { value: 'easy', label: 'Easy', desc: 'Slow · clumsy', accent: '#34d399' },
  { value: 'normal', label: 'Normal', desc: 'Chases & flees', accent: '#38bdf8' },
  { value: 'hard', label: 'Hard', desc: 'Cuts you off', accent: '#fb923c' },
  { value: 'insane', label: 'Insane', desc: 'Perfect · ruthless', accent: '#f43f5e' },
]

export const PERSONALITY_OPTIONS: OptionDef<Difficulty | Personality>[] = [
  ...DIFFICULTY_OPTIONS,
  { value: 'glitch', label: 'GLITCH', desc: 'Erratic · unpredictable', accent: '#a78bfa' },
  { value: 'vyper', label: 'VYPER', desc: 'Aggressive charger', accent: '#22c55e' },
  { value: 'spectre', label: 'SPECTRE', desc: 'Predictive camper', accent: '#64748b' },
  { value: 'zeno', label: 'ZENO', desc: 'Perfect · flawless', accent: '#f43f5e' },
]

export const ARENA_OPTIONS: OptionDef<ArenaSize>[] = [
  { value: 'small', label: 'Small', desc: '5 × 5', accent: '#a78bfa' },
  { value: 'medium', label: 'Medium', desc: '7 × 7', accent: '#22d3ee' },
  { value: 'large', label: 'Large', desc: '9 × 9', accent: '#f59e0b' },
]

export const SPEED_OPTIONS: OptionDef<MatchSpeed>[] = [
  { value: 'classic', label: 'Classic', desc: 'Steady', accent: '#38bdf8' },
  { value: 'fast', label: 'Fast', desc: 'Quick', accent: '#fbbf24' },
  { value: 'blitz', label: 'Blitz', desc: 'Frantic', accent: '#f43f5e' },
]

export const SKIN_OPTIONS: OptionDef<Skin>[] = [
  { value: 'neon-blue', label: 'Neon Blue', accent: '#22d3ee' },
  { value: 'lava-red', label: 'Lava Red', accent: '#ef4444' },
  { value: 'toxic-green', label: 'Toxic Green', accent: '#22c55e' },
  { value: 'gold', label: 'Gold', accent: '#fbbf24' },
  { value: 'phantom', label: 'Phantom', accent: '#a78bfa' },
]

export const THEME_OPTIONS: OptionDef<Theme>[] = [
  { value: 'cyber-grid', label: 'Cyber Grid', accent: '#22d3ee' },
  { value: 'void', label: 'Void', accent: '#a78bfa' },
  { value: 'molten', label: 'Molten', accent: '#f97316' },
  { value: 'aurora', label: 'Aurora', accent: '#34d399' },
]

export interface ModeDef {
  value: GameMode
  label: string
  desc: string
  accent: string
  icon: string // emoji or short
}

export const MODE_OPTIONS: ModeDef[] = [
  { value: 'duel', label: 'Duel', desc: 'Classic 1v1 blast', accent: '#f43f5e', icon: '💣' },
  { value: 'bo3', label: 'Best of 3', desc: 'First to 2 wins', accent: '#fbbf24', icon: '🏆' },
  { value: 'endless', label: 'Endless', desc: 'Survive the storm', accent: '#22d3ee', icon: '♾️' },
  { value: 'shrink', label: 'Shrinking', desc: 'Closing death ring', accent: '#a78bfa', icon: '🌀' },
  { value: 'timeattack', label: 'Time Attack', desc: 'Beat the bot fast', accent: '#22c55e', icon: '⏱️' },
  { value: 'daily', label: 'Daily', desc: "Today's seeded duel", accent: '#f97316', icon: '📅' },
]

export interface TransferDef {
  value: TransferMode
  label: string
  desc: string
  accent: string
}

export const TRANSFER_OPTIONS: TransferDef[] = [
  { value: 'touch', label: 'Touch Contact', desc: 'Auto-pass on touch', accent: '#22d3ee' },
  { value: 'swap', label: 'Classic Swap', desc: 'Pass on tile entry', accent: '#a78bfa' },
]

export const FUSE_TIME_OPTIONS: OptionDef<FuseTime>[] = [
  { value: '15s', label: '15s', desc: 'Frantic', accent: '#f43f5e' },
  { value: '20s', label: '20s', desc: 'Default', accent: '#22d3ee' },
  { value: '25s', label: '25s', desc: 'Steady', accent: '#22c55e' },
  { value: '30s', label: '30s', desc: 'Relaxed', accent: '#fbbf24' },
  { value: '35s', label: '35s', desc: 'Marathon', accent: '#a78bfa' },
]

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'normal',
  arenaSize: 'medium',
  matchSpeed: 'classic',
  skin: 'neon-blue',
  theme: 'cyber-grid',
  mode: 'duel',
  personality: null,
  players: 1,
  p2Skin: 'lava-red',
  transfer: 'touch',
  fuseTime: '20s',
}

export function arenaSizeValue(s: ArenaSize): number {
  return s === 'small' ? 5 : s === 'medium' ? 7 : 9
}

// Player movement cooldown (ms) between tile moves
export function playerCooldown(speed: MatchSpeed, speedBoost: boolean): number {
  const base =
    speed === 'classic' ? 190 : speed === 'fast' ? 145 : 110
  return speedBoost ? Math.round(base * 0.62) : base
}

// Bot movement cooldown (ms) by difficulty (lower = faster). Slightly eased by speed.
export function botCooldown(
  difficulty: Difficulty | Personality | null,
  speed: MatchSpeed,
  personality?: Personality | null,
): number {
  // Resolve effective label
  const label = personality ?? (difficulty as string)
  const base =
    label === 'easy'
      ? 560
      : label === 'normal'
        ? 330
        : label === 'hard'
          ? 220
          : label === 'insane' || label === 'zeno'
            ? 130
            : label === 'vyper'
              ? 200
              : label === 'spectre'
                ? 300
                : label === 'glitch'
                  ? 420
                  : 330
  const speedFactor =
    speed === 'classic' ? 1 : speed === 'fast' ? 0.85 : 0.72
  return Math.round(base * speedFactor)
}

// Fuse duration in seconds. Player-selectable via the "Fuse Time" Customize option.
export function fuseDuration(_speed: MatchSpeed, _mode?: GameMode, fuseTime?: FuseTime): number {
  if (fuseTime) return parseInt(fuseTime, 10)
  return 20
}

// Dash cooldown (ms)
export const DASH_COOLDOWN = 3200

// Swap cooldown (ms)
export const SWAP_COOLDOWN = 550

// Countdown duration (ms) — 3..2..1..GO
export const COUNTDOWN_DURATION = 3200

// Obstacle density
export function obstacleDensity(size: ArenaSize): number {
  return size === 'small' ? 0.14 : size === 'medium' ? 0.16 : 0.18
}

// Power-up spawn interval (ms) while playing
export const POWERUP_INTERVAL = 6500
export const POWERUP_MAX_ON_BOARD = 2
export const POWERUP_DURATION = 9000 // disappears after this
export const SPEED_BOOST_DURATION = 3500
export const FREEZE_DURATION = 1700
export const DECOY_DURATION = 4000

// Shrink mode: shrink every N ms, ring grows by 1
export const SHRINK_INTERVAL = 9000

// BO3
export const BO3_TARGET = 2

// Endless: bot respawn delay after it explodes
export const ENDLESS_RESPAWN = 900

// Explosion sequence duration (seconds)
export const EXPLOSION_SEQUENCE = 1.0
// Initial freeze (hit-stop) when the timer hits zero
export const EXPLOSION_FREEZE = 0.1

// Skin rendering palette
export const SKIN_PALETTE: Record<
  Skin,
  { core: string; glow: string; trail: string }
> = {
  'neon-blue': { core: '#22d3ee', glow: '#06b6d4', trail: '#67e8f9' },
  'lava-red': { core: '#ef4444', glow: '#dc2626', trail: '#fca5a5' },
  'toxic-green': { core: '#22c55e', glow: '#16a34a', trail: '#86efac' },
  gold: { core: '#fbbf24', glow: '#f59e0b', trail: '#fde68a' },
  phantom: { core: '#a78bfa', glow: '#7c3aed', trail: '#c4b5fd' },
}

// Bot palette per personality
export const BOT_PALETTE: Record<
  string,
  { core: string; glow: string; trail: string }
> = {
  bot: { core: '#f43f5e', glow: '#e11d48', trail: '#fda4af' },
  glitch: { core: '#a78bfa', glow: '#7c3aed', trail: '#c4b5fd' },
  vyper: { core: '#22c55e', glow: '#16a34a', trail: '#86efac' },
  spectre: { core: '#94a3b8', glow: '#64748b', trail: '#cbd5e1' },
  zeno: { core: '#f43f5e', glow: '#be123c', trail: '#fecdd3' },
}

// P2 palette (distinct from P1 default)
export const P2_PALETTE: Record<Skin, { core: string; glow: string; trail: string }> = {
  'neon-blue': { core: '#3b82f6', glow: '#2563eb', trail: '#93c5fd' },
  'lava-red': { core: '#ef4444', glow: '#dc2626', trail: '#fca5a5' },
  'toxic-green': { core: '#10b981', glow: '#059669', trail: '#6ee7b7' },
  gold: { core: '#eab308', glow: '#ca8a04', trail: '#fde047' },
  phantom: { core: '#d946ef', glow: '#a21caf', trail: '#f0abfc' },
}

// Power-up visual palette
export const POWER_PALETTE: Record<
  string,
  { color: string; icon: string; label: string }
> = {
  shield: { color: '#38bdf8', icon: '🛡', label: 'SHIELD' },
  freeze: { color: '#7dd3fc', icon: '❄', label: 'FREEZE' },
  speed: { color: '#fbbf24', icon: '⚡', label: 'SPEED' },
  magnet: { color: '#a78bfa', icon: '🧲', label: 'MAGNET' },
  decoy: { color: '#f472b6', icon: '👻', label: 'DECOY' },
}

// Theme palette (board bg, grid line, obstacle)
export const THEME_PALETTE: Record<
  Theme,
  {
    bg: string
    bg2: string
    grid: string
    obstacle: string
    obstacleGlow: string
    edge: string
  }
> = {
  'cyber-grid': {
    bg: '#070b14',
    bg2: '#0c1426',
    grid: 'rgba(34,211,238,0.10)',
    obstacle: '#1e293b',
    obstacleGlow: 'rgba(34,211,238,0.55)',
    edge: 'rgba(34,211,238,0.5)',
  },
  void: {
    bg: '#0a0612',
    bg2: '#140a24',
    grid: 'rgba(167,139,250,0.10)',
    obstacle: '#241640',
    obstacleGlow: 'rgba(167,139,250,0.55)',
    edge: 'rgba(167,139,250,0.5)',
  },
  molten: {
    bg: '#100604',
    bg2: '#1c0a06',
    grid: 'rgba(249,115,22,0.10)',
    obstacle: '#2a120a',
    obstacleGlow: 'rgba(249,115,22,0.6)',
    edge: 'rgba(249,115,22,0.5)',
  },
  aurora: {
    bg: '#04120e',
    bg2: '#082018',
    grid: 'rgba(52,211,153,0.10)',
    obstacle: '#0f2a22',
    obstacleGlow: 'rgba(52,211,153,0.55)',
    edge: 'rgba(52,211,153,0.5)',
  },
}

// ---- Unlock requirements ----
export interface UnlockReq {
  kind: 'wins' | 'insaneWins' | 'hardWins' | 'matches' | 'comebacks' | 'streak' | 'jukeCount' | 'flawless'
  target: number
}
export const SKIN_UNLOCK: Partial<Record<Skin, UnlockReq>> = {
  gold: { kind: 'wins', target: 10 },
  phantom: { kind: 'insaneWins', target: 3 },
}
export const THEME_UNLOCK: Partial<Record<Theme, UnlockReq>> = {
  aurora: { kind: 'comebacks', target: 3 },
}
export const PERSONALITY_UNLOCK: Partial<Record<Personality, UnlockReq>> = {
  glitch: { kind: 'matches', target: 5 },
  vyper: { kind: 'hardWins', target: 3 },
  spectre: { kind: 'streak', target: 5 },
  zeno: { kind: 'flawless', target: 2 },
}

export function isUnlocked(
  req: UnlockReq | undefined,
  stats: {
    wins: number
    insaneWins: number
    hardWins: number
    matches: number
    comebacks: number
    bestStreak: number
    jukeCount: number
    flawlessWins: number
  },
): boolean {
  if (!req) return true
  switch (req.kind) {
    case 'wins':
      return stats.wins >= req.target
    case 'insaneWins':
      return stats.insaneWins >= req.target
    case 'hardWins':
      return stats.hardWins >= req.target
    case 'matches':
      return stats.matches >= req.target
    case 'comebacks':
      return stats.comebacks >= req.target
    case 'streak':
      return stats.bestStreak >= req.target
    case 'jukeCount':
      return stats.jukeCount >= req.target
    case 'flawless':
      return stats.flawlessWins >= req.target
    default:
      return true
  }
}

// ---- Grading ----
export function computeGrade(
  result: MatchResult,
  stats: MatchStats,
  difficulty: string,
  mode: GameMode,
): Grade {
  if (result !== 'win') return 'D'
  let score = 50
  // difficulty weight
  const dw =
    difficulty === 'insane' || difficulty === 'zeno'
      ? 30
      : difficulty === 'hard' || difficulty === 'vyper' || difficulty === 'spectre'
        ? 20
        : difficulty === 'normal'
          ? 12
          : 6
  score += dw
  // speed (less time = better) — only meaningful for duel/timeattack
  if (mode === 'timeattack') {
    score += stats.timeSurvived < 12 ? 25 : stats.timeSurvived < 20 ? 15 : 8
  } else if (mode === 'duel') {
    score += stats.timeSurvived < 8 ? 15 : stats.timeSurvived < 12 ? 8 : 3
  } else {
    score += 8
  }
  // flawless (never tagged) bonus
  if (!stats.everTagged) score += 18
  // juke bonus
  score += Math.min(stats.jukeDodges * 5, 20)
  // comeback bonus
  score += Math.min(stats.comebacks * 8, 16)
  // corner trap bonus
  if (stats.cornerWin) score += 8

  if (score >= 115) return 'S'
  if (score >= 90) return 'A'
  if (score >= 70) return 'B'
  if (score >= 55) return 'C'
  return 'D'
}

export const GRADE_COLOR: Record<Grade, string> = {
  S: '#fbbf24',
  A: '#22c55e',
  B: '#38bdf8',
  C: '#a78bfa',
  D: '#64748b',
}
