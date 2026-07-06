'use client'

import { useEffect, useRef } from 'react'
import { useGame, type FxEvent } from '@/lib/store'
import { SKIN_PALETTE, BOT_PALETTE, P2_PALETTE } from '@/lib/game/settings'
import type { Skin } from '@/lib/game/types'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
  gravity: number
  drag: number
  rotation?: number
  rotSpeed?: number
  kind?: 'spark' | 'fireball' | 'smoke' | 'debris' | 'fragment' | 'shockwave'
  expand?: number
  glow?: string
}

type SizeRef = React.MutableRefObject<{ w: number; h: number; dpr: number }>
type FlashRef = React.MutableRefObject<{
  t: number
  color: string
  max: number
} | null>
type ParticlesRef = React.MutableRefObject<Particle[]>

function cellCenter(
  gridSize: number,
  sizeRef: SizeRef,
  x: number,
  y: number,
): { x: number; y: number } {
  const c = sizeRef.current.w / gridSize
  return { x: (x + 0.5) * c, y: (y + 0.5) * c }
}

function pushParticle(arr: Particle[], p: Particle) {
  arr.push(p)
}

function spawnFx(
  fx: FxEvent,
  skin: keyof typeof SKIN_PALETTE,
  p2Skin: Skin,
  gridSize: number,
  sizeRef: SizeRef,
  particles: ParticlesRef,
  flash: FlashRef,
) {
  const skinPal = SKIN_PALETTE[skin]
  const arr = particles.current
  if (fx.kind === 'explosion') {
    const p = cellCenter(gridSize, sizeRef, fx.from.x, fx.from.y)
    const isPlayer = fx.who === 'player'
    const isP2 = fx.who === 'player2'
    const charPal = isPlayer ? skinPal : isP2 ? P2_PALETTE[p2Skin] : BOT_PALETTE.bot
    const charGlow = charPal.glow

    // 24 fireball particles (expanding radial-gradient orbs)
    const fireCols = ['#fff7ed', '#fbbf24', '#f97316', '#ef4444']
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.random() * 0.3
      const sp = 60 + Math.random() * 220
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.5,
        size: 14 + Math.random() * 12,
        color: fireCols[Math.floor(Math.random() * fireCols.length)],
        gravity: -20,
        drag: 1.5,
        kind: 'fireball',
        expand: 60 + Math.random() * 40,
      })
    }

    // 80 sparks (fast streaky lines)
    const sparkCols = ['#fef3c7', '#fbbf24', '#fde68a', '#ffffff']
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 200 + Math.random() * 400
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.5,
        size: 1.5 + Math.random() * 2,
        color: sparkCols[Math.floor(Math.random() * sparkCols.length)],
        gravity: 80,
        drag: 1.2,
        kind: 'spark',
      })
    }

    // 18 smoke puffs (dark, expanding, source-over)
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 30 + Math.random() * 80
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.8,
        size: 18 + Math.random() * 16,
        color: '#1f2937',
        gravity: -20,
        drag: 0.8,
        kind: 'smoke',
        expand: 30 + Math.random() * 20,
      })
    }

    // 22 debris chunks (dark rotating squares, heavy gravity)
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 100 + Math.random() * 280
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.7,
        size: 3 + Math.random() * 5,
        color: '#0b0f1a',
        gravity: 380,
        drag: 0.6,
        kind: 'debris',
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
      })
    }

    // 4x4 grid (16) of character fragments (colored shards matching the character)
    const fragSize = (sizeRef.current.w / gridSize) * 0.14
    const fragSpread = fragSize * 1.1
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const ox = (gx - 1.5) * fragSpread
        const oy = (gy - 1.5) * fragSpread
        const ang = Math.atan2(oy, ox)
        const sp = 120 + Math.random() * 160
        pushParticle(arr, {
          x: p.x + ox,
          y: p.y + oy,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 40,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.6,
          size: fragSize,
          color: charPal.core,
          gravity: 260,
          drag: 0.8,
          kind: 'fragment',
          rotation: ang,
          rotSpeed: (Math.random() - 0.5) * 10,
          glow: charGlow,
        })
      }
    }

    // 12 extra fine fragments (smaller, faster, glow-colored)
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 200 + Math.random() * 300
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.4,
        size: 1.5 + Math.random() * 2,
        color: charGlow,
        gravity: 120,
        drag: 1.0,
        kind: 'fragment',
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        glow: charGlow,
      })
    }

    // 2 shockwave rings (48 particles each, expanding bright rings)
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2
        const sp = r === 0 ? 280 : 180
        pushParticle(arr, {
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0,
          maxLife: 0.45 + r * 0.15,
          size: 3,
          color: r === 0 ? '#ffffff' : '#fbbf24',
          gravity: 0,
          drag: 1.4,
          kind: 'shockwave',
        })
      }
    }

    // 60 embers (colored circles for density)
    const emberCols = ['#fbbf24', '#f97316', '#ef4444', '#f43f5e', charPal.core]
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 80 + Math.random() * 320
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.8,
        size: 1.5 + Math.random() * 2.5,
        color: emberCols[Math.floor(Math.random() * emberCols.length)],
        gravity: 60,
        drag: 1.8,
      })
    }

    flash.current = { t: 0, color: '#ffffff', max: 0.5 }
  } else if (fx.kind === 'swap') {
    const a = cellCenter(gridSize, sizeRef, fx.from.x, fx.from.y)
    const b = cellCenter(gridSize, sizeRef, fx.to.x, fx.to.y)
    const col = fx.who === 'player' ? skinPal.trail : BOT_PALETTE.bot.trail
    const col2 = fx.who === 'player' ? BOT_PALETTE.bot.trail : skinPal.trail
    const steps = 26
    const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = a.x + (b.x - a.x) * t
      const y = a.y + (b.y - a.y) * t
      const spread = 10
      for (let k = 0; k < 2; k++) {
        const off = (Math.random() - 0.5) * spread
        pushParticle(arr, {
          x: x + Math.cos(ang) * off,
          y: y + Math.sin(ang) * off,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.35,
          size: 2 + Math.random() * 3,
          color: Math.random() < 0.5 ? col : col2,
          gravity: 0,
          drag: 3,
        })
      }
    }
    flash.current = { t: 0, color: col, max: 0.18 }
  } else if (fx.kind === 'dash') {
    const a = cellCenter(gridSize, sizeRef, fx.from.x, fx.from.y)
    const b = cellCenter(gridSize, sizeRef, fx.to.x, fx.to.y)
    const col = skinPal.trail
    const steps = 18
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = a.x + (b.x - a.x) * t
      const y = a.y + (b.y - a.y) * t
      pushParticle(arr, {
        x,
        y,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.25,
        size: 2 + Math.random() * 3,
        color: col,
        gravity: 0,
        drag: 4,
      })
    }
  } else if (fx.kind === 'pickup') {
    const p = cellCenter(gridSize, sizeRef, fx.from.x, fx.from.y)
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 60 + Math.random() * 120
      pushParticle(arr, {
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.3,
        size: 2 + Math.random() * 2,
        color: '#fbbf24',
        gravity: 0,
        drag: 3,
      })
    }
    flash.current = { t: 0, color: '#fbbf24', max: 0.14 }
  }
}

