<p align="center"><img src="./docs/zip-infinite-banner.svg" alt="Zip Infinite: a checkpoint path puzzle" width="100%" /></p>

<div align="center">

### Trace one line. Visit every tile. Reach each checkpoint.

[**Play the live preview →**](https://zip-infinite.vercel.app) · [Native build notes](./NATIVE.md) · [Multiplayer and leaderboard notes](./MULTIPLAYER.md)

</div>

Zip Infinite is a mobile-friendly, seedable path puzzle and race-game prototype built with React, TypeScript, Vite, and Capacitor. It is an independent Zip-inspired project and is **not affiliated with LinkedIn**.

Choose a **5×5**, **6×6**, or **7×7** board. Trace one continuous path across every tile and pass the numbered checkpoints in order. Play a UTC daily puzzle or open a seeded challenge.

## Daily puzzle

<p align="center"><img src="./docs/screenshots/zip-infinite-daily.png" alt="Zip Infinite daily puzzle screen showing the board, checkpoints, and play controls" width="340" /></p>

Captured from the [live preview](https://zip-infinite.vercel.app).

## What works today

| Feature | Current behavior |
|:--|:--|
| 🧩 **Seeded puzzles** | Reproducible seeds; 5×5, 6×6, and 7×7 boards; a UTC daily puzzle; numbered checkpoints and edge barriers. |
| ⏱️ **Play tools** | Timer, progress, hints, undo, reset, and shareable challenge links. |
| 🏅 **Personal records** | Results and some achievement indicators are saved on this device; they are not globally verified. |
| 🏁 **Practice race** | Opponent paces are simulations, not live players. |
| 📱 **Mobile wrapper** | Capacitor packages the web-rendered app in Android and iOS shells. |

## Important boundaries

Daily and local scores live in browser `localStorage`; they can be edited or lost. The current UI does not provide real multiplayer races, a production global leaderboard, race podiums, all planned achievements, or server-side anti-cheat.

Supabase SQL and service code are prototypes, **not connected to the game UI**. The prototype remote leaderboard does not verify puzzle paths and is not safe against cheating. Do not deploy it as trusted scoring infrastructure. See [MULTIPLAYER.md](./MULTIPLAYER.md) for integration notes and security caveats.

## Try it

Open [zip-infinite.vercel.app](https://zip-infinite.vercel.app) in a modern browser. Select a board size, try the daily puzzle or a new puzzle, and follow the numbered checkpoints.

## Run locally

Requirements: Node.js with Corepack available. From the repository root:

```sh
corepack enable
corepack pnpm install
corepack pnpm dev
```

Create and serve a production build with:

```sh
corepack pnpm build
corepack pnpm preview
```

The app uses Vite defaults and can be imported into Vercel as a Vite project.

## Android and iOS

GitHub Actions builds an **Android debug APK preview** on pushes to `main` and on manual workflow runs. Successful push builds publish a versioned GitHub prerelease with the APK; successful runs also upload an artifact retained for 14 days. A debug APK is not Play Store-ready or signed for production distribution.

For prerequisites, local build commands, CI details, iOS status, and release requirements, see [NATIVE.md](./NATIVE.md). An iOS Xcode build has not been verified; iOS compilation and signing require macOS and Xcode.

## Project map

```text
src/
├── App.tsx # Puzzle screen, controls, results, and navigation
├── Board.tsx # Board rendering
├── engine/ # Puzzle generation, validation, and engine tests
├── services/ # Prototype multiplayer and leaderboard services
└── styles.css # App styles
MULTIPLAYER.md # Optional service wiring and security notes
NATIVE.md # Capacitor and mobile build scope
.github/workflows/ # Android debug APK workflow
```

## Built with

React 18, TypeScript, Vite, pnpm, and Capacitor 7.
