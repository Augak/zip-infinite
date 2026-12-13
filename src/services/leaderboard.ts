/** Device-only scores by default; remote scores require configured Supabase + Edge Functions. */
export type LeaderboardSource = 'local-device' | 'supabase-global';
export interface ScoreSubmission { boardId: string; score: number; elapsedMs: number; playerName: string; runId?: string; }
export interface LeaderboardEntry { id: string; boardId: string; score: number; elapsedMs: number; playerName: string; submittedAt: string; source: LeaderboardSource; }
export interface LeaderboardOptions {
  /** Supabase JS client created with the app's public URL and anon key. */
  supabaseClient?: unknown; storage?: Storage; storageKey?: string; maxEntries?: number;
  /** Optional game-rule hook for local-only scores; does not protect a remote leaderboard. */
  validateLocalScore?: (submission: ScoreSubmission) => boolean | Promise<boolean>;
}
interface QueryResult { data: unknown; error: unknown; }
interface Query { select(columns: string): Query; eq(column: string, value: string): Query; order(column: string, options?: Record<string, unknown>): Query; limit(count: number): Promise<QueryResult>; }
interface Client { from(table: string): Query; functions: { invoke(name: string, options: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }> }; }
export interface LeaderboardService {
  readonly source: LeaderboardSource; beginRun(boardId: string): Promise<string>; submitScore(submission: ScoreSubmission): Promise<LeaderboardEntry>;
  getLeaderboard(boardId: string, limit?: number): Promise<LeaderboardEntry[]>; getLocalEntries(boardId?: string): LeaderboardEntry[];
}
const KEY = 'zip-infinite:leaderboard:v1';
const MAX_SCORE = 1_000_000;
const MAX_ELAPSED = 3_600_000;
function makeId(): string { return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; }
function cleanName(s: string): string { return s.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 24) || 'Player'; }
function record(value: unknown): Record<string, unknown> { return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}; }
function validBasic(s: ScoreSubmission): void {
  if (!s.boardId || s.boardId.length > 128) throw new Error('Invalid board ID.');
  if (!Number.isSafeInteger(s.score) || s.score < 0 || s.score > MAX_SCORE) throw new Error(`Score must be an integer from 0 to ${MAX_SCORE}.`);
  if (!Number.isSafeInteger(s.elapsedMs) || s.elapsedMs < 0 || s.elapsedMs > MAX_ELAPSED) throw new Error('Elapsed time is outside the allowed range.');
  if (!s.playerName.trim()) throw new Error('Enter a player name.');
}
function parseLocal(json: string | null): LeaderboardEntry[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is LeaderboardEntry => {
      const r = record(x);
      return typeof r.id === 'string' && typeof r.boardId === 'string' && Number.isSafeInteger(r.score) && Number.isSafeInteger(r.elapsedMs) && typeof r.playerName === 'string' && typeof r.submittedAt === 'string';
    }).map((r) => ({ ...r, source: 'local-device' as const }));
  } catch { return []; }
}
function mapRemote(row: unknown): LeaderboardEntry | null {
  const r = record(row);
  if (typeof r.id !== 'string' || typeof r.board_id !== 'string' || typeof r.score !== 'number' || typeof r.elapsed_ms !== 'number') return null;
  return { id: r.id, boardId: r.board_id, score: r.score, elapsedMs: r.elapsed_ms, playerName: typeof r.player_name === 'string' ? r.player_name : 'Player', submittedAt: typeof r.submitted_at === 'string' ? r.submitted_at : '', source: 'supabase-global' };
}
export function createLeaderboardService(options: LeaderboardOptions = {}): LeaderboardService {
  const client = options.supabaseClient as Client | undefined;
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const key = options.storageKey ?? KEY;
  const max = Math.max(1, Math.min(100, Math.floor(options.maxEntries ?? 50)));
  const source: LeaderboardSource = client ? 'supabase-global' : 'local-device';
  const localEntries = () => parseLocal(storage?.getItem(key) ?? null);
  const saveLocal = (items: LeaderboardEntry[]) => { try { storage?.setItem(key, JSON.stringify(items)); } catch { /* Storage may be full or unavailable. */ } };
  return {
    source,
    async beginRun(boardId) {
      if (!boardId || boardId.length > 128) throw new Error('Invalid board ID.');
      if (!client) return `local-${makeId()}`;
      const { data, error } = await client.functions.invoke('start-run', { body: { boardId } });
      if (error) throw new Error('Could not start a server-validated run. Check Supabase and sign-in.');
      const runId = record(data).runId;
      if (typeof runId !== 'string' || !runId) throw new Error('The server did not return a run ID.');
      return runId;
    },
    async submitScore(s) {
      validBasic(s);
      if (client) {
        if (!s.runId || s.runId.startsWith('local-')) throw new Error('Call beginRun() before a remote score submission.');
        const { data, error } = await client.functions.invoke('submit-run', { body: { runId: s.runId, score: s.score, playerName: cleanName(s.playerName) } });
        if (error) throw new Error('The server rejected the score or is unavailable; it was not saved.');
        const r = record(data);
        return { id: typeof r.id === 'string' ? r.id : s.runId, boardId: typeof r.boardId === 'string' ? r.boardId : s.boardId,
          score: typeof r.score === 'number' ? r.score : s.score, elapsedMs: typeof r.elapsedMs === 'number' ? r.elapsedMs : s.elapsedMs,
          playerName: typeof r.playerName === 'string' ? r.playerName : cleanName(s.playerName), submittedAt: typeof r.submittedAt === 'string' ? r.submittedAt : new Date().toISOString(), source: 'supabase-global' };
      }
      if (options.validateLocalScore && !await options.validateLocalScore(s)) throw new Error('The local score validator rejected this result.');
      const entry: LeaderboardEntry = { id: makeId(), boardId: s.boardId, score: s.score, elapsedMs: s.elapsedMs, playerName: cleanName(s.playerName), submittedAt: new Date().toISOString(), source: 'local-device' };
      saveLocal([entry, ...localEntries()].sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs).slice(0, max));
      return entry;
    },
    async getLeaderboard(boardId, limit = 20) {
      const count = Math.max(1, Math.min(100, Math.floor(limit)));
      if (client) {
        const { data, error } = await client.from('zip_leaderboard').select('id,board_id,score,elapsed_ms,player_name,submitted_at').eq('board_id', boardId).order('score', { ascending: false }).order('elapsed_ms', { ascending: true }).limit(count);
        if (error) throw new Error('Could not load the global leaderboard.');
        return (Array.isArray(data) ? data : []).map(mapRemote).filter((e): e is LeaderboardEntry => e !== null && e.boardId === boardId).slice(0, count);
      }
      return localEntries().filter((e) => e.boardId === boardId).sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs).slice(0, count);
    },
    getLocalEntries(boardId) { return localEntries().filter((e) => !boardId || e.boardId === boardId).sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs); },
  };
}
