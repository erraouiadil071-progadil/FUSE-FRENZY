// Achievement definitions + cumulative check predicate for Fuse Frenzy.
//
// Pure, SSR-safe, no external deps. The check function operates on the
// CUMULATIVE `PersistStats` (so it is idempotent — calling it twice with the
// same stats yields the same result). Callers diff the returned list against
// the persisted achievement ids to find newly-unlocked ones.
//
// NOTE: This module only imports the *type* `PersistStats` from `./persistence`
// (no runtime import), so there is no runtime circular dependency even though
// `persistence.ts` imports `checkAchievements` from here at runtime.

import type { MatchStats, MatchResult, Grade, GameMode } from './types'
import type { PersistStats } from './persistence'

// ---- Public types ----

export interface Achievement {
  id: string
  name: string
  desc: string
  icon: string // emoji
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
}

/** Context for match-specific predicates. */
export interface AchContext {
  result: MatchResult
  grade: Grade
  mode: GameMode
  difficulty: string
  matchStats: MatchStats
}

type Predicate = (stats: PersistStats, ctx: AchContext) => boolean

// Internal def carries the predicate; the exported `ACHIEVEMENTS` strips it.
interface AchDef extends Achievement {
  check: Predicate
}

// ---- Safe accessors (guard undefined map keys → 0) ----

function gradeCount(stats: PersistStats, grade: string): number {
  return stats.bestGradeCount?.[grade] ?? 0
}

function bestOf(stats: PersistStats, mode: GameMode): number {
  return stats.personalBests?.[mode] ?? 0
}

// ---- Achievement definitions (24 total) ----
// Predicates prefer CUMULATIVE counters (e.g. flawlessWins, cornerTrapWins)
// over per-match flags for idempotency. Match-context (`ctx`) is available
// for the rare case a cumulative counter doesn't exist.

