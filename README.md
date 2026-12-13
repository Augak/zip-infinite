# Zip Infinite

An independent Zip-inspired puzzle game, built with React, TypeScript and Vite. Not affiliated with LinkedIn.

## Current preview

- Seeded 5×5, 6×6 and 7×7 puzzles, UTC daily puzzle, checkpoint order, edge barriers, hint, undo, reset, and challenge links.
- Local-device leaderboard and some achievement indicators. Scores are not globally verified.
- Simulated practice racers, clearly marked as simulations. **Real multiplayer is not wired to the interface.**
- Share a result or generate an image card.
- Capacitor mobile wrapper. GitHub Actions builds an Android debug-APK preview on pushes to `main`; it is not Play Store-ready. See [NATIVE.md](./NATIVE.md) for verified build scope and iOS requirements.

## Important limitations

This is a preview, not the complete specification. Supabase service and SQL files are prototypes, not connected to the UI; their remote leaderboard does not verify puzzle paths and is not secure against cheating. The app does not provide real multiplayer races, race podiums, production-ready global leaderboards, all achievements, or server-side anti-cheat. Do not deploy those backend prototypes as trusted infrastructure. Daily and local scores are stored in browser localStorage and can be edited or lost.

## Run

```sh
corepack enable
corepack pnpm install
corepack pnpm dev
```

To build: `corepack pnpm build`. Import this repository into Vercel using the Vite defaults. Android preview builds use GitHub Actions; see NATIVE.md. iOS builds require Xcode on a Mac. This is a Capacitor webview wrapper, not native UI.
