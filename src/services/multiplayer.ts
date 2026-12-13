/** Optional Supabase Realtime rooms; without a client, racers are simulated locally. */
export type RoomMode = 'realtime' | 'simulated-local';
export type ConnectionState = 'connecting' | 'connected' | 'disconnected';
export interface Racer { id: string; name: string; ready: boolean; progress: number; isHost: boolean; isSimulated: boolean; }
export interface RoomSnapshot { roomCode: string; mode: RoomMode; connection: ConnectionState; inviteShareable: boolean; startedAt: number | null; racers: Racer[]; }
export interface MultiplayerOptions { supabaseClient?: unknown; displayName?: string; simulatedRacers?: number; onError?: (error: Error) => void; }
interface Channel {
  on(type: string, filter: Record<string, unknown>, callback: (payload: unknown) => void): Channel;
  subscribe(callback?: (status: string) => void): Channel;
  track(state: Record<string, unknown>): Promise<unknown>;
  send(message: Record<string, unknown>): Promise<unknown>;
  presenceState(): Record<string, Array<Record<string, unknown>>>;
  unsubscribe(): Promise<unknown>;
}
interface SupabaseRealtimeClient { channel(topic: string, options?: Record<string, unknown>): Channel; removeChannel(channel: Channel): Promise<unknown>; }
type RoomEvent = { type: 'ready'; playerId: string; ready: boolean } | { type: 'start'; playerId: string; startedAt: number } | { type: 'progress'; playerId: string; progress: number };
export interface MultiplayerService {
  readonly mode: RoomMode; getSnapshot(): RoomSnapshot | null; subscribe(listener: (snapshot: RoomSnapshot | null) => void): () => void;
  createRoom(displayName?: string): Promise<RoomSnapshot>; joinRoom(roomCode: string, displayName?: string): Promise<RoomSnapshot>;
  setReady(ready: boolean): Promise<void>; startGame(): Promise<void>; updateProgress(progress: number): Promise<void>; leaveRoom(): Promise<void>;
}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function roomCode(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (n) => ALPHABET[n % ALPHABET.length]).join('');
}
function cleanName(value?: string): string { return (value ?? 'Player').trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 24) || 'Player'; }
function record(value: unknown): Record<string, unknown> { return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}; }
function progress(value: unknown): number { return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0; }

