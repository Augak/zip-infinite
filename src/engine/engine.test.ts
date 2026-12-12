import {
  createAchievementProgress, generatePuzzle, getAchievementStatuses, loadAchievementProgress,
  recordCompletedGame, saveAchievementProgress, validateBoard, validatePath,
  type Cell, type StorageLike,
} from "./index";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Engine test failed: ${message}`);
}
function assertSame(a: unknown, b: unknown, message: string): void {
  assert(JSON.stringify(a) === JSON.stringify(b), message);
}

// Same seed/input must reproduce the exact route and clue placement.
const first = generatePuzzle({ width: 5, height: 5, seed: "repeatable", checkpointCount: 4 });
const repeated = generatePuzzle({ width: 5, height: 5, seed: "repeatable", checkpointCount: 4 });
assert(first.ok && repeated.ok, "5x5 board should generate");
assertSame(first.puzzle.solution, repeated.puzzle.solution, "seeded routes should match");
assertSame(first.puzzle.checkpoints, repeated.puzzle.checkpoints, "seeded checkpoints should match");
assert(validateBoard(first.puzzle).valid, "generated board should validate");
assert(validatePath(first.puzzle, first.puzzle.solution).valid, "generated solution should validate");
for (const [width, height] of [[1, 1], [2, 2], [3, 4], [6, 6], [12, 12]] as const) {
  const generated = generatePuzzle({ width, height, seed: `size-${width}x${height}` });
  assert(generated.ok, `${width}x${height} open rectangle should generate`);
  assert(validatePath(generated.puzzle, generated.puzzle.solution).valid, `${width}x${height} solution should validate`);
}

// Walls and explicit endpoints still yield a complete valid route.
const walled = generatePuzzle({
  width: 4, height: 4, walls: [{ x: 1, y: 1 }], start: { x: 1, y: 0 }, end: { x: 3, y: 0 }, seed: 42,
});
assert(walled.ok, "connected walled 4x4 board should generate");
assert(validatePath(walled.puzzle, walled.puzzle.solution).valid, "walled route should cover all open cells");
const badPath: Cell[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
assert(!validatePath(walled.puzzle, badPath).valid, "revisiting path should fail validation");

const split = generatePuzzle({ width: 3, height: 1, walls: [{ x: 1, y: 0 }], seed: 1 });
assert(!split.ok && split.reason === "invalid-board", "disconnected board should reject before DFS");
const capped = generatePuzzle({ width: 4, height: 4, seed: 1, maxNodes: 1 });
assert(!capped.ok && capped.reason === "search-limit", "node budget should bound search");

let progress = createAchievementProgress();
progress = recordCompletedGame(progress, { completed: true, mistakes: 0, hintsUsed: 0, elapsedMs: 30_000, dayKey: "2026-12-10" });
progress = recordCompletedGame(progress, { completed: true, mistakes: 1, hintsUsed: 1, elapsedMs: 70_000, dayKey: "2026-12-11" });
progress = recordCompletedGame(progress, { completed: true, mistakes: 0, hintsUsed: 0, elapsedMs: 45_000, dayKey: "2026-12-12" });
assert(progress.totalCompleted === 3 && progress.currentStreak === 3, "completion count and consecutive-day streak should update");
assert(progress.perfectCompletions === 2 && progress.noHintCompletions === 2, "clean and hintless counters should update independently");
assert(progress.bestTimeMs === 30_000, "best completion time should be retained");
assert(getAchievementStatuses(progress).find(item => item.id === "three-day-streak")?.unlocked, "3-day achievement should unlock");

const memory = new Map<string, string>();
const storage: StorageLike = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => { memory.set(key, value); } };
assert(saveAchievementProgress(progress, storage), "progress should persist to storage");
assertSame(loadAchievementProgress(storage), progress, "persisted progress should reload exactly");
progress = recordCompletedGame(progress, { completed: false, dayKey: "2026-12-13" });
assert(progress.totalCompleted === 3, "incomplete run should not award progress");

console.log("Engine tests passed (generator, validation, bounded search, achievements, persistence).");
