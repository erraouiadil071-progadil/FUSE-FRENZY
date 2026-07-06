'use client'

import { useEffect } from 'react'
import { useGame } from '@/lib/store'
import { HomeScreen } from '@/components/game/HomeScreen'
import { GameScreen } from '@/components/game/GameScreen'

export default function Home() {
  const phase = useGame((s) => s.phase)
  const hydratePersist = useGame((s) => s.hydratePersist)

  // Hydrate persisted stats/unlocks/achievements from localStorage AFTER mount.
  useEffect(() => {
    hydratePersist()
  }, [hydratePersist])

  if (phase === 'home') return <HomeScreen />
  return <GameScreen />
}
