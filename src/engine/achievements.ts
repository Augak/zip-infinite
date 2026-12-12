/** Storage-agnostic achievement tracking; state is JSON-safe and can be persisted locally. */

export interface AchievementProgress {
  readonly schemaVersion: 1;
  readonly totalCompleted: number;
  readonly perfectCompletions: number;
  readonly noHintCompletions: number;
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly lastCompletedDay: string | null;
  readonly bestTimeMs: number | null;
}

export interface CompletedGame {
  readonly completed: boolean;
  readonly mistakes?: number;
  readonly hintsUsed?: number;
  readonly elapsedMs?: number;
  /** Optional local calendar day (YYYY-MM-DD); defaults to completedAt's UTC day. */
  readonly dayKey?: string;
  readonly completedAt?: string | Date;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly target: number;
  readonly metric: "totalCompleted" | "perfectCompletions" | "noHintCompletions" | "currentStreak" | "bestTimeMs";
}

export interface AchievementStatus extends AchievementDefinition {
  readonly unlocked: boolean;
  /** Progress on a 0..1 scale. For best-time, 1 means the time condition is met. */
  readonly progress: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const ACHIEVEMENT_STORAGE_KEY = "zip-infinite.achievement-progress.v1";

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: "first-finish", name: "First Finish", description: "Complete your first puzzle.", target: 1, metric: "totalCompleted" },
  { id: "getting-the-hang", name: "Getting the Hang", description: "Complete 10 puzzles.", target: 10, metric: "totalCompleted" },
  { id: "zip-veteran", name: "Zip Veteran", description: "Complete 50 puzzles.", target: 50, metric: "totalCompleted" },
  { id: "clean-run", name: "Clean Run", description: "Finish 5 puzzles without mistakes.", target: 5, metric: "perfectCompletions" },
  { id: "no-hints-needed", name: "No Hints Needed", description: "Complete 10 puzzles without using a hint.", target: 10, metric: "noHintCompletions" },
  { id: "three-day-streak", name: "Three-Day Streak", description: "Complete a puzzle on 3 consecutive days.", target: 3, metric: "currentStreak" },
  { id: "week-streak", name: "A Whole Week", description: "Complete a puzzle on 7 consecutive days.", target: 7, metric: "currentStreak" },
  { id: "quick-zip", name: "Quick Zip", description: "Complete a puzzle in under one minute.", target: 60_000, metric: "bestTimeMs" },
] as const;

export function createAchievementProgress(): AchievementProgress {
  return {
    schemaVersion: 1,
    totalCompleted: 0,
    perfectCompletions: 0,
    noHintCompletions: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastCompletedDay: null,
    bestTimeMs: null,
  };
}

function parseDay(day: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const timestamp = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== day) return null;
  return Math.floor(timestamp / 86_400_000);
}

