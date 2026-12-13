/** Deterministic, bounded generator and validators for Zip-style Hamiltonian path puzzles. */

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export interface Checkpoint {
  /** One-based visit order, after the start. */
  readonly order: number;
  readonly cell: Cell;
}

export interface ZipPuzzle {
  readonly width: number;
  readonly height: number;
  readonly walls: readonly Cell[];
  readonly start: Cell;
  readonly end: Cell;
  /** Ordered mandatory cells between start and end. */
  readonly checkpoints: readonly Checkpoint[];
  /** Seed used to produce this puzzle. */
  readonly seed: number | string;
}

export interface GeneratedPuzzle extends ZipPuzzle {
  /** One valid complete path, including start and end. Keep private in UI if needed. */
  readonly solution: readonly Cell[];
}

export interface GenerateOptions {
  readonly width: number;
  readonly height: number;
  readonly walls?: readonly Cell[];
  readonly start?: Cell;
  readonly end?: Cell;
  readonly seed?: number | string;
  readonly checkpointCount?: number;
  /** Hard deterministic bound on DFS expansions; default 150,000. */
  readonly maxNodes?: number;
}

export type GenerateResult =
  | { readonly ok: true; readonly puzzle: GeneratedPuzzle; readonly nodesVisited: number }
  | { readonly ok: false; readonly reason: "invalid-board" | "no-solution" | "search-limit"; readonly message: string; readonly nodesVisited: number };

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export const MAX_BOARD_CELLS = 144;
const DEFAULT_MAX_NODES = 150_000;
const NEIGHBORS: readonly Cell[] = [
  { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 },
];

const keyOf = (cell: Cell): string => `${cell.x},${cell.y}`;
const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;
const copyCell = (cell: Cell): Cell => ({ x: cell.x, y: cell.y });

function makeRng(seed: number | string): () => number {
  let state = typeof seed === "number" && Number.isFinite(seed)
    ? (Math.trunc(seed) >>> 0)
    : 2166136261;
  if (typeof seed === "string") {
    for (let i = 0; i < seed.length; i += 1) {
      state ^= seed.charCodeAt(i);
      state = Math.imul(state, 16777619) >>> 0;
    }
  }
  // xorshift32's all-zero state is absorbing.
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function inBounds(cell: Cell, width: number, height: number): boolean {
  return Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.y >= 0 && cell.x < width && cell.y < height;
}

function adjacent(a: Cell, b: Cell): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

function getNeighbors(cell: Cell, width: number, height: number, open: ReadonlySet<string>): Cell[] {
  const result: Cell[] = [];
  for (const delta of NEIGHBORS) {
    const next = { x: cell.x + delta.x, y: cell.y + delta.y };
    if (next.x >= 0 && next.y >= 0 && next.x < width && next.y < height && open.has(keyOf(next))) result.push(next);
  }
  return result;
}

/** Validates dimensions, unique in-bounds walls/clues, and open-cell connectivity. */
export function validateBoard(puzzle: Pick<ZipPuzzle, "width" | "height" | "walls" | "start" | "end" | "checkpoints">): ValidationResult {
  const errors: string[] = [];
  const { width, height } = puzzle;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > MAX_BOARD_CELLS) {
    return { valid: false, errors: [`Board dimensions must be positive integers with at most ${MAX_BOARD_CELLS} cells.`] };
  }
  const wallKeys = new Set<string>();
  for (const wall of puzzle.walls) {
    if (!inBounds(wall, width, height)) errors.push(`Wall (${wall.x},${wall.y}) is outside the board.`);
    else if (wallKeys.has(keyOf(wall))) errors.push(`Wall (${wall.x},${wall.y}) is duplicated.`);
    wallKeys.add(keyOf(wall));
  }
  const open = new Set<string>();
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const key = `${x},${y}`;
    if (!wallKeys.has(key)) open.add(key);
  }
  if (open.size === 0) errors.push("Board has no open cells.");
  for (const [name, cell] of [["Start", puzzle.start], ["End", puzzle.end]] as const) {
    if (!inBounds(cell, width, height)) errors.push(`${name} is outside the board.`);
    else if (!open.has(keyOf(cell))) errors.push(`${name} is on a wall.`);
  }
  if (inBounds(puzzle.start, width, height) && inBounds(puzzle.end, width, height) && sameCell(puzzle.start, puzzle.end) && open.size > 1) {
    errors.push("Start and end must differ when the board has multiple open cells.");
  }
  const checkpointCells = new Set<string>();
  const orders = new Set<number>();
  for (const checkpoint of puzzle.checkpoints) {
    if (!Number.isInteger(checkpoint.order) || checkpoint.order < 1) errors.push("Checkpoint orders must be positive integers.");
    if (orders.has(checkpoint.order)) errors.push(`Checkpoint order ${checkpoint.order} is duplicated.`);
    orders.add(checkpoint.order);
    const key = keyOf(checkpoint.cell);
    if (!inBounds(checkpoint.cell, width, height)) errors.push(`Checkpoint ${checkpoint.order} is outside the board.`);
    else if (!open.has(key)) errors.push(`Checkpoint ${checkpoint.order} is on a wall.`);
    if (checkpointCells.has(key)) errors.push(`Checkpoint cell (${checkpoint.cell.x},${checkpoint.cell.y}) is duplicated.`);
    checkpointCells.add(key);
    if (sameCell(checkpoint.cell, puzzle.start) || sameCell(checkpoint.cell, puzzle.end)) errors.push("Checkpoints cannot be the start or end.");
  }
  const ordered = [...orders].sort((a, b) => a - b);
  if (ordered.some((order, index) => order !== index + 1)) errors.push("Checkpoint orders must be consecutive starting at 1.");
  if (inBounds(puzzle.start, width, height) && open.has(keyOf(puzzle.start)) && open.size > 0) {
    const reached = new Set<string>([keyOf(puzzle.start)]);
    const queue = [puzzle.start];
    for (let index = 0; index < queue.length; index += 1) {
      for (const next of getNeighbors(queue[index], width, height, open)) {
        const key = keyOf(next);
        if (!reached.has(key)) { reached.add(key); queue.push(next); }
      }
    }
    if (reached.size !== open.size) errors.push("Open cells are disconnected by walls.");
  }
  return { valid: errors.length === 0, errors };
}

