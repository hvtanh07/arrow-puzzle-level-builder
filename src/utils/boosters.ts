import { Arrow } from '../types';
import { getColorId } from '../constants/colors';
import { getTrainCapacity } from './passengers';
import { RailSim } from './railSim';

/**
 * Booster logic for the passenger mechanic (Play Test).
 *
 * - Remove: a random free train leaves the board together with as many passengers of its color
 *   as its capacity. It does not go onto the rail.
 * - Shuffle: the trains that can leave the board now take the colors (and capacities) of up to
 *   3 colors waiting at the front of the passenger queues. Colors and capacities are swapped with
 *   blocked trains, so passengers per color still match the trains.
 * - Erase (rail clear, was Highlight): up to 3 trains on the rail with the most seats left leave the rail
 *   together with that many passengers of their color.
 */

/**
 * Removes up to `count` passengers of `color`, front first: the bottom row from left to right,
 * then the row above it, and so on. Passengers above a removed one fall down.
 * Returns how many were removed.
 */
export function removePassengersOfColor(sim: RailSim, color: number, count: number): number {
  let removed = 0;
  const maxDepth = sim.columns.reduce((m, q) => Math.max(m, q.length), 0);
  // Mark first, then splice, so depths are read from the queues as they were
  const marks: { col: number; idx: number }[] = [];
  for (let depth = 0; depth < maxDepth && marks.length < count; depth++) {
    for (let c = 0; c < sim.columns.length && marks.length < count; c++) {
      const p = sim.columns[c][depth];
      if (p && p.color === color) marks.push({ col: c, idx: depth });
    }
  }
  // Splice from the deepest index down so earlier indexes stay valid
  marks
    .sort((a, b) => b.idx - a.idx)
    .forEach(({ col, idx }) => {
      sim.columns[col].splice(idx, 1);
      removed++;
    });
  return removed;
}

/** Up to `max` distinct colors waiting in the queues, read row by row from the front (bottom). */
export function frontColors(sim: RailSim, max = 3): number[] {
  const out: number[] = [];
  const maxDepth = sim.columns.reduce((m, q) => Math.max(m, q.length), 0);
  for (let depth = 0; depth < maxDepth && out.length < max; depth++) {
    for (const q of sim.columns) {
      const p = q[depth];
      if (p && !out.includes(p.color)) {
        out.push(p.color);
        if (out.length >= max) break;
      }
    }
  }
  return out;
}

/**
 * Shuffle: gives the free trains the target colors by swapping color + capacity with blocked trains.
 * Free trains that already have a target color keep it. Returns the new arrow list and how many
 * trains changed.
 */
export function shuffleFreeTrains(
  arrows: Arrow[],
  freeIds: Set<string>,
  targetColors: number[]
): { arrows: Arrow[]; changed: number } {
  if (targetColors.length === 0) return { arrows, changed: 0 };
  const next = arrows.map((a) => ({ ...a, color: getColorId(a.color), capacity: getTrainCapacity(a) }));
  const isFree = (a: Arrow) => freeIds.has(a.id);
  const usedDonors = new Set<string>();
  let changed = 0;

  // Colors already covered by a free train
  const covered = new Set(next.filter((a) => isFree(a) && targetColors.includes(a.color as number)).map((a) => a.color as number));
  const needColors = targetColors.filter((c) => !covered.has(c));
  const freeToChange = next.filter((a) => isFree(a) && !targetColors.includes(a.color as number));

  // First give each missing target color to one free train, then cycle through the target colors again
  const order = [...needColors, ...targetColors];
  let k = 0;
  for (const train of freeToChange) {
    let swapped = false;
    for (let tries = 0; tries < order.length && !swapped; tries++, k++) {
      const color = order[k % order.length];
      const donor = next.find((d) => !isFree(d) && !usedDonors.has(d.id) && d.color === color);
      if (!donor) continue;
      const tmp = { color: train.color, capacity: train.capacity };
      train.color = donor.color;
      train.capacity = donor.capacity;
      donor.color = tmp.color;
      donor.capacity = tmp.capacity;
      usedDonors.add(donor.id);
      changed++;
      swapped = true;
      k++;
    }
  }
  return { arrows: next, changed };
}

/** Erase (rail clear): trains on the rail with the most seats left, at most `max`. */
export function pickRailTrainsToClear(sim: RailSim, max = 3) {
  return [...sim.trains.filter((t) => t.mode === 'loop' && t.remaining > 0), ...sim.pending]
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, max);
}
