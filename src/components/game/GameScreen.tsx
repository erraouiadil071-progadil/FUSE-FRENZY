'use client'

import { useEffect, useRef } from 'react'
import { useGame } from '@/lib/store'
import type { Dir } from '@/lib/game/types'
import { Board } from './Board'
import { HUD } from './HUD'
import { Countdown } from './Countdown'
import { Controls } from './Controls'
import { GameOver } from './GameOver'
import { RoundOver } from './RoundOver'
import { ReplayViewer } from './ReplayViewer'
import { LogOut } from 'lucide-react'

const P1_KEYS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}
const P2_KEYS: Record<string, Dir> = {
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
}

export function GameScreen() {
  const phase = useGame((s) => s.phase)
  const players = useGame((s) => s.settings.players)
  const movePlayer = useGame((s) => s.movePlayer)
  const dashPlayer = useGame((s) => s.dashPlayer)
  const goHome = useGame((s) => s.goHome)
  const nextRound = useGame((s) => s.nextRound)
  const recordReplayFrame = useGame((s) => s.recordReplayFrame)
  const explosionFlash = useGame((s) => s.explosionFlash)
  const dashReady = useGame((s) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0
    return now >= s.dashReadyAt
  })
  const p2DashReady = useGame((s) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0
    return now >= s.p2DashReadyAt
  })

  const p1Held = useRef<Dir | null>(null)
  const p2Held = useRef<Dir | null>(null)
  const lastTs = useRef<number>(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  // game loop — always running. Uses NO React state dependencies so the
  // effect never re-runs (which would cancel/restart the rAF and lose frames).
  // All state is read from the store via useGame.getState() inside the loop.
  useEffect(() => {
    let raf = 0
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop)
      const gs = useGame.getState()
      const currentPhase = gs.phase
      if (currentPhase !== 'countdown' && currentPhase !== 'playing' && currentPhase !== 'exploding') {
        lastTs.current = 0
        return
      }
      if (!lastTs.current) lastTs.current = ts
      let dt = (ts - lastTs.current) / 1000
      lastTs.current = ts
      if (dt > 0.05) dt = 0.05
      if (currentPhase === 'playing' || currentPhase === 'exploding') {
        gs.tick(dt)
      }
      // Record a frame for ALL active phases (countdown + playing + exploding)
      // so the replay faithfully reproduces the entire round from the 3→2→1→GO
      // countdown through gameplay and the end-of-round explosion. None of the
      // components rendered during countdown (Board, HUD, Countdown) subscribe
      // to replayBuffer, so these set() calls don't cause re-renders that could
      // remount/unmount the Countdown component or clear its setTimeout timers.
      gs.recordReplayFrame()
      const hd = p1Held.current
      if (hd) gs.movePlayer(hd, 'player')
      const hd2 = p2Held.current
      if (hd2 && gs.settings.players === 2) gs.movePlayer(hd2, 'player2')
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // roundover auto-advance
  useEffect(() => {
    if (phase === 'roundover') {
      const t = setTimeout(() => nextRound(), 1700)
      return () => clearTimeout(t)
    }
  }, [phase, nextRound])

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // P1 arrows + space
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault()
        const dir = p1Held.current ?? useGame.getState().player.facing
        dashPlayer(dir, 'player')
        return
      }
      if (e.key === 'Shift' && players === 2) {
        // P2 dash via Shift
        e.preventDefault()
        const dir = p2Held.current ?? useGame.getState().player2?.facing ?? 'right'
        dashPlayer(dir, 'player2')
        return
      }
      const d1 = P1_KEYS[e.key]
      if (d1) {
        e.preventDefault()
        p1Held.current = d1
        movePlayer(d1, 'player')
        return
      }
      if (players === 2) {
        const d2 = P2_KEYS[e.key]
        if (d2) {
          e.preventDefault()
          p2Held.current = d2
          movePlayer(d2, 'player2')
        }
      }
    }
    const up = (e: KeyboardEvent) => {
      const d1 = P1_KEYS[e.key]
      if (d1 && p1Held.current === d1) p1Held.current = null
      const d2 = P2_KEYS[e.key]
      if (d2 && p2Held.current === d2) p2Held.current = null
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [movePlayer, dashPlayer, players])

  // swipe (P1)
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchStart.current
    if (!s) return
    touchStart.current = null
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x
    const dy = t.clientY - s.y
    const adx = Math.abs(dx)
    const ady = Math.abs(dy)
    if (Math.max(adx, ady) < 22) return
    const dir: Dir = adx > ady ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
    movePlayer(dir, 'player')
  }

  const handlePressDir = (dir: Dir, down: boolean, who: 'player' | 'player2' = 'player') => {
    const ref = who === 'player' ? p1Held : p2Held
    if (down) {
      ref.current = dir
      movePlayer(dir, who)
    } else if (ref.current === dir) {
      ref.current = null
    }
  }
  const handleDash = (who: 'player' | 'player2') => {
    const ref = who === 'player' ? p1Held : p2Held
    const facing =
      who === 'player'
        ? useGame.getState().player.facing
        : useGame.getState().player2?.facing ?? 'right'
    dashPlayer(ref.current ?? facing, who)
  }

  const isReplay = phase === 'replay'

  return (
    <div className="ff-no-select relative flex min-h-screen flex-col bg-[#05060a] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(800px 500px at 50% -10%, rgba(244,63,94,0.18), transparent 60%), radial-gradient(600px 400px at 50% 110%, rgba(34,211,238,0.12), transparent 60%)',
        }}
      />

      {/* explosion white-flash overlay */}
      {explosionFlash > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-40"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${explosionFlash}) 0%, rgba(255,200,120,${explosionFlash * 0.7}) 40%, rgba(244,63,94,${explosionFlash * 0.4}) 100%)`,
            opacity: explosionFlash,
          }}
          aria-hidden
        />
      )}

      {!isReplay && (
        <header className="relative z-10 flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-black tracking-tighter" style={{ color: '#f43f5e', textShadow: '0 0 12px #f43f5e' }}>FUSE</span>
            <span className="text-lg font-black tracking-tighter text-white" style={{ textShadow: '0 0 12px #22d3ee' }}>FRENZY</span>
          </div>
          <button
            onClick={goHome}
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold tracking-wider text-white/70 transition hover:bg-white/10 active:scale-95"
          >
            <LogOut size={14} />
            QUIT
          </button>
        </header>
      )}

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-4">
        {!isReplay && (
          <>
            <div className="w-full max-w-[min(92vw,520px)]">
              <HUD />
            </div>
            <div className="w-full max-w-[min(92vw,520px)]" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <Board />
            </div>
          </>
        )}
        {!isReplay && (
          <div className="w-full max-w-[min(92vw,560px)]">
            <Controls
              onPressDir={handlePressDir}
              onDash={handleDash}
              dashReady={dashReady}
              p2DashReady={p2DashReady}
              players={players}
            />
          </div>
        )}
      </main>

      {!isReplay && (
        <footer className="relative z-10 mt-auto px-4 pb-3 text-center text-[10px] tracking-widest text-white/30">
          {players === 2
            ? 'P1: ARROWS + SPACE  ·  P2: WASD + SHIFT'
            : 'WASD / ARROWS · SWIPE · D-PAD  ·  SPACE = DASH'}
        </footer>
      )}

      {phase === 'countdown' && <Countdown />}
      {phase === 'roundover' && <RoundOver />}
      {phase === 'gameover' && <GameOver />}
      {phase === 'replay' && <ReplayViewer />}
    </div>
  )
}
