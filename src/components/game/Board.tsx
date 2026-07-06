'use client'

import { useEffect, useRef } from 'react'
import { useGame, fuseRatio } from '@/lib/store'
import {
  SKIN_PALETTE,
  P2_PALETTE,
  BOT_PALETTE,
  THEME_PALETTE,
  POWER_PALETTE,
} from '@/lib/game/settings'
import { Particles } from './Particles'
import type { Dir, PowerUp } from '@/lib/game/types'

function bombColor(ratio: number): string {
  if (ratio > 0.5) return '#22c55e'
  if (ratio > 0.2) return '#fbbf24'
  return '#ef4444'
}

const FACING_ROT: Record<Dir, number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
}

export function Board() {
  const grid = useGame((s) => s.grid)
  const player = useGame((s) => s.player)
  const player2 = useGame((s) => s.player2)
  const bot = useGame((s) => s.bot)
  const bomb = useGame((s) => s.bomb)
  const ratio = useGame(fuseRatio)
  const skin = useGame((s) => s.settings.skin)
  const p2Skin = useGame((s) => s.settings.p2Skin)
  const theme = useGame((s) => s.settings.theme)
  const personality = useGame((s) => s.settings.personality)
  const powerUps = useGame((s) => s.powerUps)
  const effects = useGame((s) => s.effects)
  const fx = useGame((s) => s.fx)
  const fxSeq = useGame((s) => s.fxSeq)
  const phase = useGame((s) => s.phase)
  const explosionFlash = useGame((s) => s.explosionFlash)
  const shrinkWarning = useGame((s) => s.shrinkWarning)

  // Once a character explodes, it stays destroyed for the rest of the
  // explosion sequence AND the gameover/roundover phase. We can't rely on
  // explosionFlash > 0 alone because the flash decays to 0 before the
  // gameover frame — that would make the character reappear. Instead, hide
  // the character whenever the current fx is an explosion (which persists
  // through the exploding → gameover transition in both live and replay).
  const explodingWho =
    phase === 'exploding' || phase === 'gameover' || phase === 'roundover' || explosionFlash > 0
      ? (fx?.kind === 'explosion' ? fx.who : (explosionFlash > 0 ? fx?.who : null))
      : null

  const shakeRef = useRef<HTMLDivElement>(null)
  const punchRef = useRef<HTMLDivElement>(null)
  const lastFxKey = useRef<string>('')
  useEffect(() => {
    if (fx && fx.kind === 'explosion') {
      const fxKey = `${fx.kind}:${fx.who ?? ''}:${fx.from.x},${fx.from.y}`
      if (fxKey === lastFxKey.current) return
      lastFxKey.current = fxKey
      const el = shakeRef.current
      if (el) {
        el.classList.remove('ff-shake')
        void el.offsetWidth
        el.classList.add('ff-shake')
        const t = setTimeout(() => el.classList.remove('ff-shake'), 700)
        return () => clearTimeout(t)
      }
    }
  }, [fxSeq, fx])

  useEffect(() => {
    if (fx && fx.kind === 'explosion' && punchRef.current) {
      const fxKey = `${fx.kind}:${fx.who ?? ''}:${fx.from.x},${fx.from.y}`
      if (fxKey === lastFxKey.current) return
      const el = punchRef.current
      el.classList.remove('ff-zoom-punch')
      void el.offsetWidth
      el.classList.add('ff-zoom-punch')
      const t = setTimeout(() => el.classList.remove('ff-zoom-punch'), 500)
      return () => clearTimeout(t)
    }
  }, [fxSeq, fx])

  if (!grid) return null
  const size = grid.size
  const cellPct = 100 / size
  const pal = THEME_PALETTE[theme]
  const skinPal = SKIN_PALETTE[skin]
  const p2Pal = P2_PALETTE[p2Skin]
  const botPal = BOT_PALETTE[personality ?? 'bot']
  const bColor = bombColor(ratio)
  const botFrozen =
    bot && typeof performance !== 'undefined'
      ? performance.now() < effects.botFrozenUntil
      : false

  return (
    <div
      ref={punchRef}
      className="ff-no-select relative aspect-square w-full overflow-hidden rounded-2xl border"
      style={{
        background: `radial-gradient(circle at 50% 40%, ${pal.bg2} 0%, ${pal.bg} 70%)`,
        borderColor: pal.edge,
        boxShadow: `0 0 0 1px ${pal.edge}, 0 20px 60px rgba(0,0,0,0.6), inset 0 0 60px rgba(0,0,0,0.5)`,
      }}
    >
      <div ref={shakeRef} className="absolute inset-0">
        {/* grid lines */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(${pal.grid} 1px, transparent 1px), linear-gradient(90deg, ${pal.grid} 1px, transparent 1px)`,
            backgroundSize: `${cellPct}% ${cellPct}%, ${cellPct}% ${cellPct}%`,
          }}
        />
        <div className="ff-scanlines pointer-events-none absolute inset-0 opacity-40" />

        {/* lethal shrink ring overlay */}
        {grid.shrinkRing && grid.shrinkRing > 0 && (
          <ShrinkRing size={size} ring={grid.shrinkRing} />
        )}
        {/* shrink warning: flashing red border before the ring activates */}
        {shrinkWarning > 0 && (() => {
          const nextRing = (grid.shrinkRing ?? 0) + 1
          if (nextRing >= Math.floor(size / 2)) return null
          const pct = (nextRing / size) * 100
          return (
            <div
              className="pointer-events-none absolute border-2 border-dashed animate-pulse"
              style={{
                left: `${pct}%`,
                top: `${pct}%`,
                right: `${pct}%`,
                bottom: `${pct}%`,
                borderColor: 'rgba(244,63,94,0.8)',
                boxShadow: '0 0 20px rgba(244,63,94,0.5), inset 0 0 20px rgba(244,63,94,0.2)',
                animationDuration: '0.3s',
              }}
            />
          )
        })()}

        {/* obstacles */}
        {grid.obstacles.map((row, y) =>
          row.map((isObs, x) =>
            isObs ? (
              <div
                key={`o-${x}-${y}`}
                className="absolute rounded-md"
                style={{
                  left: `${x * cellPct}%`,
                  top: `${y * cellPct}%`,
                  width: `${cellPct}%`,
                  height: `${cellPct}%`,
                  transform: 'scale(0.86)',
                  background: `linear-gradient(145deg, ${pal.obstacle}, #000)`,
                  boxShadow: `0 0 12px ${pal.obstacleGlow}, inset 0 0 8px rgba(0,0,0,0.7)`,
                  border: `1px solid ${pal.obstacleGlow}`,
                }}
              />
            ) : null,
          ),
        )}

        {/* power-ups */}
        {powerUps.map((pu) => (
          <PowerUpTile key={pu.id} pu={pu} cellPct={cellPct} />
        ))}

        {/* bomb (loose only — attached bomb drawn as badge on holder orb) */}
        {bomb.holder === null && (
          <Entity x={bomb.x} y={bomb.y} cellPct={cellPct} z={30} transitionMs={140}>
            <BombSprite ratio={ratio} color={bColor} />
          </Entity>
        )}

        {/* bot */}
        {bot && explodingWho !== 'bot' && (
          <Entity x={bot.x} y={bot.y} cellPct={cellPct} z={20} transitionMs={140}>
            <Orb
              core={botPal.core}
              glow={botPal.glow}
              facing={bot.facing}
              label={personality ? personality.toUpperCase() : 'BOT'}
              bob
              hasBomb={bot.hasBomb}
              bombRatio={ratio}
              shield={effects.bot.shield}
              frozen={botFrozen}
              frozenTint
            />
          </Entity>
        )}

        {/* player */}
        {explodingWho !== 'player' && (
          <Entity x={player.x} y={player.y} cellPct={cellPct} z={21} transitionMs={140}>
            <Orb
            core={skinPal.core}
            glow={skinPal.glow}
            facing={player.facing}
            label="YOU"
            bob
            ring
            hasBomb={player.hasBomb}
            bombRatio={ratio}
            shield={effects.player.shield}
            speed={typeof performance !== 'undefined' ? performance.now() < effects.player.speedUntil : false}
          />
        </Entity>
        )}

        {/* player 2 */}
        {player2 && explodingWho !== 'player2' && (
          <Entity x={player2.x} y={player2.y} cellPct={cellPct} z={22} transitionMs={140}>
            <Orb
              core={p2Pal.core}
              glow={p2Pal.glow}
              facing={player2.facing}
              label="P2"
              bob
              ring
              hasBomb={player2.hasBomb}
              bombRatio={ratio}
              shield={effects.player2.shield}
              speed={typeof performance !== 'undefined' ? performance.now() < effects.player2.speedUntil : false}
            />
          </Entity>
        )}

        {/* particle overlay */}
        <Particles gridSize={size} />

        {/* corner ticks */}
        <CornerTicks color={pal.edge} />
      </div>
    </div>
  )
}