/** Supply a configured Supabase JS client (`createClient(url, anonKey)`) for real rooms. */
export function createMultiplayerService(options: MultiplayerOptions = {}): MultiplayerService {
  const client = options.supabaseClient as SupabaseRealtimeClient | undefined;
  const mode: RoomMode = client ? 'realtime' : 'simulated-local';
  const playerId = randomId();
  const nameDefault = cleanName(options.displayName);
  const simulatedCount = Math.max(1, Math.min(3, Math.floor(options.simulatedRacers ?? 2)));
  const listeners = new Set<(snapshot: RoomSnapshot | null) => void>();
  let snapshot: RoomSnapshot | null = null;
  let channel: Channel | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let name = nameDefault;
  let host = false;
  const notify = () => listeners.forEach((fn) => fn(snapshot ? { ...snapshot, racers: snapshot.racers.map((r) => ({ ...r })) } : null));
  const fail = (message: string) => options.onError?.(new Error(message));
  const updateRacer = (id: string, patch: Partial<Racer>) => {
    if (!snapshot) return;
    const i = snapshot.racers.findIndex((r) => r.id === id);
    if (i < 0) return;
    snapshot.racers[i] = { ...snapshot.racers[i], ...patch };
    snapshot.racers.sort((a, b) => b.progress - a.progress || a.name.localeCompare(b.name));
    notify();
  };
  const send = (event: RoomEvent) => channel?.send({ type: 'broadcast', event: 'room', payload: event });
  const syncPresence = () => {
    if (!channel || !snapshot) return;
    const racers: Racer[] = [];
    Object.values(channel.presenceState()).flat().forEach((raw) => {
      const p = record(raw);
      if (typeof p.playerId !== 'string' || typeof p.name !== 'string') return;
      racers.push({ id: p.playerId, name: cleanName(p.name), ready: p.ready === true, progress: progress(p.progress), isHost: p.isHost === true, isSimulated: false });
    });
    if (!racers.some((r) => r.id === playerId)) racers.push({ id: playerId, name, ready: false, progress: 0, isHost: host, isSimulated: false });
    snapshot.racers = racers; notify();
  };
  const onEvent = (raw: unknown) => {
    const ev = record(record(raw).payload);
    if (!snapshot || typeof ev.playerId !== 'string' || ev.playerId === playerId) return;
    if (ev.type === 'ready') updateRacer(ev.playerId, { ready: ev.ready === true });
    if (ev.type === 'progress') updateRacer(ev.playerId, { progress: progress(ev.progress) });
    if (ev.type === 'start' && typeof ev.startedAt === 'number') {
      snapshot.startedAt = ev.startedAt; snapshot.racers = snapshot.racers.map((r) => ({ ...r, ready: true })); notify();
    }
  };
  const stopTimer = () => { if (timer !== null) clearInterval(timer); timer = null; };
  const startTimer = () => {
    stopTimer();
    timer = setInterval(() => {
      if (!snapshot?.startedAt) return;
      snapshot.racers = snapshot.racers.map((r) => r.isSimulated ? { ...r, progress: Math.min(1, r.progress + 0.012 + (r.id.charCodeAt(0) % 5) * 0.002) } : r);
      snapshot.racers.sort((a, b) => b.progress - a.progress || a.name.localeCompare(b.name)); notify();
    }, 700);
  };
  const leave = async () => {
    stopTimer(); const old = channel; channel = null;
    if (old) { try { await old.unsubscribe(); await client?.removeChannel(old); } catch { fail('Could not cleanly disconnect from the room.'); } }
    snapshot = null; host = false; notify();
  };
  const connect = async (code: string, displayName: string, isHost: boolean) => {
    await leave(); name = cleanName(displayName); host = isHost;
    snapshot = { roomCode: code, mode, connection: client ? 'connecting' : 'connected', inviteShareable: Boolean(client), startedAt: null,
      racers: [{ id: playerId, name, ready: false, progress: 0, isHost, isSimulated: false }] };
    if (!client) {
      for (let i = 0; i < simulatedCount; i++) snapshot.racers.push({ id: `sim-${i + 1}`, name: `Sim racer ${i + 1}`, ready: true, progress: 0, isHost: false, isSimulated: true });
      notify(); return snapshot;
    }
    const roomChannel = client.channel(`zip-room:${code}`, { config: { presence: { key: playerId }, broadcast: { self: false, ack: true } } });
    channel = roomChannel;
    roomChannel.on('presence', { event: 'sync' }, syncPresence).on('presence', { event: 'join' }, syncPresence).on('presence', { event: 'leave' }, syncPresence)
      .on('broadcast', { event: 'room' }, onEvent).subscribe((status) => {
        if (!snapshot || snapshot.roomCode !== code) return;
        snapshot.connection = status === 'SUBSCRIBED' ? 'connected' : status === 'CLOSED' || status === 'CHANNEL_ERROR' ? 'disconnected' : 'connecting'; notify();
        if (status === 'SUBSCRIBED') void roomChannel.track({ playerId, name, ready: false, progress: 0, isHost }).then(syncPresence).catch(() => fail('Could not publish room presence.'));
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') fail(`Realtime room connection: ${status}.`);
      });
    notify(); return snapshot;
  };
  return {
    mode,
    getSnapshot: () => snapshot ? { ...snapshot, racers: snapshot.racers.map((r) => ({ ...r })) } : null,
    subscribe(listener) { listeners.add(listener); listener(this.getSnapshot()); return () => listeners.delete(listener); },
    createRoom(displayName) { return connect(client ? roomCode() : `LOCAL-${roomCode()}`, displayName ?? nameDefault, true); },
    joinRoom(code, displayName) {
      const normalized = code.trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(normalized)) return Promise.reject(new Error('Enter a six-character room code.'));
      if (!client) return Promise.reject(new Error('Room codes need Supabase Realtime. Local mode only has simulated racers.'));
      return connect(normalized, displayName ?? nameDefault, false);
    },
    async setReady(ready) {
      if (!snapshot) throw new Error('Create or join a room first.');
      updateRacer(playerId, { ready });
      if (channel) { await channel.track({ playerId, name, ready, progress: snapshot.racers.find((r) => r.id === playerId)?.progress ?? 0, isHost: host }); await send({ type: 'ready', playerId, ready }); }
    },
    async startGame() {
      if (!snapshot) throw new Error('Create or join a room first.');
      if (!host) throw new Error('Only the room host can start the race.');
      if (client && snapshot.racers.some((r) => !r.ready)) throw new Error('Everyone must be ready before the host starts.');
      const startedAt = Date.now(); snapshot.startedAt = startedAt; snapshot.racers = snapshot.racers.map((r) => ({ ...r, ready: true })); notify();
      if (channel) await send({ type: 'start', playerId, startedAt }); else startTimer();
    },
    async updateProgress(value) {
      if (!snapshot?.startedAt) throw new Error('Start the room before reporting progress.');
      const safe = progress(value); updateRacer(playerId, { progress: safe });
      if (channel) { await channel.track({ playerId, name, ready: true, progress: safe, isHost: host }); await send({ type: 'progress', playerId, progress: safe }); }
    },
    leaveRoom: leave,
  };
}
