'use client'

import type { Dir } from '@/lib/game/types'
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Zap } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  onPressDir: (dir: Dir, down: boolean, who?: 'player' | 'player2') => void
  onDash: (who: 'player' | 'player2') => void
  dashReady: boolean
  p2DashReady?: boolean
  players: 1 | 2
}

export function Controls({ onPressDir, onDash, dashReady, p2DashReady, players }: Props) {
  const mkHandlers = (dir: Dir, who: 'player' | 'player2' = 'player') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      onPressDir(dir, true, who)
    },
    onPointerUp: () => onPressDir(dir, false, who),
    onPointerCancel: () => onPressDir(dir, false, who),
    onPointerLeave: () => onPressDir(dir, false, who),
  })

  const btn =
    'flex touch-none items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 backdrop-blur-sm transition active:scale-90 active:bg-white/15'

  if (players === 2) {
    return (
      <div className="flex w-full items-center justify-between gap-3">
        <Pad
          accent="#22d3ee"
          label="P1"
          mkHandlers={(d) => mkHandlers(d, 'player')}
          btn={btn}
        />
        <DashBtn label="DASH" ready={dashReady} color="#22d3ee" onClick={() => onDash('player')} />
        <DashBtn label="P2 DASH" ready={!!p2DashReady} color="#a78bfa" onClick={() => onDash('player2')} />
        <Pad
          accent="#a78bfa"
          label="P2"
          mkHandlers={(d) => mkHandlers(d, 'player2')}
          btn={btn}
        />
      </div>
    )
  }

  return (
    <div className="flex w-full items-center justify-between gap-4">
      <div className="grid grid-cols-3 grid-rows-3 gap-1.5" style={{ width: 168, height: 168 }}>
        <div />
        <button className={btn} aria-label="Up" {...mkHandlers('up')}>
          <ChevronUp size={26} />
        </button>
        <div />
        <button className={btn} aria-label="Left" {...mkHandlers('left')}>
          <ChevronLeft size={26} />
        </button>
        <div className="flex items-center justify-center">
          <div className="h-3 w-3 rounded-full bg-white/20" />
        </div>
        <button className={btn} aria-label="Right" {...mkHandlers('right')}>
          <ChevronRight size={26} />
        </button>
        <div />
        <button className={btn} aria-label="Down" {...mkHandlers('down')}>
          <ChevronDown size={26} />
        </button>
        <div />
      </div>
      <DashBtn label="DASH" ready={dashReady} color="#22d3ee" onClick={() => onDash('player')} big />
    </div>
  )
}

function Pad({
  accent,
  label,
  mkHandlers,
  btn,
}: {
  accent: string
  label: string
  mkHandlers: (d: Dir) => Record<string, (e: React.PointerEvent) => void>
  btn: string
}) {
  const sz = 'flex h-9 w-9'
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[9px] font-bold tracking-widest" style={{ color: accent }}>{label}</span>
      <div className="grid grid-cols-3 grid-rows-3 gap-1" style={{ width: 120, height: 120 }}>
        <div />
        <button className={`${btn} ${sz}`} aria-label={`${label} Up`} {...mkHandlers('up')}>
          <ChevronUp size={20} />
        </button>
        <div />
        <button className={`${btn} ${sz}`} aria-label={`${label} Left`} {...mkHandlers('left')}>
          <ChevronLeft size={20} />
        </button>
        <div />
        <button className={`${btn} ${sz}`} aria-label={`${label} Right`} {...mkHandlers('right')}>
          <ChevronRight size={20} />
        </button>
        <div />
        <button className={`${btn} ${sz}`} aria-label={`${label} Down`} {...mkHandlers('down')}>
          <ChevronDown size={20} />
        </button>
        <div />
      </div>
    </div>
  )
}

function DashBtn({
  label,
  ready,
  color,
  onClick,
  big,
}: {
  label: string
  ready: boolean
  color: string
  onClick: () => void
  big?: boolean
}): ReactNode {
  return (
    <button
      onPointerDown={(e) => {
        e.preventDefault()
        onClick()
      }}
      className={`flex touch-none flex-col items-center justify-center rounded-full border text-[10px] font-bold tracking-widest transition active:scale-90 ${
        big ? 'h-20 w-20 text-[11px]' : 'h-14 w-14 text-[9px]'
      } ${
        ready
          ? 'border-current bg-current/10'
          : 'border-white/10 bg-white/5 text-white/30'
      }`}
      style={
        ready
          ? { color, boxShadow: `0 0 18px ${color}80`, background: `${color}1a` }
          : undefined
      }
    >
      <Zap size={big ? 22 : 16} />
      {label}
    </button>
  )
}
