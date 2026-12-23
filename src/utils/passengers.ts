import { Arrow, GridSize, Level } from '../types';
import { analyzeArrowExit, buildBoardIndex } from './geometry';
import { solveLevelCached } from './solver';
import { getColorId } from '../constants/colors';

/**
 * Passenger mechanic
 * ------------------
 * - The passenger canvas is a grid of colored passengers above the rail. Each column is a queue:
 *   the bottom passenger is at the front, and the column falls down when it boards.
 * - Clearing a train from the board sends a token train (head + 2 cars) of the same color onto the rail.
 *   The rail holds at most `railSlots` trains (default 5).
 * - Trains loop around the rail. Passing under a column, a train takes the bottom passengers of
 *   its color (one after another, while it still has room).
 * - A train leaves through the exit branch once its counter (capacity) reaches 0, freeing its slot.
 * - Stuck: every slot is taken and no train on the rail can take any bottom passenger.
 */

export const DEFAULT_RAIL_SLOTS = 5;
export const EMPTY_SEAT = -1;

/** Number of grid cells (cars) a train occupies. */
export function countTrainCells(arrow: Arrow): number {
  let cells = 1;
  for (let i = 0; i < arrow.points.length - 1; i++) {
    const a = arrow.points[i];
    const b = arrow.points[i + 1];
    cells += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  }
  return cells;
}

/** Passengers a train must pick up before it leaves the rail. */
export function getTrainCapacity(arrow: Arrow): number {
  if (typeof arrow.capacity === 'number' && arrow.capacity > 0) return Math.round(arrow.capacity);
  return countTrainCells(arrow);
}

export function getRailSlots(level: Level): number {
  return level.railSlots && level.railSlots > 0 ? level.railSlots : DEFAULT_RAIL_SLOTS;
}

/** Passengers needed per color id, summed over all trains. */
export function getDemandByColor(arrows: Arrow[]): Record<number, number> {
  const demand: Record<number, number> = {};
  for (const a of arrows) {
    const c = getColorId(a.color);
    demand[c] = (demand[c] || 0) + getTrainCapacity(a);
  }
  return demand;
}

export function countPassengersByColor(grid: number[][]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const row of grid) {
    for (const c of row) {
      if (c >= 0) counts[c] = (counts[c] || 0) + 1;
    }
  }
  return counts;
}

/** Converts the visual grid (row 0 = top) to queues per column, front (bottom) first. Empty seats are dropped. */
export function gridToColumns(grid: number[][]): number[][] {
  const width = grid.reduce((m, r) => Math.max(m, r.length), 0);
  const columns: number[][] = [];
  for (let col = 0; col < width; col++) {
    const queue: number[] = [];
    for (let row = grid.length - 1; row >= 0; row--) {
      const c = grid[row]?.[col];
      if (typeof c === 'number' && c >= 0) queue.push(c);
    }
    columns.push(queue);
  }
  return columns;
}

/** Converts queues back to a visual grid of the given height (at least the tallest column). */
export function columnsToGrid(columns: number[][], minRows = 0): number[][] {
  const rows = Math.max(minRows, columns.reduce((m, q) => Math.max(m, q.length), 0));
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const fromBottom = rows - 1 - r;
    grid.push(columns.map((q) => (fromBottom < q.length ? q[fromBottom] : EMPTY_SEAT)));
  }
  return grid;
}

export interface ColorBalance {
  colorId: number;
  needed: number;
  present: number;
}

export interface PassengerBalance {
  ok: boolean;
  colors: ColorBalance[];
}

