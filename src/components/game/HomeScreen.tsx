'use client'

import { useGame } from '@/lib/store'
import { sound } from '@/lib/sound'
import {
  PERSONALITY_OPTIONS,
  ARENA_OPTIONS,
  SPEED_OPTIONS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  MODE_OPTIONS,
  TRANSFER_OPTIONS,
  FUSE_TIME_OPTIONS,
  THEME_PALETTE,
  SKIN_UNLOCK,
  THEME_UNLOCK,
  PERSONALITY_UNLOCK,
  isUnlocked,
} from '@/lib/game/settings'
import type { Settings, GameMode, Skin, Theme, Personality, Difficulty, TransferMode, FuseTime } from '@/lib/game/types'
import type { OptionDef } from '@/lib/game/settings'
import { Play, Volume2, VolumeX, Bomb, MousePointerClick, Gamepad2, Users, Bot, Lock, ChevronRight, SlidersHorizontal, X, DollarSign } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface RowProps<T extends string> {
  label: string
  options: OptionDef<T>[]
  value: T
  onChange: (v: T) => void
  locked?: (v: T) => boolean
  onLockedClick?: () => void
  accentFor?: (v: T) => string
}

function Row<T extends string>({ label, options, value, onChange, locked, onLockedClick }: RowProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canRight, setCanRight] = useState(false)

  // Track whether there's more content to scroll to on the right, so we can
  // show a fade + chevron affordance (otherwise cut-off buttons look like the
  // options simply don't exist).
  const updateScrollState = () => {
    const el = scrollRef.current
    if (!el) return
    // 2px threshold to avoid float jitter
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }
  useEffect(() => {
    updateScrollState()
  }, [options.length])
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => updateScrollState()
    el.addEventListener('scroll', onScroll, { passive: true })
    // re-check on resize
    const ro = new ResizeObserver(updateScrollState)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [])

  // Auto-scroll the selected option into view so the active choice is always
  // visible when settings change (e.g. after cycling difficulty).
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const idx = options.findIndex((o) => o.value === value)
    if (idx < 0) return
    const btn = el.children[idx + 1] as HTMLElement | undefined // +1 skips the leading spacer
    if (btn) {
      // Only scroll if the target isn't already fully visible, to avoid
      // fighting the user's manual scroll.
      const left = btn.offsetLeft
      const right = left + btn.offsetWidth
      if (left < el.scrollLeft + 4 || right > el.scrollLeft + el.clientWidth - 4) {
        el.scrollTo({
          left: Math.max(0, right - el.clientWidth + 8),
          behavior: 'smooth',
        })
      }
    }
  }, [value, options])

  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-1 text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">{label}</span>
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className="ff-hide-scrollbar flex gap-2 overflow-x-auto pb-1"
          style={{ scrollPaddingLeft: 4, scrollPaddingRight: 4 }}
        >
          {/* leading inset so the first button isn't flush to the edge */}
          <span className="w-1 shrink-0" aria-hidden />
          {options.map((o) => {
            const active = o.value === value
            const isLocked = locked?.(o.value) ?? false
            return (
              <button
                key={o.value}
                onClick={() => {
                  sound.init()
                  sound.resume()
                  sound.playClick()
                  if (isLocked) {
                    onLockedClick?.()
                    return
                  }
                  onChange(o.value)
                }}
                className={`group relative flex min-w-[88px] shrink-0 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition active:scale-95 ${
                  active ? 'bg-white/5' : 'border-white/10 bg-white/[0.02]'
                } ${isLocked ? 'opacity-45' : ''}`}
                style={active ? { borderColor: o.accent, boxShadow: `0 0 14px ${o.accent}55, inset 0 0 12px ${o.accent}22` } : undefined}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: active ? o.accent : 'rgba(255,255,255,0.75)' }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: o.accent, boxShadow: active ? `0 0 8px ${o.accent}` : 'none' }} />
                  {o.label}
                </span>
                {o.desc && <span className="text-[10px] font-medium uppercase tracking-wide text-white/35">{o.desc}</span>}
                {isLocked && <Lock size={11} className="absolute right-1.5 top-1.5 text-white/40" />}
              </button>
            )
          })}
          {/* trailing inset so a scrolled-to-end button isn't flush to the edge */}
          <span className="w-1 shrink-0" aria-hidden />
        </div>
        {/* right-edge fade + chevron affordance when more options exist */}
        {canRight && (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-10"
              style={{ background: 'linear-gradient(to left, rgba(5,6,10,0.95), rgba(5,6,10,0))' }}
              aria-hidden
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex w-7 items-center justify-center" aria-hidden>
              <ChevronRight size={16} className="animate-pulse text-white/50" />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function HomeScreen() {
  const settings = useGame((s) => s.settings)
  const setSettings = useGame((s) => s.setSettings)
  const startCountdown = useGame((s) => s.startCountdown)
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)
  const persist = useGame((s) => s.persist)
  const [howTo, setHowTo] = useState(false)
  const [lockMsg, setLockMsg] = useState<string | null>(null)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [earnOpen, setEarnOpen] = useState(false)

  const play = () => {
    sound.init()
    sound.resume()
    sound.playClick()
    startCountdown()
  }

  const themePal = THEME_PALETTE[settings.theme]

  const stats = persist.stats
  const isSkinLocked = (v: Skin) => !!SKIN_UNLOCK[v] && !isUnlocked(SKIN_UNLOCK[v], stats)
  const isThemeLocked = (v: Theme) => !!THEME_UNLOCK[v] && !isUnlocked(THEME_UNLOCK[v], stats)
  const isPersonalityLocked = (v: string) =>
    PERSONALITY_UNLOCK[v as Personality] ? !isUnlocked(PERSONALITY_UNLOCK[v as Personality], stats) : false

  const showLock = (name: string) => {
    setLockMsg(name)
    setTimeout(() => setLockMsg(null), 2200)
  }

  // opponent value is difficulty | personality | null
  const opponentValue = (settings.personality ?? settings.difficulty) as string
  const setOpponent = (v: string) => {
    if (['easy', 'normal', 'hard', 'insane'].includes(v)) {
      setSettings({ difficulty: v as Difficulty, personality: null })
    } else {
      setSettings({ personality: v as Personality })
    }
  }

  const is2P = settings.players === 2

  // current selection labels for the CUSTOMIZE pill chips
  const modeDef = MODE_OPTIONS.find((m) => m.value === settings.mode)
  const opponentDef = PERSONALITY_OPTIONS.find((o) => o.value === opponentValue)

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#05060a] text-white">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(900px 600px at 50% -10%, ${themePal.bg2}, transparent 60%), radial-gradient(700px 500px at 90% 100%, rgba(244,63,94,0.16), transparent 60%), radial-gradient(700px 500px at 10% 90%, ${themePal.edge.replace('0.5', '0.12')}, transparent 60%)`,
        }}
      />
      <div
        className="ff-grid-pan pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: `linear-gradient(${themePal.grid} 1px, transparent 1px), linear-gradient(90deg, ${themePal.grid} 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
        }}
      />
      <div className="ff-scanlines pointer-events-none absolute inset-0 opacity-30" />

      <button
        onClick={toggleMute}
        className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:bg-white/10 active:scale-95"
        aria-label={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-10 pb-6">
        {/* title */}
        <div className="ff-flicker flex flex-col items-center text-center">
          <div className="mb-2 flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold tracking-[0.3em] text-white/50">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            1V1 NEON DUEL
          </div>
          <h1 className="text-5xl font-black leading-none tracking-tighter sm:text-6xl">
            <span className="ff-text-glow" style={{ color: '#f43f5e' }}>FUSE</span>{' '}
            <span className="ff-text-glow" style={{ color: '#22d3ee' }}>FRENZY</span>
          </h1>
        </div>
        <p className="mt-3 text-center text-xs font-semibold tracking-wide text-white/60 sm:text-sm">
          Pass the bomb. <span className="text-red-400">Trap the bot.</span>{' '}
          <span className="text-cyan-300">Survive the blast.</span>
        </p>

        {/* players toggle */}
        <div className="mt-6 flex items-center justify-center gap-2">
          <PlayersBtn active={!is2P} onClick={() => setSettings({ players: 1 })} icon={<Bot size={14} />} label="1P vs BOT" accent="#22d3ee" />
          <PlayersBtn active={is2P} onClick={() => setSettings({ players: 2 })} icon={<Users size={14} />} label="2P LOCAL" accent="#a78bfa" />
        </div>

        {/* primary settings: Mode + Opponent only — secondary rows moved to the CUSTOMIZE drawer */}
        <div className="mt-5 flex flex-col gap-3.5">
          <Row
            label="Mode"
            options={MODE_OPTIONS.map((m) => ({ value: m.value, label: m.label, desc: m.desc, accent: m.accent }))}
            value={settings.mode}
            onChange={(v) => setSettings({ mode: v as GameMode })}
          />
          {!is2P && (
            <Row
              label="Opponent"
              options={PERSONALITY_OPTIONS}
              value={opponentValue as Difficulty | Personality}
              onChange={(v) => setOpponent(v)}
              locked={(v) => isPersonalityLocked(v)}
              onLockedClick={() => showLock('Beat challenges to unlock this rival')}
            />
          )}
        </div>

        {/* PLAY */}
        <button
          onClick={play}
          className="ff-play-pulse mt-5 flex items-center gap-3 self-center rounded-2xl px-12 py-4 text-xl font-black tracking-[0.2em] text-white transition active:scale-95"
          style={{ background: 'linear-gradient(135deg, #f43f5e, #f97316)', color: '#fff' }}
        >
          <Play size={22} className="fill-current" />
          PLAY
        </button>

        {/* HOW TO PLAY + CUSTOMIZE pills */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => {
              sound.playClick()
              setHowTo((h) => !h)
            }}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-[11px] font-bold tracking-wider transition active:scale-95 ${
              howTo ? 'border-white/25 bg-white/10 text-white/90' : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            <MousePointerClick size={14} />
            {howTo ? 'HIDE RULES' : 'HOW TO PLAY'}
          </button>
          <button
            onClick={() => {
              sound.playClick()
              setCustomizeOpen(true)
            }}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[11px] font-bold tracking-wider text-white/70 transition hover:bg-white/10 active:scale-95"
          >
            <SlidersHorizontal size={14} />
            CUSTOMIZE
            {/* chips preview the primary selection so the player knows their current loadout at a glance */}
            <span className="ml-1 flex items-center gap-1">
              {modeDef && <Chip accent={modeDef.accent}>{modeDef.label}</Chip>}
              {!is2P && opponentDef && <Chip accent={opponentDef.accent}>{opponentDef.label}</Chip>}
            </span>
          </button>
        </div>

        {/* lock message */}
        {lockMsg && (
          <div className="ff-fade-in mt-3 flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white/60">
            <Lock size={12} /> {lockMsg}
          </div>
        )}

        {/* EARN MONEY card */}
        <button
          onClick={() => { sound.playClick(); setEarnOpen(true) }}
          className="ff-fade-in mt-4 flex w-full max-w-[min(92vw,440px)] items-center gap-3 rounded-2xl border border-amber-400/30 bg-gradient-to-r from-amber-400/10 to-orange-500/10 px-4 py-3 text-left transition hover:from-amber-400/20 hover:to-orange-500/20 active:scale-[0.98]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
            <DollarSign size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black tracking-wide text-amber-200">EARN MONEY</div>
            <div className="truncate text-[10px] font-medium text-white/45">Share clips. Bring players. Get rewarded.</div>
          </div>
          <ChevronRight size={16} className="shrink-0 text-amber-300/50" />
        </button>

        {/* how to play rules */}
        {howTo && (
          <div className="ff-fade-in mt-4 grid w-full grid-cols-1 gap-2">
            <Rule icon={<Bomb size={16} />} n="1" text="A bomb sits in the center. Grab it, then ram your opponent to pass it. The holder explodes when the fuse hits zero." />
            <Rule icon={<Gamepad2 size={16} />} n="2" text="Move with WASD/arrows/swipe/D-pad. Space = dash juke. Grab power-ups: shield, freeze, speed, magnet, decoy." />
            <Rule icon={<Play size={16} />} n="3" text="Trap your rival so they can't pass back. Win ranks S–D, stack streaks, unlock skins & rivals, save clutch clips." />
          </div>
        )}
      </main>

      {/* CUSTOMIZE drawer — bottom-sheet on mobile, centered modal on desktop */}
      {customizeOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
          <div
            className="ff-fade-in absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setCustomizeOpen(false)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Customize match"
            className="ff-slide-up relative z-10 flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0a0c14] shadow-[0_-12px_40px_rgba(0,0,0,0.6)] sm:max-w-md sm:rounded-2xl sm:shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
          >
            {/* mobile drag handle */}
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" aria-hidden />
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="flex items-center gap-2 text-xs font-bold tracking-[0.25em] text-white/80">
                <SlidersHorizontal size={14} /> CUSTOMIZE
              </h3>
              <button
                onClick={() => setCustomizeOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-white/60 transition hover:bg-white/5 active:scale-95"
                aria-label="Close customize"
              >
                <X size={14} />
              </button>
            </div>
            <div className="ff-hide-scrollbar flex flex-col gap-3.5 overflow-y-auto px-4 py-4 pb-8">
              <Row
                label="Arena Size"
                options={ARENA_OPTIONS}
                value={settings.arenaSize}
                onChange={(v) => setSettings({ arenaSize: v as Settings['arenaSize'] })}
              />
              <Row
                label="Match Speed"
                options={SPEED_OPTIONS}
                value={settings.matchSpeed}
                onChange={(v) => setSettings({ matchSpeed: v as Settings['matchSpeed'] })}
              />
              <Row
                label="Fuse Time"
                options={FUSE_TIME_OPTIONS}
                value={settings.fuseTime}
                onChange={(v) => setSettings({ fuseTime: v as FuseTime })}
              />
              <Row
                label="Bomb Transfer"
                options={TRANSFER_OPTIONS}
                value={settings.transfer}
                onChange={(v) => setSettings({ transfer: v as TransferMode })}
              />
              <Row
                label="Player Skin"
                options={SKIN_OPTIONS}
                value={settings.skin}
                onChange={(v) => setSettings({ skin: v as Skin })}
                locked={(v) => isSkinLocked(v as Skin)}
                onLockedClick={() => showLock('Win matches to unlock this skin')}
              />
              {is2P && (
                <Row
                  label="P2 Skin"
                  options={SKIN_OPTIONS}
                  value={settings.p2Skin}
                  onChange={(v) => setSettings({ p2Skin: v as Skin })}
                  locked={(v) => isSkinLocked(v as Skin)}
                  onLockedClick={() => showLock('Win matches to unlock this skin')}
                />
              )}
              <Row
                label="Arena Theme"
                options={THEME_OPTIONS}
                value={settings.theme}
                onChange={(v) => setSettings({ theme: v as Theme })}
                locked={(v) => isThemeLocked(v as Theme)}
                onLockedClick={() => showLock('Win comebacks to unlock this theme')}
              />
              <button
                onClick={() => { sound.playClick(); setCustomizeOpen(false) }}
                className="mt-1 self-center rounded-full border border-white/15 bg-white/5 px-8 py-2.5 text-xs font-bold tracking-widest text-white/80 transition hover:bg-white/10 active:scale-95"
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EARN MONEY modal */}
      {earnOpen && (
        <div className="ff-fade-in fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Earn money">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setEarnOpen(false)} />
          <div className="ff-slide-up relative z-10 flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-amber-400/20 bg-[#0c0a06] shadow-[0_-12px_40px_rgba(0,0,0,0.6)] sm:rounded-2xl sm:shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
            {/* mobile drag handle */}
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" aria-hidden />
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-xs font-bold tracking-[0.25em] text-amber-200">
                <DollarSign size={14} /> EARN MONEY BY SHARING THIS GAME
              </h3>
              <button
                onClick={() => { sound.playClick(); setEarnOpen(false) }}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-white/60 transition hover:bg-white/5 active:scale-95"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>
            <div className="ff-hide-scrollbar overflow-y-auto px-5 py-5 pb-8">
              {/* Hero text */}
              <p className="text-sm leading-relaxed text-white/70">
                Want to earn money with this game? Record yourself playing, post fun clips online, and bring real players to the game. If your content performs well, you may qualify for rewards from our referral program. All submissions are manually reviewed to make sure the traffic is real.
              </p>

              {/* How it works */}
              <div className="mt-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300/60">How It Works</div>
                <div className="mt-2.5 flex flex-col gap-2.5">
                  <div className="flex items-start gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-xs font-black text-amber-300">1</div>
                    <p className="text-xs leading-relaxed text-white/55">Record clips of your best moments — last-second swaps, insane jukes, bot traps.</p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-xs font-black text-amber-300">2</div>
                    <p className="text-xs leading-relaxed text-white/55">Post on <span className="font-bold text-white/75">TikTok</span>, <span className="font-bold text-white/75">Instagram</span>, or <span className="font-bold text-white/75">YouTube Shorts</span> with a link to the game.</p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-xs font-black text-amber-300">3</div>
                    <p className="text-xs leading-relaxed text-white/55">If your video brings real players, you may qualify for cash rewards.</p>
                  </div>
                </div>
              </div>

              {/* Reward milestones */}
              <div className="mt-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300/60">Reward Milestones</div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-center">
                    <div className="text-lg font-black text-amber-200">100K</div>
                    <div className="text-[10px] font-bold tracking-wide text-white/40">VIEWS</div>
                    <div className="mt-1 text-sm font-black text-green-400">$20</div>
                  </div>
                  <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-center">
                    <div className="text-lg font-black text-amber-200">1M</div>
                    <div className="text-[10px] font-bold tracking-wide text-white/40">VIEWS</div>
                    <div className="mt-1 text-sm font-black text-green-400">$200</div>
                  </div>
                </div>
              </div>

              {/* Review notice */}
              <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.02] p-3">
                <p className="text-[11px] leading-relaxed text-white/40">
                  All rewards are manually reviewed to ensure the traffic is real. Fake views, bots, or fraudulent activity will disqualify your submission.
                </p>
              </div>

              {/* Contact */}
              <div className="mt-5 border-t border-white/8 pt-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">To apply, contact us at</div>
                <a
                  href="mailto:hoodlocas1@gmail.com"
                  className="mt-1.5 inline-block text-sm font-black text-amber-300 transition hover:text-amber-200"
                  style={{ textShadow: '0 0 10px rgba(251,191,36,0.3)' }}
                >
                  hoodlocas1@gmail.com
                </a>
              </div>

              <button
                onClick={() => { sound.playClick(); setEarnOpen(false) }}
                className="mt-5 w-full rounded-full border border-white/15 bg-white/5 py-2.5 text-xs font-bold tracking-widest text-white/70 transition hover:bg-white/10 active:scale-95"
              >
                GOT IT
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="relative z-10 mt-auto px-4 py-3 text-center text-[10px] tracking-widest text-white/25">
        FUSE FRENZY · CLIP-WORTHY DUELS · BUILT FOR SPEED
      </footer>
    </div>
  )
}

function PlayersBtn({ active, onClick, icon, label, accent }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; accent: string }) {
  return (
    <button
      onClick={() => {
        sound.init()
        sound.resume()
        sound.playClick()
        onClick()
      }}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold tracking-wider transition active:scale-95 ${
        active ? 'bg-white/5' : 'border-white/10 bg-white/[0.02] text-white/50'
      }`}
      style={active ? { borderColor: accent, color: accent, boxShadow: `0 0 12px ${accent}44` } : undefined}
    >
      {icon}
      {label}
    </button>
  )
}

function Rule({ icon, n, text }: { icon: React.ReactNode; n: string; text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-300">{icon}</div>
      <p className="text-xs leading-relaxed text-white/55"><span className="font-bold text-white/80">{n}.</span> {text}</p>
    </div>
  )
}

function Chip({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <span
      className="rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide"
      style={
        accent
          ? { background: `${accent}22`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}55` }
          : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }
      }
    >
      {children}
    </span>
  )
}