function ShrinkRing({ size, ring }: { size: number; ring: number }) {
  const pct = (ring / size) * 100
  return (
    <>
      <div
        className="pointer-events-none absolute"
        style={{
          left: `${pct}%`,
          top: `${pct}%`,
          right: `${pct}%`,
          bottom: `${pct}%`,
          boxShadow: `inset 0 0 0 9999px rgba(244,63,94,0.16)`,
        }}
      />
      <div
        className="pointer-events-none absolute border-2 border-dashed border-red-500/60"
        style={{
          left: `${pct}%`,
          top: `${pct}%`,
          right: `${pct}%`,
          bottom: `${pct}%`,
        }}
      />
    </>
  )
}

function PowerUpTile({ pu, cellPct }: { pu: PowerUp; cellPct: number }) {
  const p = POWER_PALETTE[pu.type]
  return (
    <div
      className="absolute flex items-center justify-center"
      style={{
        left: `${pu.x * cellPct}%`,
        top: `${pu.y * cellPct}%`,
        width: `${cellPct}%`,
        height: `${cellPct}%`,
        zIndex: 15,
      }}
    >
      <div
        className="flex h-[60%] w-[60%] rotate-45 items-center justify-center rounded-lg"
        style={{
          background: `linear-gradient(135deg, ${p.color}, #000)`,
          boxShadow: `0 0 14px ${p.color}, inset 0 0 8px rgba(255,255,255,0.3)`,
          border: `1px solid ${p.color}`,
        }}
      >
        <span
          className="-rotate-45 text-sm"
          style={{ filter: `drop-shadow(0 0 4px ${p.color})` }}
        >
          {p.icon}
        </span>
      </div>
    </div>
  )
}