export function checkPassengerBalance(arrows: Arrow[], grid: number[][]): PassengerBalance {
  const demand = getDemandByColor(arrows);
  const present = countPassengersByColor(grid);
  const ids = Array.from(new Set([...Object.keys(demand), ...Object.keys(present)].map(Number))).sort(
    (a, b) => a - b
  );
  const colors = ids.map((colorId) => ({
    colorId,
    needed: demand[colorId] || 0,
    present: present[colorId] || 0,
  }));
  return { ok: colors.every((c) => c.needed === c.present), colors };
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

export type PassengerPattern = 'rows' | 'columns' | 'mixed';

export interface GenerateOptions {
  columns?: number;
  pattern?: PassengerPattern;
  seed?: number;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function suggestColumnCount(totalPassengers: number): number {
  return Math.max(4, Math.min(12, Math.round(Math.sqrt(totalPassengers * 1.5))));
}

/** A random clearing order of the board (any free train may go next). */
function randomBoardOrder(arrows: Arrow[], gridSize: GridSize, rand: () => number): Arrow[] | null {
  let remaining = [...arrows];
  const order: Arrow[] = [];
  while (remaining.length > 0) {
    const board = buildBoardIndex(remaining);
    const free = remaining.filter((a) => !analyzeArrowExit(a, remaining, gridSize, board).isBlocked);
    if (free.length === 0) return null;
    const pick = free[Math.floor(rand() * free.length)];
    const group = pick.linkedGroupId ? remaining.filter((a) => a.linkedGroupId === pick.linkedGroupId) : [pick];
    order.push(...group);
    const ids = new Set(group.map((a) => a.id));
    remaining = remaining.filter((a) => !ids.has(a.id));
  }
  return order;
}

/**
 * Builds a passenger grid whose colors match the trains' capacities exactly.
 * Passengers are queued in a clearing order of the board, so the front rows ask for the trains
 * that can leave first. The result is checked with the passenger solver; several seeds are tried.
 */
export function generatePassengerGrid(
  arrows: Arrow[],
  gridSize: GridSize,
  options: GenerateOptions = {},
  railSlots = DEFAULT_RAIL_SLOTS
): { grid: number[][]; solvable: boolean } {
  const total = arrows.reduce((s, a) => s + getTrainCapacity(a), 0);
  if (total === 0) return { grid: [], solvable: true };
  const columns = Math.max(1, options.columns || suggestColumnCount(total));
  const pattern = options.pattern || 'rows';
  const baseSeed = options.seed ?? 1;

  let fallback: number[][] | null = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const rand = mulberry32(baseSeed * 7919 + attempt * 104729);
    const order = randomBoardOrder(arrows, gridSize, rand) || arrows;

    // Queue of passengers in boarding order
    let sequence: number[] = [];
    for (const a of order) {
      const c = getColorId(a.color);
      for (let i = 0; i < getTrainCapacity(a); i++) sequence.push(c);
    }

    if (pattern === 'mixed') {
      // Light shuffle: swap passengers only within a small window so the order stays roughly valid
      const windowSize = Math.max(2, Math.floor(columns * 0.75));
      sequence = [...sequence];
      for (let i = 0; i < sequence.length; i++) {
        const j = Math.min(sequence.length - 1, i + Math.floor(rand() * windowSize));
        [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
      }
    }

    const queues: number[][] = Array.from({ length: columns }, () => []);
    if (pattern === 'columns') {
      // Each train's passengers stack into the shortest columns: tall single-color runs
      let idx = 0;
      for (const a of order) {
        const cap = getTrainCapacity(a);
        const c = getColorId(a.color);
        for (let i = 0; i < cap; i++) {
          let best = 0;
          for (let k = 1; k < columns; k++) {
            if (queues[k].length < queues[best].length) best = k;
          }
          // keep a train's passengers together in one column where possible
          const prevCol = idx > 0 ? queues.findIndex((q) => q.length > 0 && q[q.length - 1] === c && q.length <= queues[best].length + 1) : -1;
          queues[prevCol >= 0 && i > 0 ? prevCol : best].push(c);
          idx++;
        }
      }
    } else {
      // Row by row from the bottom, left to right
      sequence.forEach((c, i) => queues[i % columns].push(c));
    }

    const grid = columnsToGrid(queues);
    if (!fallback) fallback = grid;
    const result = solvePassengers({ arrows, gridSize, grid, railSlots, maxNodes: 4000 });
    if (result.solvable) return { grid, solvable: true };
  }
  return { grid: fallback || [], solvable: false };
}

/** The level's passenger grid, or one generated automatically (deterministic per level). */
export function getEffectivePassengerGrid(level: Level): { grid: number[][]; isAuto: boolean } {
  if (level.passengers && level.passengers.grid.length > 0) {
    return { grid: level.passengers.grid, isAuto: false };
  }
  const cached = autoGridCache.get(level.arrows);
  if (cached && cached.key === autoKey(level)) return { grid: cached.grid, isAuto: true };
  const { grid } = generatePassengerGrid(
    level.arrows,
    level.gridSize,
    { pattern: 'rows', seed: hashString(level.id) % 1000 },
    getRailSlots(level)
  );
  autoGridCache.set(level.arrows, { key: autoKey(level), grid });
  return { grid, isAuto: true };
}

const autoGridCache = new WeakMap<Arrow[], { key: string; grid: number[][] }>();
const autoKey = (level: Level) => `${level.id}|${level.gridSize.width}x${level.gridSize.height}|${getRailSlots(level)}`;

// ---------------------------------------------------------------------------
// Solver (abstract model of the rail)
// ---------------------------------------------------------------------------

export interface PassengerSolveResult {
  solvable: boolean;
  /** Arrow ids in the order they were sent to the rail. */
  order: string[];
  message: string;
  explored: number;
  capped: boolean;
}

interface RailTrain {
  idx: number;
  color: number;
  remaining: number;
}

/**
 * Searches for an order of sending trains that boards every passenger without getting stuck.
 * Model: trains on the rail loop forever, so each one eventually reaches every column; the rail
 * "settles" by boarding any bottom passenger that a train of its color can take (earliest train first).
 */
export function solvePassengers(params: {
  arrows: Arrow[];
  gridSize: GridSize;
  grid: number[][];
  railSlots?: number;
  maxNodes?: number;
}): PassengerSolveResult {
  const { arrows, gridSize, grid } = params;
  const slots = params.railSlots ?? DEFAULT_RAIL_SLOTS;
  const maxNodes = params.maxNodes ?? 60000;

  const balance = checkPassengerBalance(arrows, grid);
  if (!balance.ok) {
    const bad = balance.colors.filter((c) => c.needed !== c.present);
    return {
      solvable: false,
      order: [],
      message: `Passenger count does not match the trains for ${bad.length} color(s).`,
      explored: 0,
      capped: false,
    };
  }

  const boardSolve = solveLevelCached(arrows, gridSize);
  if (!boardSolve.isSolvable) {
    return { solvable: false, order: [], message: 'The train board itself is not solvable.', explored: 0, capped: false };
  }

  const colors = arrows.map((a) => getColorId(a.color));
  const caps = arrows.map((a) => getTrainCapacity(a));
  const visited = new Set<string>();
  let explored = 0;
  let capped = false;
  const freeCache = new Map<string, number[][]>();

  // Free "moves" for the remaining board: each move is a list of arrow indices (linked groups move together)
  const freeMoves = (removed: boolean[]): number[][] => {
    const key = removed.map((r) => (r ? '1' : '0')).join('');
    const hit = freeCache.get(key);
    if (hit) return hit;
    const remaining = arrows.filter((_, i) => !removed[i]);
    const board = buildBoardIndex(remaining);
    const moves: number[][] = [];
    const seenGroups = new Set<string>();
    arrows.forEach((a, i) => {
      if (removed[i]) return;
      if (a.linkedGroupId) {
        if (seenGroups.has(a.linkedGroupId)) return;
        seenGroups.add(a.linkedGroupId);
        const group = arrows.map((b, j) => (b.linkedGroupId === a.linkedGroupId && !removed[j] ? j : -1)).filter((j) => j >= 0);
        if (group.every((j) => !analyzeArrowExit(arrows[j], remaining, gridSize, board).isBlocked)) moves.push(group);
      } else if (!analyzeArrowExit(a, remaining, gridSize, board).isBlocked) {
        moves.push([i]);
      }
    });
    freeCache.set(key, moves);
    return moves;
  };

  const settle = (columns: number[][], rail: RailTrain[]) => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const q of columns) {
        while (q.length > 0) {
          const t = rail.find((r) => r.color === q[0] && r.remaining > 0);
          if (!t) break;
          t.remaining--;
          q.shift();
          changed = true;
        }
      }
    }
    return rail.filter((r) => r.remaining > 0);
  };

  const order: string[] = [];
  const dfs = (removed: boolean[], columns: number[][], rail: RailTrain[]): boolean => {
    explored++;
    if (explored > maxNodes) {
      capped = true;
      return false;
    }
    const allSent = removed.every(Boolean);
    if (allSent && rail.length === 0 && columns.every((q) => q.length === 0)) return true;
    if (rail.length >= slots) return false;

    const key = removed.map((r) => (r ? '1' : '0')).join('') + '|' + columns.map((q) => q.length).join(',') + '|' + rail.map((r) => `${r.idx}:${r.remaining}`).sort().join(',');
    if (visited.has(key)) return false;
    visited.add(key);

    const fronts = new Set(columns.filter((q) => q.length > 0).map((q) => q[0]));
    const moves = freeMoves(removed)
      .filter((m) => rail.length + m.length <= slots)
      // Try trains whose color is waiting at the front first
      .sort((a, b) => Number(fronts.has(colors[b[0]])) - Number(fronts.has(colors[a[0]])));

    for (const move of moves) {
      const nextRemoved = [...removed];
      const nextRail = rail.map((r) => ({ ...r }));
      for (const i of move) {
        nextRemoved[i] = true;
        nextRail.push({ idx: i, color: colors[i], remaining: caps[i] });
      }
      const nextColumns = columns.map((q) => [...q]);
      const settled = settle(nextColumns, nextRail);
      order.push(...move.map((i) => arrows[i].id));
      if (dfs(nextRemoved, nextColumns, settled)) return true;
      order.length -= move.length;
    }
    return false;
  };

  const ok = dfs(arrows.map(() => false), gridToColumns(grid), []);
  return {
    solvable: ok,
    order: ok ? [...order] : [],
    message: ok
      ? `Passengers solvable (${order.length} trains).`
      : capped
        ? `No passenger solution found within ${maxNodes} states (search stopped).`
        : `Passengers unsolvable: the rail always fills up (${slots} slots) before the right colors arrive.`,
    explored,
    capped,
  };
}

const passengerSolveCache = new WeakMap<Arrow[], { key: string; result: PassengerSolveResult }>();

export function solvePassengersForLevel(level: Level): PassengerSolveResult & { isAuto: boolean } {
  const { grid, isAuto } = getEffectivePassengerGrid(level);
  const key = `${JSON.stringify(grid)}|${level.gridSize.width}x${level.gridSize.height}|${getRailSlots(level)}`;
  const cached = passengerSolveCache.get(level.arrows);
  if (cached && cached.key === key) return { ...cached.result, isAuto };
  const result = solvePassengers({ arrows: level.arrows, gridSize: level.gridSize, grid, railSlots: getRailSlots(level) });
  passengerSolveCache.set(level.arrows, { key, result });
  return { ...result, isAuto };
}