const DEFS: AchDef[] = [
  // ===== Bronze (early / onboarding) =====
  {
    id: 'first-win',
    name: 'First Blood',
    desc: 'Win your first duel',
    icon: '💥',
    tier: 'bronze',
    check: (s) => s.wins >= 1,
  },
  {
    id: 'first-dash',
    name: 'Slippery',
    desc: 'Use your first dash',
    icon: '💨',
    tier: 'bronze',
    check: (s) => s.totalDashes >= 1,
  },
  {
    id: 'five-matches',
    name: 'Getting Warm',
    desc: 'Play 5 matches',
    icon: '🔥',
    tier: 'bronze',
    check: (s) => s.matches >= 5,
  },
  {
    id: 'first-swap',
    name: 'Hot Potato',
    desc: 'Make your first swap',
    icon: '🥔',
    tier: 'bronze',
    check: (s) => s.totalSwaps >= 1,
  },
  {
    id: 'grade-c',
    name: 'Passing Grade',
    desc: 'Earn a C rank or better',
    icon: '📝',
    tier: 'bronze',
    check: (s) =>
      gradeCount(s, 'C') + gradeCount(s, 'B') + gradeCount(s, 'A') + gradeCount(s, 'S') >= 1,
  },

  // ===== Silver (skill) =====
  {
    id: 'streak-3',
    name: 'On a Roll',
    desc: 'Win 3 in a row',
    icon: '🎯',
    tier: 'silver',
    check: (s) => s.bestStreak >= 3,
  },
  {
    id: 'hard-win',
    name: 'Bot Breaker',
    desc: 'Beat Hard difficulty',
    icon: '⚔️',
    tier: 'silver',
    check: (s) => s.hardWins >= 1,
  },
  {
    id: 'ten-wins',
    name: 'Duelist',
    desc: 'Win 10 matches',
    icon: '🏅',
    tier: 'silver',
    check: (s) => s.wins >= 10,
  },
  {
    id: 'juke-5',
    name: 'Juke Master',
    desc: 'Dash-dodge 5 times total',
    icon: '🌀',
    tier: 'silver',
    check: (s) => s.jukeCount >= 5,
  },
  {
    id: 'comeback-1',
    name: 'Comeback King',
    desc: 'Win after holding the bomb with under 2s left',
    icon: '👑',
    tier: 'silver',
    check: (s) => s.comebacks >= 1,
  },
  {
    id: 'grade-b',
    name: 'Sharp',
    desc: 'Earn a B rank or better',
    icon: '✨',
    tier: 'silver',
    check: (s) => gradeCount(s, 'B') + gradeCount(s, 'A') + gradeCount(s, 'S') >= 1,
  },
  {
    id: 'endless-30',
    name: 'Survivor',
    desc: 'Survive 30s in Endless',
    icon: '♾️',
    tier: 'silver',
    check: (s) => bestOf(s, 'endless') >= 30,
  },

  // ===== Gold (mastery) =====
  {
    id: 'streak-7',
    name: 'Unstoppable',
    desc: 'Win 7 in a row',
    icon: '🚀',
    tier: 'gold',
    check: (s) => s.bestStreak >= 7,
  },
  {
    id: 'insane-win',
    name: 'No Mercy',
    desc: 'Beat Insane difficulty',
    icon: '🩸',
    tier: 'gold',
    check: (s) => s.insaneWins >= 1,
  },
  {
    id: 'flawless-1',
    name: 'Untouchable',
    desc: 'Win without ever holding the bomb',
    icon: '🛡️',
    tier: 'gold',
    check: (s) => s.flawlessWins >= 1,
  },
  {
    id: 'corner-trap',
    name: 'Cornered',
    desc: 'Win by trapping the bot in a corner',
    icon: '🔒',
    tier: 'gold',
    check: (s) => s.cornerTrapWins >= 1,
  },
  {
    id: 'grade-s',
    name: 'Perfectionist',
    desc: 'Earn an S rank',
    icon: '💎',
    tier: 'gold',
    check: (s) => gradeCount(s, 'S') >= 1,
  },
  {
    id: 'timeattack-fast',
    name: 'Speed Demon',
    desc: 'Win Time Attack in under 12s',
    icon: '⚡',
    tier: 'gold',
    check: (s) => {
      const t = bestOf(s, 'timeattack')
      return t > 0 && t <= 12
    },
  },
  {
    id: 'bo3-sweep',
    name: 'Clean Sweep',
    desc: 'Compete in 30 matches',
    icon: '🧹',
    tier: 'gold',
    check: (s) => s.matches >= 30,
  },
  {
    id: 'juke-25',
    name: 'Phantom Dancer',
    desc: 'Dash-dodge 25 times',
    icon: '👻',
    tier: 'gold',
    check: (s) => s.jukeCount >= 25,
  },

  // ===== Platinum (legend) =====
  {
    id: 'streak-15',
    name: 'Legend',
    desc: 'Win 15 in a row',
    icon: '👑',
    tier: 'platinum',
    check: (s) => s.bestStreak >= 15,
  },
  {
    id: 'insane-5',
    name: 'Bot Whisperer',
    desc: 'Beat Insane 5 times',
    icon: '🧠',
    tier: 'platinum',
    check: (s) => s.insaneWins >= 5,
  },
  {
    id: 'grade-s-5',
    name: 'Grandmaster',
    desc: 'Earn 5 S ranks',
    icon: '🏆',
    tier: 'platinum',
    check: (s) => gradeCount(s, 'S') >= 5,
  },
  {
    id: 'comebacks-5',
    name: 'Houdini',
    desc: '5 comeback wins',
    icon: '🎩',
    tier: 'platinum',
    check: (s) => s.comebacks >= 5,
  },
]

// Strip the `check` predicate to produce the public Achievement shape.
function publicAch(def: AchDef): Achievement {
  return { id: def.id, name: def.name, desc: def.desc, icon: def.icon, tier: def.tier }
}

/** The full list of achievement definitions (without internal predicates). */
export const ACHIEVEMENTS: Achievement[] = DEFS.map(publicAch)

/**
 * Returns ALL achievements the player has now earned, based on the cumulative
 * `stats`. Idempotent: same `stats` → same result. The caller diffs the
 * returned ids against persisted achievement ids to detect new unlocks.
 *
 * The `lastMatch` context is accepted for match-specific predicates, but every
 * predicate here reads from cumulative counters (flawlessWins, cornerTrapWins,
 * comebacks, etc.) which are themselves updated by `recordMatch`, so the
 * result depends only on `stats`.
 */
export function checkAchievements(
  stats: PersistStats,
  lastMatch: {
    result: MatchResult
    grade: Grade
    mode: GameMode
    difficulty: string
    matchStats: MatchStats
  },
): Achievement[] {
  const ctx: AchContext = lastMatch
  const earned: Achievement[] = []
  for (const def of DEFS) {
    if (def.check(stats, ctx)) {
      earned.push(publicAch(def))
    }
  }
  return earned
}
