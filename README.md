# Fuse Frenzy

A premium 1v1 cyberpunk bomb-passing duel game for the browser (mobile + desktop).
Pass the bomb. Trap the bot. Survive the blast.

Built with **Next.js 16** (App Router) + **TypeScript** + **Tailwind CSS 4** + **Zustand**.

## Features

- 6 game modes: Duel, Best of 3, Endless, Shrinking, Time Attack, Daily (seeded)
- 4 bot difficulties + 4 unlockable bot personalities
- 2-player local mode (P1 arrows + space, P2 WASD + shift)
- Touch Contact & Classic Swap bomb-transfer modes
- Cinematic 7-layer explosion with character fragmentation
- True replay viewer (frame-by-frame, play/pause/seek/speed)
- Achievements, unlocks, and stats — all stored locally in the browser
- Fully responsive, keyboard + touch + swipe controls

## Tech stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript 5
- **Styling:** Tailwind CSS 4 (CSS-first `@theme` config, no JS tailwind config needed)
- **State:** Zustand
- **Icons:** lucide-react
- **Audio:** Web Audio API (synthesized, no audio files)
- **Persistence:** browser `localStorage` — **no database, no backend, no env vars required**

## Local development

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Build

```bash
npm run build
```

## Deploy to Vercel

This project deploys to Vercel with **zero configuration and zero environment variables**.

### Option A — GitHub import (recommended)

1. Push this folder to a GitHub repository (the repo root must contain
   `package.json`, `next.config.ts`, `tsconfig.json`, etc. — i.e. a flat root,
   not nested in a subfolder).
2. Go to https://vercel.com/new and import the repository.
3. Vercel auto-detects Next.js and fills in everything:
   - **Framework preset:** Next.js
   - **Build command:** `next build` (left as default — Vercel runs it automatically)
   - **Output directory:** `.next` (auto-detected)
   - **Install command:** `npm install` (auto-detected)
4. Click **Deploy**. No environment variables are needed.

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel        # preview deploy
vercel --prod # production deploy
```

### Notes

- There is **no database**. All player data (stats, unlocks, achievements,
  settings) is stored in the visitor's browser via `localStorage`, so each
  player's progress is local to their device.
- There are **no required environment variables**.
- The app is a single client-rendered route (`/`). After deploy, visit the root
  URL to play.

## Project structure

```
├── public/                 # static assets (logo, robots)
├── src/
│   ├── app/
│   │   ├── globals.css     # Tailwind v4 theme + game keyframes
│   │   ├── layout.tsx      # root layout
│   │   └── page.tsx        # entry — switches Home / Game screens
│   ├── components/game/    # all gameplay UI (Board, HUD, Particles, …)
│   └── lib/
│       ├── game/           # types, settings, engine, bot AI, persistence, achievements
│       ├── sound.ts        # Web Audio synth engine
│       └── store.ts        # Zustand game store + loop
├── next.config.ts
├── tsconfig.json
├── postcss.config.mjs
├── eslint.config.mjs
└── package.json
```