/**
 * Canvas overlay for neon particle effects:
 *  - continuous bomb embers while playing
 *  - swap trails, dash streaks, pickup pops, cinematic explosion bursts
 * Fills its parent (absolute inset-0). Uses additive blending for glow.
 */
export function Particles({ gridSize }: { gridSize: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const raf = useRef<number>(0)
  const lastTs = useRef<number>(0)
  const emberAcc = useRef<number>(0)
  const flash = useRef<{ t: number; color: string; max: number } | null>(null)
  const lastFxId = useRef<number>(0)
  const lastFxKey = useRef<string>('')
  const sizeRef = useRef<{ w: number; h: number; dpr: number }>({
    w: 0,
    h: 0,
    dpr: 1,
  })

  // subscribe to fx changes (non-rendering)
  useEffect(() => {
    const unsub = useGame.subscribe((s) => {
      const fx = s.fx
      if (!fx || fx.id === lastFxId.current) return
      const fxKey = `${fx.kind}:${fx.who ?? ''}:${fx.from.x},${fx.from.y}`
      if (fxKey === lastFxKey.current) return
      lastFxId.current = fx.id
      lastFxKey.current = fxKey
      spawnFx(fx, s.settings.skin, s.settings.p2Skin, gridSize, sizeRef, particles, flash)
    })
    return unsub
  }, [gridSize])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      sizeRef.current = { w: rect.width, h: rect.height, dpr }
      canvas.width = Math.floor(rect.width * dpr)
      canvas.height = Math.floor(rect.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const loop = (ts: number) => {
      raf.current = requestAnimationFrame(loop)
      if (!lastTs.current) lastTs.current = ts
      let dt = (ts - lastTs.current) / 1000
      lastTs.current = ts
      if (dt > 0.05) dt = 0.05 // clamp

      const { w, h } = sizeRef.current
      ctx.clearRect(0, 0, w, h)

      // bomb embers while playing
      const gs = useGame.getState()
      if ((gs.phase === 'playing' || gs.phase === 'replay') && gs.bomb.holder) {
        emberAcc.current += dt
        const interval = 0.03
        if (emberAcc.current >= interval) {
          emberAcc.current = 0
          const holderCell =
            gs.bomb.holder === 'player'
              ? gs.player
              : gs.bomb.holder === 'player2'
                ? gs.player2
                : gs.bot
          if (holderCell) {
            const c = cellCenter(gridSize, sizeRef, holderCell.x, holderCell.y)
            const intensity = 1 - gs.fuse / gs.fuseTotal
            const cols = ['#fbbf24', '#f97316', '#ef4444']
            for (let i = 0; i < 2; i++) {
              pushParticle(particles.current, {
                x: c.x + (Math.random() - 0.5) * 8,
                y: c.y + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 30,
                vy: -20 - Math.random() * 40 * (0.5 + intensity),
                life: 0,
                maxLife: 0.5 + Math.random() * 0.4,
                size: 1.5 + Math.random() * 2,
                color: cols[Math.floor(Math.random() * cols.length)],
                gravity: -10,
                drag: 1.5,
              })
            }
          }
        }
      }

      // flash overlay
      if (flash.current) {
        flash.current.t += dt
        const f = flash.current
        const a = Math.max(0, 1 - f.t / f.max) * 0.5
        ctx.globalCompositeOperation = 'lighter'
        ctx.fillStyle = f.color
        ctx.globalAlpha = a
        ctx.fillRect(0, 0, w, h)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        if (f.t >= f.max) flash.current = null
      }

      // update + cull particles
      const arr = particles.current
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i]
        p.life += dt
        if (p.life >= p.maxLife) {
          arr.splice(i, 1)
          continue
        }
        p.vx -= p.vx * p.drag * dt
        p.vy -= p.vy * p.drag * dt
        p.vy += p.gravity * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (p.rotation !== undefined && p.rotSpeed !== undefined)
          p.rotation += p.rotSpeed * dt
      }

      // Pass 1: smoke (source-over, dark, behind everything)
      ctx.globalCompositeOperation = 'source-over'
      for (const p of arr) {
        if (p.kind !== 'smoke') continue
        const lifeRatio = Math.max(0, 1 - p.life / p.maxLife)
        const expandFactor = p.expand ? 1 + (1 - lifeRatio) * 0.6 : 1
        const r = p.size * expandFactor
        ctx.globalAlpha = lifeRatio * 0.5
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      // Pass 2: all other particles (lighter blend, custom render per kind)
      ctx.globalCompositeOperation = 'lighter'
      for (const p of arr) {
        if (p.kind === 'smoke') continue
        const lifeRatio = Math.max(0, 1 - p.life / p.maxLife)
        ctx.globalAlpha = lifeRatio

        if (p.kind === 'fireball') {
          const r = p.size * (1 + (1 - lifeRatio) * 0.8)
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
          grad.addColorStop(0, 'rgba(255,255,255,1)')
          grad.addColorStop(0.3, p.color)
          grad.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'spark') {
          const len = Math.hypot(p.vx, p.vy) * 0.04
          const ang = Math.atan2(p.vy, p.vx)
          ctx.strokeStyle = p.color
          ctx.lineWidth = p.size
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len)
          ctx.stroke()
        } else if (p.kind === 'shockwave') {
          const r = p.size * (1 + (1 - lifeRatio) * 8)
          ctx.strokeStyle = p.color
          ctx.lineWidth = 2 * lifeRatio + 0.5
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.stroke()
        } else if (p.kind === 'debris' || p.kind === 'fragment') {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation ?? 0)
          const s = p.size
          if (p.glow) {
            ctx.shadowColor = p.glow
            ctx.shadowBlur = 8
          }
          ctx.fillStyle = p.color
          ctx.fillRect(-s / 2, -s / 2, s, s)
          ctx.shadowBlur = 0
          ctx.restore()
        } else {
          // embers / default: simple circle
          const r = p.size * lifeRatio
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
    raf.current = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf.current)
      ro.disconnect()
    }
  }, [gridSize])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    />
  )
}
