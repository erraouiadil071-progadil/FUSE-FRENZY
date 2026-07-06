'use client'

import { useGame, fuseRatio } from '@/lib/store'
import { Volume2, VolumeX, Bomb, Zap } from 'lucide-react'
import { MODE_OPTIONS, DASH_COOLDOWN } from '@/lib/game/settings'
import type { GameMode } from '@/lib/game/types'

export function HUD() {
  const fuse = useGame(fuseRatio)
  const sec = useGame((s) => Math.max(0, Math.ceil(s.fuse)))
  // Select raw, state-derived timestamps (stable between store updates).
  // Computing time-derived ratios/booleans inside a useGame selector would
  // make the selector non-deterministic (reads performance.now()), which
  // breaks useSyncExternalStore and triggers "Maximum update depth exceeded".
  // Instead we select the raw timestamps and derive the values in the
  // component body — HUD re-renders every frame via the fuse subscription,
  // so the dash meters stay smooth.
  const dashReadyAt = useGame((s) => s.dashReadyAt)
  const p2DashReadyAt = useGame((s) => s.p2DashReadyAt)
  const playerSpeedUntil = useGame((s) => s.effects.player.speedUntil)
  const holder = useGame((s) => s.bomb.holder)
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)
  const mode = useGame((s) => s.settings.mode)
  const players = useGame((s) => s.settings.players)
  const rounds = useGame((s) => s.rounds)
  const matchStats = useGame((s) => s.matchStats)
  const playerShield = useGame((s) => s.effects.player.shield)
  const phase = useGame((s) => s.phase)

  const now = typeof performance !== 'undefined' ? performance.now() : 0
  const dash =
    dashReadyAt <= 0 || now >= dashReadyAt
      ? 1
      : Math.max(0, 1 - (dashReadyAt - now) / DASH_COOLDOWN)
  const p2Dash =
    p2DashReadyAt <= 0 || now >= p2DashReadyAt
      ? 1
      : Math.max(0, 1 - (p2DashReadyAt - now) / DASH_COOLDOWN)
  const playerSpeed = now < playerSpeedUntil

  const color = fuse > 0.5 ? '#22c55e' : fuse > 0.2 ? '#fbbf24' : '#ef4444'
  const r = 26
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - fuse)
  const danger = fuse <= 0.27

  const holderLabel =
    holder === 'player'
      ? 'YOU HOLD'
      : holder === 'bot'
        ? 'BOT HOLDS'
        : holder === 'player2'
          ? 'P2 HOLDS'
          : 'BOMB LOOSE'
  const holderColor =
    holder === 'player' ? '#ef4444' : holder === 'bot' || holder === 'player2' ? '#22c55e' : '#fbbf24'

  const modeDef = MODE_OPTIONS.find((m) => m.value === mode)

  return (
    <div className="flex w-full flex-col gap-2">
      {/* top row: mode + rounds + mute */}
      <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-white/50">
        <div className="flex items-center gap-1.5">
          <span>{modeDef?.icon}</span>
          <span style={{ color: modeDef?.accent }}>{modeDef?.label.toUpperCase()}</span>
          {rounds && (
            <span className="ml-2 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-white/70">
              YOU {rounds.playerWins} · BOT {rounds.botWins}
            </span>
          )}
          {mode === 'endless' && (
            <span className="ml-2 text-cyan-300">
              {matchStats.timeSurvived.toFixed(1)}s
            </span>
          )}
        </div>
        <button
          onClick={toggleMute}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/60 transition hover:bg-white/10 active:scale-95"
          aria-label={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      </div>

      {/* main row */}
      <div className="flex w-full items-center justify-between gap-3">
        {/* holder chip + effects */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <div
            className="flex items-center gap-1.5 rounded-full border px-2.5 py-1"
            style={{ borderColor: `${holderColor}88`, background: `${holderColor}1a`, color: holderColor }}
          >
            <Bomb size={12} className="shrink-0" />
            <span className="truncate text-[10px] font-bold tracking-wider">{holderLabel}</span>
          </div>
          <div className="flex gap-1">
            {playerShield && (
              <span className="rounded-full border border-cyan-400/50 bg-cyan-400/10 px-1.5 py-0.5 text-[8px] font-bold text-cyan-300">🛡 SHIELD</span>
            )}
            {playerSpeed && (
              <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-bold text-amber-300">⚡ SPEED</span>
            )}
          </div>
        </div>

        {/* fuse ring */}
        <div
          className={`relative flex h-16 w-16 shrink-0 items-center justify-center ${danger ? 'rounded-full' : ''}`}
          style={danger ? { boxShadow: `inset 0 0 20px 4px ${color}55` } : undefined}
        >
          <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
            <circle
              cx="32"
              cy="32"
              r={r}
              fill="none"
              stroke={color}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              style={{
                filter: `drop-shadow(0 0 6px ${color})`,
                // During replay, snapshots load in discrete jumps — the CSS
                // transition would lag the number. Disable it so the ring and
                // number stay perfectly synchronized.
                transition: phase === 'replay' ? 'none' : 'stroke-dashoffset 0.1s linear, stroke 0.3s',
              }}
            />
          </svg>
          <div className="absolute flex flex-col items-center" style={{ color }}>
            <span className="text-xl font-black leading-none" style={{ textShadow: `0 0 10px ${color}` }}>{sec}</span>
          </div>
        </div>

        {/* dash(es) */}
        <div className="flex flex-1 items-center justify-end gap-2">
          <DashMeter label="DASH" ratio={dash} color="#22d3ee" />
          {players === 2 && <DashMeter label="P2 DASH" ratio={p2Dash} color="#a78bfa" />}
        </div>
      </div>
    </div>
  )
}

function DashMeter({ label, ratio, color }: { label: string; ratio: number; color: string }) {
  const ready = ratio >= 1
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1 text-[9px] font-bold tracking-wider" style={{ color: ready ? color : '#64748b' }}>
        <Zap size={11} />
        {label}
      </div>
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-100"
          style={{
            width: `${Math.round(ratio * 100)}%`,
            background: ready ? color : '#475569',
            boxShadow: ready ? `0 0 8px ${color}` : 'none',
          }}
        />
      </div>
    </div>
  )
}

export { MODE_OPTIONS }
export type { GameMode }