function BombSprite({ ratio, color }: { ratio: number; color: string }) {
  const pulseDur = ratio > 0.5 ? 1.1 : ratio > 0.2 ? 0.6 : 0.3
  return (
    <div className="relative flex items-center justify-center" style={{ animation: `ff-bomb-pulse ${pulseDur}s ease-in-out infinite` }}>
      <div className="absolute rounded-full" style={{ width: '80%', height: '80%', background: `radial-gradient(circle, ${color}44 0%, ${color}00 70%)` }} />
      <div className="absolute" style={{ top: '-8%', width: 7, height: 7, borderRadius: 9999, background: '#fff', boxShadow: `0 0 10px 3px ${color}, 0 0 16px 5px ${color}aa` }} />
      <div className="relative flex items-center justify-center rounded-full" style={{ width: '46%', height: '46%', background: `radial-gradient(circle at 35% 28%, #6b7280, #0b0e14 72%)`, boxShadow: `0 0 18px 4px ${color}, inset 0 0 8px rgba(0,0,0,0.85)`, border: `2px solid ${color}` }}>
        <div className="rounded-full" style={{ width: '30%', height: '30%', background: color, boxShadow: `0 0 10px ${color}` }} />
      </div>
    </div>
  )
}

function HeldBomb({ color, ratio }: { color: string; ratio: number }) {
  const pulseDur = ratio > 0.5 ? 1.1 : ratio > 0.2 ? 0.6 : 0.3
  return (
    <div className="pointer-events-none absolute left-1/2 -translate-x-1/2" style={{ top: '-58%', animation: 'ff-orb-bob 0.7s ease-in-out infinite' }}>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: 46, height: 46, background: `radial-gradient(circle, ${color}55 0%, ${color}00 70%)`, animation: `ff-bomb-pulse ${pulseDur}s ease-in-out infinite` }} />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: 30, height: 30, border: `2px solid ${color}`, boxShadow: `0 0 12px ${color}, 0 0 22px ${color}88`, animation: `ff-bomb-pulse ${pulseDur}s ease-in-out infinite` }} />
      <div className="absolute left-1/2 -translate-x-1/2" style={{ top: -10, width: 7, height: 7, borderRadius: 9999, background: '#fff', boxShadow: `0 0 10px 3px ${color}, 0 0 18px 5px ${color}aa`, animation: 'ff-orb-bob 0.25s ease-in-out infinite' }} />
      <div className="absolute left-1/2 -translate-x-1/2" style={{ top: -4, width: 2, height: 8, background: `${color}`, opacity: 0.7 }} />
      <div className="relative flex items-center justify-center rounded-full" style={{ width: 26, height: 26, background: `radial-gradient(circle at 35% 28%, #6b7280, #0b0e14 72%)`, boxShadow: `0 0 14px 3px ${color}, inset 0 0 8px rgba(0,0,0,0.85)`, border: `2px solid ${color}` }}>
        <div className="rounded-full" style={{ width: 9, height: 9, background: color, boxShadow: `0 0 8px ${color}, 0 0 14px ${color}`, animation: `ff-bomb-pulse ${pulseDur}s ease-in-out infinite` }} />
        <div className="absolute rounded-full bg-white/70" style={{ width: 5, height: 5, top: 4, left: 6 }} />
      </div>
    </div>
  )
}