function resolveDay(game: CompletedGame): string | null {
  if (game.dayKey !== undefined) return parseDay(game.dayKey) === null ? null : game.dayKey;
  const date = game.completedAt === undefined
    ? new Date()
    : game.completedAt instanceof Date ? game.completedAt : new Date(game.completedAt);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

/** Returns a fresh progress object; incomplete runs and invalid metrics do not award anything. */
export function recordCompletedGame(
  progress: AchievementProgress,
  game: CompletedGame,
): AchievementProgress {
  if (!game.completed) return { ...progress };
  const day = resolveDay(game);
  if (day === null) return { ...progress };
  const dayNumber = parseDay(day)!;
  const previousNumber = progress.lastCompletedDay ? parseDay(progress.lastCompletedDay) : null;
  let currentStreak = progress.currentStreak;
  let lastCompletedDay = progress.lastCompletedDay;
  if (previousNumber === null) {
    currentStreak = 1;
    lastCompletedDay = day;
  } else if (dayNumber > previousNumber) {
    currentStreak = dayNumber === previousNumber + 1 ? currentStreak + 1 : 1;
    lastCompletedDay = day;
  } else if (dayNumber < previousNumber) {
    // Ignore a late-arriving older completion to keep persisted streaks monotonic.
    return { ...progress };
  }
  const clean = Number.isFinite(game.mistakes ?? 0) && (game.mistakes ?? 0) >= 0 && (game.mistakes ?? 0) === 0;
  const noHints = Number.isFinite(game.hintsUsed ?? 0) && (game.hintsUsed ?? 0) >= 0 && (game.hintsUsed ?? 0) === 0;
  const elapsed = game.elapsedMs;
  const validElapsed = elapsed !== undefined && Number.isFinite(elapsed) && elapsed >= 0;
  return {
    schemaVersion: 1,
    totalCompleted: progress.totalCompleted + 1,
    perfectCompletions: progress.perfectCompletions + (clean ? 1 : 0),
    noHintCompletions: progress.noHintCompletions + (noHints ? 1 : 0),
    currentStreak,
    longestStreak: Math.max(progress.longestStreak, currentStreak),
    lastCompletedDay,
    bestTimeMs: validElapsed ? Math.min(progress.bestTimeMs ?? Number.POSITIVE_INFINITY, elapsed) : progress.bestTimeMs,
  };
}

/** Calculates all unlocks directly from persisted counters; no parallel unlock state can drift. */
export function getAchievementStatuses(progress: AchievementProgress): AchievementStatus[] {
  return ACHIEVEMENTS.map(definition => {
    const value = progress[definition.metric];
    const unlocked = definition.metric === "bestTimeMs"
      ? value !== null && value < definition.target
      : typeof value === "number" && value >= definition.target;
    const progressValue = definition.metric === "bestTimeMs"
      ? (value === null ? 0 : value < definition.target ? 1 : Math.min(0.99, definition.target / Math.max(value, definition.target)))
      : Math.min(1, Math.max(0, (typeof value === "number" ? value : 0) / definition.target));
    return { ...definition, unlocked, progress: progressValue };
  });
}

function isValidProgress(value: unknown): value is AchievementProgress {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<AchievementProgress>;
  const count = (number: unknown): number => typeof number === "number" && Number.isSafeInteger(number) && number >= 0 ? number : -1;
  const validDay = p.lastCompletedDay === null || (typeof p.lastCompletedDay === "string" && parseDay(p.lastCompletedDay) !== null);
  return p.schemaVersion === 1 && count(p.totalCompleted) >= 0 && count(p.perfectCompletions) >= 0 && count(p.noHintCompletions) >= 0
    && count(p.currentStreak) >= 0 && count(p.longestStreak) >= 0
    && (p.bestTimeMs === null || (typeof p.bestTimeMs === "number" && Number.isFinite(p.bestTimeMs) && p.bestTimeMs >= 0))
    && validDay;
}

/** Loads and validates state; malformed/unavailable storage safely falls back to a fresh profile. */
export function loadAchievementProgress(storage?: StorageLike, key = ACHIEVEMENT_STORAGE_KEY): AchievementProgress {
  try {
    const target = storage ?? (typeof globalThis !== "undefined" ? (globalThis as { localStorage?: StorageLike }).localStorage : undefined);
    const raw = target?.getItem(key);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidProgress(parsed)) return { ...parsed };
    }
  } catch {
    // Storage can be disabled or quota/security restricted; gameplay must still work.
  }
  return createAchievementProgress();
}

/** Persists counters as JSON; returns false rather than throwing when storage is unavailable. */
export function saveAchievementProgress(
  progress: AchievementProgress,
  storage?: StorageLike,
  key = ACHIEVEMENT_STORAGE_KEY,
): boolean {
  if (!isValidProgress(progress)) return false;
  try {
    const target = storage ?? (typeof globalThis !== "undefined" ? (globalThis as { localStorage?: StorageLike }).localStorage : undefined);
    if (!target) return false;
    target.setItem(key, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
