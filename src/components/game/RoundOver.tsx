'use client'

import { useGame } from '@/lib/store'

export function RoundOver() {
  const rounds = useGame((s) => s.rounds)
  const lastFx = useGame((s) => s.fx)
  if (!rounds) return null
  const playerWon = lastFx?.who === 'bot' || lastFx?.who === 'player2'
  const title = playerWon ? 'ROUND WON' : 'ROUND LOST'
  const color = playerWon ? '#22c55e' : '#f43f5e'
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="ff-fade-in flex flex-col items-center">
        <div
          className="text-5xl font-black tracking-tight sm:text-6xl"
          style={{ color, textShadow: `0 0 24px ${color}` }}
        >
          {title}
        </div>
        <div className="mt-3 flex items-center gap-3 text-lg font-black text-white/80">
          <span className="text-cyan-300">{rounds.playerWins}</span>
          <span className="text-white/40">—</span>
          <span className="text-red-400">{rounds.botWins}</span>
        </div>
        <div className="mt-2 text-xs tracking-widest text-white/40">NEXT ROUND…</div>
      </div>
    </div>
  )
}