function Entity({
  x,
  y,
  cellPct,
  z,
  transitionMs,
  children,
}: {
  x: number
  y: number
  cellPct: number
  z: number
  transitionMs: number
  children: React.ReactNode
}) {
  return (
    <div
      className="absolute left-0 top-0 flex items-center justify-center"
      style={{
        width: `${cellPct}%`,
        height: `${cellPct}%`,
        transform: `translate(${x * 100}%, ${y * 100}%)`,
        transition: `transform ${transitionMs}ms cubic-bezier(.2,.8,.2,1)`,
        zIndex: z,
      }}
    >
      {children}
    </div>
  )
}

function Orb({
  core,
  glow,
  facing,
  label,
  bob,
  ring,
  hasBomb,
  bombRatio,
  shield,
  frozen,
  frozenTint,
  speed,
}: {
  core: string
  glow: string
  facing: Dir
  label: string
  bob?: boolean
  ring?: boolean
  hasBomb?: boolean
  bombRatio?: number
  shield?: boolean
  frozen?: boolean
  frozenTint?: boolean
  speed?: boolean
}) {
  const bColor = bombRatio != null ? bombColor(bombRatio) : '#fbbf24'
  return (
    <div
      className="relative flex items-center justify-center"
      style={{
        width: '72%',
        height: '72%',
        animation: bob ? 'ff-orb-bob 1.6s ease-in-out infinite' : undefined,
      }}
    >
      {shield && (
        <div
          className="absolute -inset-[3px] rounded-2xl border-2 border-cyan-300/80"
          style={{ boxShadow: '0 0 12px #38bdf8', animation: 'ff-orb-bob 1.2s ease-in-out infinite' }}
        />
      )}
      {frozen && frozenTint && (
        <div
          className="absolute -inset-[2px] rounded-2xl border-2 border-sky-200/70"
          style={{ boxShadow: '0 0 12px #7dd3fc', background: 'rgba(125,211,252,0.18)' }}
        />
      )}
      {speed && (
        <div
          className="absolute -inset-[2px] rounded-2xl border-2 border-amber-300/70"
          style={{ boxShadow: '0 0 10px #fbbf24' }}
        />
      )}
      <div
        className="absolute inset-0 rounded-2xl"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${core}, ${glow} 60%, #000 120%)`,
          boxShadow: `0 0 18px 2px ${glow}, 0 0 38px 6px ${glow}55, inset 0 0 10px rgba(255,255,255,0.25)`,
          border: ring ? '2px solid rgba(255,255,255,0.85)' : '2px solid rgba(0,0,0,0.4)',
        }}
      />
      <div
        className="absolute"
        style={{
          width: '44%',
          height: '20%',
          background: 'rgba(255,255,255,0.92)',
          borderRadius: 9999,
          transform: `rotate(${FACING_ROT[facing]}deg) translateX(18%)`,
          boxShadow: '0 0 8px rgba(255,255,255,0.6)',
        }}
      />
      {hasBomb && (
        <HeldBomb color={bColor} ratio={bombRatio ?? 1} />
      )}
      <span
        className="absolute -bottom-4 text-[8px] font-bold tracking-widest"
        style={{ color: core, textShadow: `0 0 6px ${glow}` }}
      >
        {label}
      </span>
    </div>
  )
}

function CornerTicks({ color }: { color: string }) {
  const base = 'absolute h-4 w-4 border-current opacity-60 pointer-events-none'
  return (
    <>
      <div className={`${base} left-1 top-1 border-l-2 border-t-2`} style={{ color }} />
      <div className={`${base} right-1 top-1 border-r-2 border-t-2`} style={{ color }} />
      <div className={`${base} bottom-1 left-1 border-b-2 border-l-2`} style={{ color }} />
      <div className={`${base} bottom-1 right-1 border-b-2 border-r-2`} style={{ color }} />
    </>
  )
}
