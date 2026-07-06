'use client'

// ReplayViewer — restores a recorded match by replaying GameSnapshot frames
// through the real Board/HUD components at 60fps × speed. Frame-diffing against
// the previously-loaded snapshot fires cinematic SFX (countdown beeps, music
// bed start/stop, swap whoosh, explosion, final-3s tick) and keeps the music
// intensity synced to the fuse ratio.
//
// NOTE: depends on three store members added by the parallel replay-migration
// agent: `replayBuffer` (GameSnapshot[]), `loadReplayFrame(snap)`, and
// `stopReplay()`. They are accessed defensively below so this file compiles
// in isolation; the migration wires up the actual implementations.

import { useEffect, useRef, useState } from 'react'
import { useGame } from '@/lib/store'
import { sound } from '@/lib/sound'
import { Play, Pause, X, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import type { GameSnapshot } from '@/lib/game/types'
import { Board } from './Board'
import { HUD } from './HUD'

const SPEEDS = [0.5, 1, 2] as const
const FRAME_MS = 1000 / 60 // base 60fps tick
// Countdown beeps fire at 900/1800/2700ms (scheduleCountdownTimers), beginPlay
// at 3350ms. At 60fps that's 54 frames per stage. Using 54 (not a rounded 45)
// keeps the replay's visual stage changes + beep SFX perfectly aligned with
// the real countdown timing.
const FRAMES_PER_COUNT_STAGE = 54

type Stage = 3 | 2 | 1 | 0 // 0 = GO

// Defensive accessor: the replay migration adds these members to GameState.
// Casting through `unknown` keeps this file type-clean even if the store
// hasn't yet been migrated at the time this file is restored.
type ReplayStore = {
  replayBuffer?: GameSnapshot[]
  loadReplayFrame?: (snap: GameSnapshot) => void
  stopReplay?: () => void
}

/**
 * Compute the countdown stage for a given frame index by counting consecutive
 * countdown-phase frames from the start of the buffer. Returns null when the
 * frame is not itself in the countdown phase (or the buffer doesn't begin
 * with a countdown run).
 */
function countdownStageFor(buffer: GameSnapshot[], idx: number): Stage | null {
  if (idx < 0 || idx >= buffer.length) return null
  if (buffer[idx].phase !== 'countdown') return null
  let count = 0
  for (let i = 0; i <= idx; i++) {
    if (buffer[i].phase === 'countdown') count++
    else break
  }
  if (count <= FRAMES_PER_COUNT_STAGE) return 3
  if (count <= FRAMES_PER_COUNT_STAGE * 2) return 2
  if (count <= FRAMES_PER_COUNT_STAGE * 3) return 1
  return 0
}

export function ReplayViewer() {
  const replayBuffer = (useGame((s) => (s as unknown as ReplayStore).replayBuffer) ??
    []) as GameSnapshot[]
  const loadReplayFrame = useGame(
    (s) => (s as unknown as ReplayStore).loadReplayFrame,
  ) as ((snap: GameSnapshot) => void) | undefined
  const stopReplay = useGame(
    (s) => (s as unknown as ReplayStore).stopReplay,
  ) as (() => void) | undefined

  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<number>(1)

  // rAF handle + timing accumulators for the playback loop.
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number>(0)
  const accRef = useRef<number>(0)
  // Mirror of `frame` readable from inside the rAF callback without forcing
  // the effect to restart on every frame change.
  const frameRef = useRef<number>(0)
  // Frame-diffing ref: holds the previously-loaded snapshot so transitions
  // can trigger cinematic SFX. Reset to null on seek so the first frame after
  // a seek doesn't diff against the pre-seek frame.
  const prevSnapRef = useRef<GameSnapshot | null>(null)

  const total = replayBuffer.length
  const snap = total > 0 ? replayBuffer[Math.min(frame, total - 1)] : null

  // ---- Seek helper -------------------------------------------------------
  // Seeking clamps the target frame and resets every playback ref so the
  // next loop iteration starts fresh. prevSnapRef is explicitly nulled so
  // the frame-loader effect skips the diff on the next pass.
  const seek = (next: number) => {
    const clamped = total > 0 ? Math.max(0, Math.min(total - 1, next)) : 0
    frameRef.current = clamped
    setFrame(clamped)
    prevSnapRef.current = null
    accRef.current = 0
    lastTsRef.current = 0
  }

  // ---- Frame loader + cinematic frame-diffing ----------------------------
  useEffect(() => {
    if (!snap || !loadReplayFrame) return
    loadReplayFrame(snap)

    const prev = prevSnapRef.current
    if (prev) {
      // Countdown stage transition (3→2→1→GO) → beep
      if (snap.phase === 'countdown' && prev.phase === 'countdown') {
        const prevStage = countdownStageFor(replayBuffer, frame - 1)
        const curStage = countdownStageFor(replayBuffer, frame)
        if (curStage !== null && prevStage !== null && curStage !== prevStage) {
          sound.playCountdownBeep(curStage === 0)
        }
      }
      // Countdown → playing transition → start music bed
      if (snap.phase === 'playing' && prev.phase === 'countdown') {
        sound.startMusic()
      }
      // Bomb holder change → whoosh (swap SFX)
      if (snap.bomb.holder !== prev.bomb.holder) {
        sound.playWhoosh()
      }
      // fxKind transition to 'explosion' → stop music + play explosion
      if (snap.fxKind === 'explosion' && prev.fxKind !== 'explosion') {
        sound.stopMusic()
        sound.playExplosion()
      }
      // Whole-second tick in the final 3 seconds
      const curSec = Math.ceil(snap.fuse)
      const prevSec = Math.ceil(prev.fuse)
      if (curSec !== prevSec && snap.fuse > 0 && snap.fuse <= 3) {
        sound.playTick()
      }
      // Music intensity tracks fuse ratio (tighter fuse → higher intensity)
      if (snap.fuseTotal > 0) {
        const ratio = Math.max(0, Math.min(1, snap.fuse / snap.fuseTotal))
        sound.setIntensity(1 - ratio)
      }
    } else if (snap.phase === 'playing') {
      // First frame after a seek that lands mid-playing → resume the bed.
      sound.startMusic()
      if (snap.fuseTotal > 0) {
        const ratio = Math.max(0, Math.min(1, snap.fuse / snap.fuseTotal))
        sound.setIntensity(1 - ratio)
      }
    }
    prevSnapRef.current = snap
  }, [frame, snap, replayBuffer, loadReplayFrame])

  // ---- Playback loop (60fps × speed) -------------------------------------
  useEffect(() => {
    if (!playing || !total) return
    const loop = (ts: number) => {
      rafRef.current = requestAnimationFrame(loop)
      if (!lastTsRef.current) lastTsRef.current = ts
      const dt = ts - lastTsRef.current
      lastTsRef.current = ts
      accRef.current += dt * speed
      let nextFrame = frameRef.current
      let hitEnd = false
      while (accRef.current >= FRAME_MS) {
        accRef.current -= FRAME_MS
        if (nextFrame < total - 1) {
          nextFrame++
        } else {
          hitEnd = true
          accRef.current = 0
          break
        }
      }
      if (nextFrame !== frameRef.current) {
        frameRef.current = nextFrame
        setFrame(nextFrame)
      }
      // Reached the end of the buffer → pause. Called from the async rAF
      // callback (not the effect body) so it doesn't trigger the
      // react-hooks/set-state-in-effect rule.
      if (hitEnd) setPlaying(false)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      lastTsRef.current = 0
    }
  }, [playing, speed, total])

  // Cleanup on unmount — kill the rAF loop + stop the music bed.
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      sound.stopMusic()
    }
  }, [])

  if (!snap) return null

  const isCountdown = snap.phase === 'countdown'
  const stage = countdownStageFor(replayBuffer, frame)
  const display = stage === 0 ? 'GO' : stage != null ? String(stage) : ''
  const countColor = stage === 0 ? '#22c55e' : '#22d3ee'

  const handlePlayPause = () => setPlaying((p) => !p)
  const handleStep = (delta: number) => {
    setPlaying(false)
    seek(frame + delta)
  }
  const handleRestart = () => {
    seek(0)
    setPlaying(true)
  }
  const handleClose = () => {
    setPlaying(false)
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    sound.stopMusic()
    stopReplay?.()
  }

  const secondsStr = (n: number) => (n / 60).toFixed(2)

  return (
    <div className="ff-no-select relative flex min-h-screen flex-col bg-[#05060a] text-white">
      <style>{REPLAY_SLIDER_CSS}</style>
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(800px 500px at 50% -10%, rgba(244,63,94,0.18), transparent 60%), radial-gradient(600px 400px at 50% 110%, rgba(34,211,238,0.12), transparent 60%)',
        }}
      />

      {/* header */}
      <header className="relative z-10 flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-violet-400/40 bg-violet-400/10 px-2 py-0.5 text-[10px] font-black tracking-widest text-violet-300">
            REPLAY
          </span>
          <span className="text-xs font-bold tracking-wider text-white/60">
            {secondsStr(frame)}s / {secondsStr(total)}s
          </span>
        </div>
        <button
          onClick={handleClose}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold tracking-wider text-white/70 transition hover:bg-white/10 active:scale-95"
          aria-label="Close replay"
        >
          <X size={14} />
          CLOSE
        </button>
      </header>

      {/* main: HUD + Board rendered from the store (loaded by loadReplayFrame) */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-4">
        <div className="w-full max-w-[min(92vw,520px)]">
          <HUD />
        </div>
        <div className="w-full max-w-[min(92vw,520px)]">
          <Board />
        </div>
      </main>

      {/* countdown overlay (3 / 2 / 1 / GO) while snap.phase === 'countdown' */}
      {isCountdown && stage !== null && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
          <div
            key={stage}
            className="ff-count-pop select-none text-7xl font-black tracking-tight sm:text-9xl"
            style={{
              color: countColor,
              textShadow: `0 0 20px ${countColor}, 0 0 60px ${countColor}`,
            }}
          >
            {display}
          </div>
        </div>
      )}

      {/* replay controls */}
      <footer className="relative z-10 mt-auto px-4 pb-3">
        <div className="mx-auto flex w-full max-w-[min(92vw,560px)] flex-col gap-2">
          {/* timeline / seek bar */}
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={frame}
            onChange={(e) => seek(Number(e.target.value))}
            className="ff-replay-slider w-full"
            aria-label="Replay timeline"
          />

          {/* transport buttons + speed selector */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleRestart}
                aria-label="Restart replay"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:bg-white/10 active:scale-95"
              >
                <RotateCcw size={15} />
              </button>
              <button
                onClick={() => handleStep(-1)}
                aria-label="Step back one frame"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:bg-white/10 active:scale-95"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={handlePlayPause}
                aria-label={playing ? 'Pause replay' : 'Play replay'}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-400/15 text-cyan-300 transition hover:bg-cyan-400/25 active:scale-95"
              >
                {playing ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <button
                onClick={() => handleStep(1)}
                aria-label="Step forward one frame"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:bg-white/10 active:scale-95"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-0.5">
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSpeed(sp)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider transition ${
                    speed === sp
                      ? 'bg-cyan-400/20 text-cyan-200'
                      : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-[10px] tracking-widest text-white/30">
            FRAME {frame} / {Math.max(0, total - 1)}
          </p>
        </div>
      </footer>
    </div>
  )
}

// ---- Slider CSS ---------------------------------------------------------
// Inline <style> keeps the replay slider styling self-contained without
// touching globals.css (the cyberpunk gradient track + glowing cyan thumb
// match the game's neon aesthetic).
const REPLAY_SLIDER_CSS = `
.ff-replay-slider {
  -webkit-appearance: none;
  appearance: none;
  height: 6px;
  border-radius: 9999px;
  background: linear-gradient(to right, rgba(34,211,238,0.7), rgba(167,139,250,0.7));
  outline: none;
  cursor: pointer;
}
.ff-replay-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #22d3ee;
  border: 2px solid #05060a;
  box-shadow: 0 0 12px rgba(34,211,238,0.9);
  cursor: pointer;
  transition: transform 0.15s ease;
}
.ff-replay-slider::-webkit-slider-thumb:hover {
  transform: scale(1.15);
}
.ff-replay-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #22d3ee;
  border: 2px solid #05060a;
  box-shadow: 0 0 12px rgba(34,211,238,0.9);
  cursor: pointer;
}
.ff-replay-slider::-moz-range-track {
  height: 6px;
  border-radius: 9999px;
  background: linear-gradient(to right, rgba(34,211,238,0.7), rgba(167,139,250,0.7));
}
`