/** Checks that a proposed path visits every non-wall cell exactly once and honors clues. */
export function validatePath(puzzle: ZipPuzzle, path: readonly Cell[]): ValidationResult {
  const board = validateBoard(puzzle);
  const errors = [...board.errors];
  if (!board.valid) return { valid: false, errors };
  const wallKeys = new Set(puzzle.walls.map(keyOf));
  const openCount = puzzle.width * puzzle.height - wallKeys.size;
  if (path.length !== openCount) errors.push(`Path must contain exactly ${openCount} open cells.`);
  if (path.length === 0 || !sameCell(path[0], puzzle.start)) errors.push("Path must begin at the start cell.");
  if (path.length === 0 || !sameCell(path[path.length - 1], puzzle.end)) errors.push("Path must finish at the end cell.");
  const seen = new Set<string>();
  for (let index = 0; index < path.length; index += 1) {
    const cell = path[index];
    if (!inBounds(cell, puzzle.width, puzzle.height)) { errors.push(`Path cell ${index} is outside the board.`); continue; }
    const key = keyOf(cell);
    if (wallKeys.has(key)) errors.push(`Path crosses wall (${cell.x},${cell.y}).`);
    if (seen.has(key)) errors.push(`Path revisits (${cell.x},${cell.y}).`);
    seen.add(key);
    if (index > 0 && inBounds(path[index - 1], puzzle.width, puzzle.height) && !adjacent(path[index - 1], cell)) errors.push(`Path step ${index} is not orthogonally adjacent.`);
  }
  for (const checkpoint of puzzle.checkpoints) {
    const index = path.findIndex(cell => sameCell(cell, checkpoint.cell));
    if (index < 0) errors.push(`Path misses checkpoint ${checkpoint.order}.`);
    else if (puzzle.checkpoints.some(other => other.order < checkpoint.order && path.findIndex(cell => sameCell(cell, other.cell)) > index)) {
      errors.push(`Checkpoint ${checkpoint.order} is visited out of order.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Generates a complete path with seeded Warnsdorff-ordered DFS. The expansion cap
 * guarantees bounded work; an unsuccessful result never returns a partial puzzle.
 */
export function generatePuzzle(options: GenerateOptions): GenerateResult {
  const seed = options.seed ?? 1;
  const { width, height } = options;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > MAX_BOARD_CELLS) {
    return { ok: false, reason: "invalid-board", message: `Dimensions must be positive integers with at most ${MAX_BOARD_CELLS} cells.`, nodesVisited: 0 };
  }
  const walls = options.walls ?? [];
  const wallKeys = new Set<string>();
  for (const wall of walls) {
    if (!inBounds(wall, width, height) || wallKeys.has(keyOf(wall))) {
      return { ok: false, reason: "invalid-board", message: "Walls must be unique, in-bounds cells.", nodesVisited: 0 };
    }
    wallKeys.add(keyOf(wall));
  }
  const open: Cell[] = [];
  const openKeys = new Set<string>();
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const cell = { x, y };
    if (!wallKeys.has(keyOf(cell))) { open.push(cell); openKeys.add(keyOf(cell)); }
  }
  if (!open.length) return { ok: false, reason: "invalid-board", message: "Board must contain at least one open cell.", nodesVisited: 0 };
  const rng = makeRng(seed);
  const start = options.start ? copyCell(options.start) : undefined;
  const end = options.end ? copyCell(options.end) : undefined;
  if ((start && (!inBounds(start, width, height) || !openKeys.has(keyOf(start)))) || (end && (!inBounds(end, width, height) || !openKeys.has(keyOf(end))))) {
    return { ok: false, reason: "invalid-board", message: "Start and end must be open, in-bounds cells.", nodesVisited: 0 };
  }
  if (open.length > 1 && start && end && sameCell(start, end)) {
    return { ok: false, reason: "invalid-board", message: "Start and end must differ on a multi-cell board.", nodesVisited: 0 };
  }
  const checkpointCount = options.checkpointCount ?? Math.min(3, Math.max(0, Math.floor(open.length / 5)));
  if (!Number.isInteger(checkpointCount) || checkpointCount < 0 || checkpointCount > Math.max(0, open.length - 2)) {
    return { ok: false, reason: "invalid-board", message: "checkpointCount must be a non-negative integer smaller than the open-cell count minus the endpoints.", nodesVisited: 0 };
  }
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  if (!Number.isInteger(maxNodes) || maxNodes < 1 || maxNodes > 2_000_000) {
    return { ok: false, reason: "invalid-board", message: "maxNodes must be an integer between 1 and 2,000,000.", nodesVisited: 0 };
  }
  // Cheap connectivity rejection before search.
  const reachable = new Set<string>([keyOf(open[0])]);
  const queue = [open[0]];
  for (let i = 0; i < queue.length; i += 1) for (const next of getNeighbors(queue[i], width, height, openKeys)) {
    const key = keyOf(next);
    if (!reachable.has(key)) { reachable.add(key); queue.push(next); }
  }
  if (reachable.size !== open.length) return { ok: false, reason: "invalid-board", message: "Open cells are disconnected by walls.", nodesVisited: 0 };

  const starts = start ? [start] : [...open];
  if (!start) {
    // Seeded Fisher-Yates shuffle avoids the non-transitive comparator pitfall of random sort.
    for (let index = starts.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(rng() * (index + 1));
      [starts[index], starts[swapIndex]] = [starts[swapIndex], starts[index]];
    }
  }
  const visited = new Set<string>();
  const path: Cell[] = [];
  let nodesVisited = 0;
  let hitLimit = false;
  const search = (current: Cell): boolean => {
    if (nodesVisited >= maxNodes) { hitLimit = true; return false; }
    nodesVisited += 1;
    path.push(current);
    const currentKey = keyOf(current);
    visited.add(currentKey);
    const remainingCount = open.length - path.length;
    if (remainingCount === 0) {
      const solved = !end || sameCell(current, end);
      if (solved) return true;
    } else {
      const candidates = getNeighbors(current, width, height, openKeys)
        .filter(cell => !visited.has(keyOf(cell)) && (!end || !sameCell(cell, end) || remainingCount === 1))
        .map(cell => ({ cell, degree: getNeighbors(cell, width, height, openKeys).filter(next => !visited.has(keyOf(next))).length, tie: rng() }))
        .sort((a, b) => a.degree - b.degree || a.tie - b.tie);
      for (const candidate of candidates) {
        // A non-final dead-end cannot be incorporated in a Hamiltonian path.
        if (candidate.degree === 0 && remainingCount > 1) continue;
        if (search(candidate.cell)) return true;
        if (hitLimit) break;
      }
    }
    visited.delete(currentKey);
    path.pop();
    return false;
  };

  let solved = false;
  for (const candidateStart of starts) {
    if (end && sameCell(candidateStart, end) && open.length > 1) continue;
    if (search(candidateStart)) { solved = true; break; }
    if (hitLimit) break;
  }
  if (!solved) return {
    ok: false,
    reason: hitLimit ? "search-limit" : "no-solution",
    message: hitLimit ? `Search stopped at the ${maxNodes.toLocaleString()}-node safety limit.` : "No Hamiltonian path satisfies these board constraints.",
    nodesVisited,
  };

  const solution = path.map(copyCell);
  const selectedStart = solution[0];
  const selectedEnd = solution[solution.length - 1];
  const availableIndexes: number[] = [];
  for (let index = 1; index < solution.length - 1; index += 1) availableIndexes.push(index);
  const chosenIndexes = new Set<number>();
  for (let i = 1; i <= checkpointCount; i += 1) {
    // Evenly distribute clue cells, then resolve collisions in path order.
    let index = Math.round((i * (solution.length - 1)) / (checkpointCount + 1));
    while (chosenIndexes.has(index) && index < solution.length - 1) index += 1;
    chosenIndexes.add(index);
  }
  const checkpoints = [...chosenIndexes].sort((a, b) => a - b).map((index, order) => ({ order: order + 1, cell: copyCell(solution[index]) }));
  const puzzle: GeneratedPuzzle = {
    width, height, walls: walls.map(copyCell), start: copyCell(selectedStart), end: copyCell(selectedEnd),
    checkpoints, seed, solution,
  };
  // Defensive postcondition: never hand out a generator bug as a playable puzzle.
  const validation = validatePath(puzzle, solution);
  if (!validation.valid) return { ok: false, reason: "no-solution", message: `Generated path failed validation: ${validation.errors.join(" ")}`, nodesVisited };
  return { ok: true, puzzle, nodesVisited };
}
