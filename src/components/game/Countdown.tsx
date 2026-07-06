'use client'

import { useEffect, useState } from 'react'
import { useGame } from '@/lib/store'
import { sound } from '@/lib/sound'

type Stage = 3 | 2 | 1 | 0 // 0 = GO

export function Countdown() {
  const theme = useGame((s) => s.settings.theme)
  const [stage, setStage] = useState<Stage>(3)
  const [key, setKey] = useState(0)

  // Display-only: the actual countdown timers (beeps + beginPlay) are
  // scheduled in the store's startCountdown, independent of this component's
  // lifecycle. This component just updates the visual stage for the overlay.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    timers.push(setTimeout(() => { setStage(2); setKey((k) => k + 1) }, 900))
    timers.push(setTimeout(() => { setStage(1); setKey((k) => k + 1) }, 1800))
    timers.push(setTimeout(() => { setStage(0); setKey((k) => k + 1) }, 2700))
    return () => timers.forEach(clearTimeout)
  }, [])

  const accent =
    theme === 'cyber-grid' ? '#22d3ee' : theme === 'void' ? '#a78bfa' : '#f97316'
  const display = stage === 0 ? 'GO' : String(stage)
  const color = stage === 0 ? '#22c55e' : accent

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center">
      <div
        key={key}
        className="ff-count-pop select-none text-7xl font-black tracking-tight sm:text-9xl"
        style={{
          color,
          textShadow: `0 0 20px ${color}, 0 0 60px ${color}`,
        }}
      >
        {display}
      </div>
    </div>
  )
}
