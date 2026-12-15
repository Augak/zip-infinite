<div align="center">

# ✳ Zip Infinite

### Find the line. Fill every tile. Follow the checkpoints.

[**Play the live preview →**](https://zip-infinite.vercel.app) · [Native build notes](./NATIVE.md) · [Multiplayer and leaderboard notes](./MULTIPLAYER.md)

</div>

Zip Infinite is a mobile-friendly, seedable path puzzle and race-game prototype built with React, TypeScript, Vite, and Capacitor. It is an independent Zip-inspired project and is **not affiliated with LinkedIn**.

Trace one continuous path across the board: visit every tile and pass through the numbered checkpoints in order. Choose a **5×5**, **6×6**, or **7×7** board, work through the UTC daily puzzle, or open a seeded challenge.

## Daily puzzle preview

![Zip Infinite daily puzzle screen showing the board, checkpoints, and play controls](./docs/screenshots/zip-infinite-daily.png)

Captured from the [live preview](https://zip-infinite.vercel.app).

## What works today

| Feature | Current behavior |
|:--|:--|
| 🧩 **Seeded puzzles** | Reproducible puzzle seeds; board sizes 5×5, 6×6, and 7×7; a UTC daily puzzle; numbered checkpoints and edge barriers. |
| ⏱️ **Play tools** | Timer, progress, hints, undo, reset, and shareable challenge links. |
| 🏅 **Personal records** | Results and some achievement indicators are stored on the current device. They are not globally verified. |
| 🏁 **Practice race** | Opponent paces are simulations, clearly marked as such—not live players. |
| 📱 **Mobile wrapper** | Capacitor packages the web app in Android/iOS shells. The interface and game remain web-rendered. |

## Important boundaries

This is a preview, not the complete product specification. Daily and local scores live in browser `localStorage`; they can be edited or lost. The current UI does not provide real multiplayer races, a production global leaderboard, race podiums, all planned achievements, or server-side anti-cheat.

Supabase SQL and service code in the repository are prototypes, **not connected to the game UI**. The prototype remote leaderboard does not verify puzzle paths and is not safe against cheating. Do not deploy it as trusted scoring infrastructure. See [MULTIPLAYER.md](./MULTIPLAYER.md) for integration notes and security caveats.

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

For prerequisites, local build commands, CI details, iOS status, and release requirements, see [NATIVE.md](./NATIVE.md). An iOS Xcode build has not been verified, and iOS compilation/signing require macOS and Xcode.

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