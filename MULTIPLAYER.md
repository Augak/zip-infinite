# Zip multiplayer and leaderboard services

These services are standalone and do not change the game UI. Import them from `src/services` and pass the same configured Supabase JS client to both services when realtime/global mode is enabled. Without a client, multiplayer is explicitly `simulated-local` and scores are `local-device` only; local room codes are not shareable and simulated racers are not real people.

## Optional Supabase setup

1. Add `@supabase/supabase-js` to the app when wiring up the feature; create one client from `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_ANON_KEY`. Never expose the service-role key in Vite/browser code.
2. Apply `supabase/migrations/20261212120000_zip_leaderboard.sql`.
3. Enable anonymous sign-in in Supabase Auth and deploy `start-run` and `submit-run` Edge Functions. Set the functions' `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` secrets using Supabase's secret manager. The service-role key belongs only in Edge Function secrets.
4. Enable Realtime for the project. Rooms use public `zip-room:<CODE>` channels with Presence and Broadcast; anyone who knows a room code can join. Use private channels plus Realtime authorization policies before using this for private or sensitive rooms.

A user must call `supabase.auth.signInAnonymously()` (or already have a valid Supabase session) before `beginRun()`. Reuse the resulting client for the service. Do not fallback a failed global submission into a local/global success silently: the service throws so the UI can explain it.

## Multiplayer API

```ts
const multiplayer = createMultiplayerService({
  supabaseClient, // omit for local simulated practice
  displayName: 'Kastine',
  simulatedRacers: 2,
  onError: (error) => console.warn(error.message),
});
const unsubscribe = multiplayer.subscribe((room) => setRoom(room));
const room = await multiplayer.createRoom('Player'); // host; read room.roomCode for invite
await multiplayer.joinRoom(code, 'Player');          // join an existing realtime code
await multiplayer.setReady(true);                    // host waits until everyone is ready
await multiplayer.startGame();                       // host only
await multiplayer.updateProgress(0.45);              // normalized 0..1 progress; cosmetic/broadcast only
await multiplayer.leaveRoom();
unsubscribe();
```

`RoomSnapshot.mode` is either `realtime` or `simulated-local`; `inviteShareable` is false for local mode. `Racer.isSimulated` marks every synthetic opponent. Presence/broadcast is for friendly synchronous play only: client progress and readiness are not authoritative, room codes are not access control, and the game UI should never use these messages as proof for leaderboard scores.

## Leaderboard API

```ts
const leaderboard = createLeaderboardService({
  supabaseClient, // omit for local-device-only mode
  validateLocalScore: (result) => gameSpecificLocalCheck(result),
});
const runId = await leaderboard.beginRun(boardId); // remote: Edge Function starts server-timed attempt
const result = await leaderboard.submitScore({ boardId, runId, score, elapsedMs, playerName });
const rows = await leaderboard.getLeaderboard(boardId, 20);
```

In remote mode, `submitScore` requires the `runId` returned by `beginRun`; server elapsed time, not caller-provided `elapsedMs`, is stored. Entries identify their source (`supabase-global` vs `local-device`). Local storage is only on that browser/device, and an optional `validateLocalScore` callback is available for game-specific checks without coupling this service to the separately developed puzzle generator.

## Validation boundary

The Edge Functions verify Supabase identity, attempt ownership, one-time completion, server-measured duration (1 second–1 hour), and bounded score/name fields. They do **not** prove that a player solved a puzzle or that a submitted score reflects a valid solution. Until a server-side deterministic puzzle validator is implemented and receives the exact board/solution rules, treat remote scores as abuse-resistant only at the input/time level, not cheat-proof. Never advertise the leaderboard as anti-cheat secured.
