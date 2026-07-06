'use client'

import { useGame } from '@/lib/store'
import { RotateCcw, Home, Share2, Zap, Clock, Crosshair, GitCompare, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MODE_OPTIONS } from '@/lib/game/settings'

export function GameOver() {
  const result = useGame((s) => s.result)
  const grade = useGame((s) => s.grade)
  const replay = useGame((s) => s.replay)
  const goHome = useGame((s) => s.goHome)
  const settings = useGame((s) => s.settings)
  const matchStats = useGame((s) => s.matchStats)
  // Length of the in-engine replay buffer. The WATCH REPLAY button is only
  // offered once a recorded match exists. The store exposes this via a
  // `replayBufferLen` field that may be undefined on older builds, so default
  // to 0 to keep the UI safe.
  const replayBufferLen = useGame((s) => (s as { replayBufferLen?: number }).replayBufferLen ?? 0)
  const [show, setShow] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setShow(true), 480)
    return () => clearTimeout(t)
  }, [])

  if (!result) return null
  const win = result === 'win'
  const title = win ? 'VICTORY' : 'DEFEAT'
  const subtitle = win
    ? settings.players === 2
      ? 'P1 WINS THE DUEL'
      : 'BOT DEFEATED'
    : settings.players === 2
      ? 'P2 WINS THE DUEL'
      : 'YOU GOT TRAPPED'
  const color = win ? '#22c55e' : '#f43f5e'
  const accent = win ? '#86efac' : '#fda4af'

  const diffLabel = (settings.personality ?? settings.difficulty).toUpperCase()
  const modeDef = MODE_OPTIONS.find((m) => m.value === settings.mode)

  const share = async () => {
    const text = win
      ? `I just out-juiced ${diffLabel} in Fuse Frenzy (${modeDef?.label}) — Grade ${grade}! 💣🔥 Can you survive the blast?`
      : `The ${diffLabel} bot trapped me in Fuse Frenzy (${modeDef?.label}) 💀 Rematch incoming...`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Fuse Frenzy', text })
      } else {
        await navigator.clipboard.writeText(text)
      }
    } catch {
      /* ignore */
    }
  }

  const stats = matchStats
  const closestCall = stats.closestCall === 99 ? stats.timeSurvived : stats.closestCall

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-black/85 px-4 py-6 backdrop-blur-sm">
      {show && (
        <div className="ff-fade-in flex w-full max-w-md flex-col items-center gap-4">
          {/* title */}
          <div className="flex flex-col items-center">
            <div
              className="ff-result-in text-center text-6xl font-black tracking-tighter sm:text-7xl"
              style={{ color, textShadow: `0 0 24px ${color}, 0 0 80px ${color}` }}
            >
              {title}
            </div>
            <div className="mt-1 text-xs font-bold tracking-[0.3em] sm:text-sm" style={{ color: accent }}>
              {subtitle}
            </div>
          </div>

          {/* stats card */}
          <div className="ff-slide-up grid w-full grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-4">
            <Stat icon={<Clock size={13} />} label="TIME" value={`${stats.timeSurvived.toFixed(1)}s`} color="#38bdf8" />
            <Stat icon={<GitCompare size={13} />} label="SWAPS" value={`${stats.swaps}`} color="#a78bfa" />
            <Stat icon={<Zap size={13} />} label="DASHES" value={`${stats.dashes}`} color="#fbbf24" />
            <Stat icon={<Crosshair size={13} />} label="CLOSEST" value={`${closestCall.toFixed(1)}s`} color="#f43f5e" />
          </div>

          {/* watch replay — only when an in-engine replay buffer exists */}
          {replayBufferLen > 0 && (
            <button
              onClick={() => useGame.getState().startReplay()}
              className="ff-slide-up flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 py-2.5 text-xs font-bold tracking-wider text-cyan-300 transition hover:bg-cyan-400/20 active:scale-95"
            >
              <Play size={14} /> WATCH REPLAY
            </button>
          )}

          {/* actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={replay}
              className="ff-play-pulse flex items-center gap-2 rounded-2xl px-8 py-4 text-lg font-black tracking-wider transition active:scale-95"
              style={{ background: `linear-gradient(135deg, ${color}, ${accent})`, color: '#0a0a0a' }}
            >
              <RotateCcw size={20} />
              REPLAY
            </button>
            <button onClick={goHome} className="flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-4 text-sm font-bold tracking-wider text-white/90 transition hover:bg-white/10 active:scale-95">
              <Home size={16} />
              HOME
            </button>
            <button onClick={share} className="flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-4 text-sm font-bold tracking-wider text-white/90 transition hover:bg-white/10 active:scale-95">
              <Share2 size={16} />
              SHARE
            </button>
          </div>

          <p className="text-[10px] tracking-widest text-white/30">
            {diffLabel} · {settings.arenaSize.toUpperCase()} · {settings.matchSpeed.toUpperCase()} · {modeDef?.label.toUpperCase()}
          </p>
        </div>
      )}
    </div>
  )
}

function Stat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-1 text-[9px] font-bold tracking-widest text-white/40">{icon}{label}</div>
      <div className="text-lg font-black" style={{ color }}>{value}</div>
    </div>
  )
}
