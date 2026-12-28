/**
 * Real-time simulation of the passenger rail used by Play Test.
 *
 * Scene (SVG units): the passenger canvas on top, the rail below it.
 * Trains enter from the left, move right, pass under every column and wrap around (loop)
 * until their counter reaches 0. A full train turns into the exit branch at FORK_X,
 * goes up the right side and leaves the screen; its slot frees as soon as it turns off.
 */

export const SCENE_W = 380;
export const CANVAS_TOP = 6;
export const CANVAS_BOTTOM = 178;
export const CANVAS_X0 = 12;
export const CANVAS_X1 = 334;
export const RAIL_Y = 206;
export const SCENE_H = 230;
export const FORK_X = 340;
export const SPUR_R = 24;
export const SPUR_X = FORK_X + SPUR_R;
export const X_START = -70;
export const X_END = 450;
export const LOOP = X_END - X_START;
export const CAR = 18;
export const CARS_PER_TOKEN = 3; // locomotive + 2 cars
export const TRAIN_LEN = CAR * CARS_PER_TOKEN;
export const ENTRY_GAP = 16;
export const SPEED = 150; // units per second
export const FLY_TIME = 0.32; // seconds for a passenger to fly into a train

export interface SimPassenger {
  id: number;
  color: number;
  row: number; // place in the picture, counted from the bottom row (passengers keep it: the picture gets eaten)
}

export interface RailTrain {
  id: string;
  color: number;
  capacity: number;
  remaining: number;
  s: number; // distance travelled on the current route
  mode: 'loop' | 'exit';
  pulse: number; // seconds left of the "boarded" pulse
}

export interface Flyer {
  id: number;
  color: number;
  fromX: number;
  fromY: number;
  trainId: string;
  t: number;
}

export interface RailSim {
  columns: SimPassenger[][]; // front (bottom) first
  initialRows: number;
  trains: RailTrain[];
  pending: RailTrain[];
  flyers: Flyer[];
  slots: number;
  nextId: number;
}

export function createRailSim(grid: number[][], slots: number): RailSim {
  const width = grid.reduce((m, r) => Math.max(m, r.length), 0);
  let nextId = 1;
  const columns: SimPassenger[][] = [];
  for (let c = 0; c < width; c++) {
    const q: SimPassenger[] = [];
    for (let r = grid.length - 1; r >= 0; r--) {
      const color = grid[r]?.[c];
      if (typeof color === 'number' && color >= 0) q.push({ id: nextId++, color, row: grid.length - 1 - r });
    }
    columns.push(q);
  }
  return {
    columns,
    initialRows: grid.length,
    trains: [],
    pending: [],
    flyers: [],
    slots,
    nextId,
  };
}

/** Slots taken: trains waiting to enter plus trains still looping (exiting trains have left the rail). */
export function slotsUsed(sim: RailSim): number {
  return sim.pending.length + sim.trains.filter((t) => t.mode === 'loop').length;
}

/** Colors of the trains holding slots, in the order they were sent. */
export function slotColors(sim: RailSim): number[] {
  return [...sim.trains.filter((t) => t.mode === 'loop'), ...sim.pending].map((t) => t.color);
}

export function sendTrain(sim: RailSim, id: string, color: number, capacity: number) {
  sim.pending.push({ id, color, capacity, remaining: capacity, s: 0, mode: 'loop', pulse: 0 });
}

export function passengersLeft(sim: RailSim): number {
  return sim.columns.reduce((s, q) => s + q.length, 0);
}

// ---- Layout helpers -------------------------------------------------------

/** Square cell size so the passenger canvas keeps the picture's proportions. */
export function passengerSize(sim: RailSim): number {
  const colW = (CANVAS_X1 - CANVAS_X0) / Math.max(1, sim.columns.length);
  const rowH = (CANVAS_BOTTOM - CANVAS_TOP - 6) / Math.max(1, sim.initialRows);
  return Math.max(3, Math.min(26, colW, rowH));
}

/** Columns sit one cell apart, centred in the canvas. */
export function columnX(sim: RailSim, col: number): number {
  const size = passengerSize(sim);
  const left = (CANVAS_X0 + CANVAS_X1) / 2 - (size * sim.columns.length) / 2;
  return left + size * (col + 0.5);
}

export function passengerY(sim: RailSim, indexFromBottom: number): number {
  const size = passengerSize(sim);
  return CANVAS_BOTTOM - 4 - size * (indexFromBottom + 0.5);
}

// ---- Routes ----------------------------------------------------------------

const exitRoute: { x: number; y: number }[] = (() => {
  const pts = [{ x: X_START, y: RAIL_Y }, { x: FORK_X, y: RAIL_Y }];
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const th = (Math.PI / 2) * (i / steps);
    pts.push({ x: FORK_X + SPUR_R * Math.sin(th), y: RAIL_Y - SPUR_R + SPUR_R * Math.cos(th) });
  }
  pts.push({ x: SPUR_X, y: -80 });
  return pts;
})();

const exitCum: number[] = (() => {
  const cum = [0];
  for (let i = 1; i < exitRoute.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(exitRoute[i].x - exitRoute[i - 1].x, exitRoute[i].y - exitRoute[i - 1].y));
  }
  return cum;
})();

export const EXIT_ROUTE_LEN = exitCum[exitCum.length - 1];

/** SVG path of the exit branch (for drawing). */
export const EXIT_SPUR_PATH = `M ${FORK_X} ${RAIL_Y} Q ${SPUR_X} ${RAIL_Y} ${SPUR_X} ${RAIL_Y - SPUR_R} L ${SPUR_X} -10`;

function pointOnExitRoute(d: number): { x: number; y: number; angle: number } {
  if (d <= 0) return { x: X_START + d, y: RAIL_Y, angle: 0 };
  for (let i = 1; i < exitRoute.length; i++) {
    if (d <= exitCum[i] || i === exitRoute.length - 1) {
      const a = exitRoute[i - 1];
      const b = exitRoute[i];
      const seg = exitCum[i] - exitCum[i - 1];
      const r = seg > 0 ? Math.min(1, (d - exitCum[i - 1]) / seg) : 0;
      return {
        x: a.x + (b.x - a.x) * r,
        y: a.y + (b.y - a.y) * r,
        angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      };
    }
  }
  return { x: SPUR_X, y: -80, angle: -90 };
}

export function loopHeadX(t: RailTrain): number {
  return X_START + (((t.s % LOOP) + LOOP) % LOOP);
}

/** Positions of the locomotive and its cars, locomotive first. */
export function carPositions(t: RailTrain): { x: number; y: number; angle: number }[] {
  const out: { x: number; y: number; angle: number }[] = [];
  for (let k = 0; k < CARS_PER_TOKEN; k++) {
    const back = k * CAR + CAR / 2;
    if (t.mode === 'loop') {
      out.push({ x: loopHeadX(t) - back, y: RAIL_Y, angle: 0 });
    } else {
      out.push(pointOnExitRoute(t.s - back));
    }
  }
  return out;
}

export function headPosition(t: RailTrain): { x: number; y: number } {
  if (t.mode === 'loop') return { x: loopHeadX(t), y: RAIL_Y };
  const p = pointOnExitRoute(t.s);
  return { x: p.x, y: p.y };
}

// ---- Stepping ---------------------------------------------------------------

function entryIsClear(sim: RailSim): boolean {
  const space = TRAIN_LEN + ENTRY_GAP;
  for (const t of sim.trains) {
    if (t.mode === 'loop') {
      const x = loopHeadX(t);
      if (x < X_START + space || x > X_END - ENTRY_GAP) return false;
    } else if (t.s < space) {
      return false;
    }
  }
  return true;
}

/** Advances the simulation. Returns how many passengers boarded during this step. */
export function stepRailSim(sim: RailSim, dt: number): number {
  let boarded = 0;

  if (sim.pending.length > 0 && entryIsClear(sim)) {
    const t = sim.pending.shift()!;
    t.s = 0;
    sim.trains.push(t);
  }

  const toRemove = new Set<string>();
  for (const t of sim.trains) {
    t.pulse = Math.max(0, t.pulse - dt);
    if (t.mode === 'exit') {
      t.s += SPEED * 1.25 * dt;
      if (t.s - TRAIN_LEN > EXIT_ROUTE_LEN) toRemove.add(t.id);
      continue;
    }

    const prevX = loopHeadX(t);
    t.s += SPEED * dt;
    const newX = loopHeadX(t);
    if (newX < prevX) continue; // wrapped around off-screen

    // Sweep the columns the locomotive passed under
    if (t.remaining > 0) {
      sim.columns.forEach((q, c) => {
        const cx = columnX(sim, c);
        if (cx <= prevX || cx > newX) return;
        let k = 0;
        while (t.remaining > 0 && q.length > 0 && q[0].color === t.color) {
          const p = q.shift()!;
          t.remaining--;
          boarded++;
          t.pulse = 0.25;
          sim.flyers.push({
            id: sim.nextId++,
            color: p.color,
            fromX: cx,
            fromY: passengerY(sim, p.row),
            trainId: t.id,
            t: -k * 0.05,
          });
          k++;
        }
      });
    }

    // Full train takes the exit branch at the fork
    if (t.remaining === 0 && prevX < FORK_X && newX >= FORK_X) {
      t.mode = 'exit';
      t.s = FORK_X - X_START + (newX - FORK_X);
    }
  }

  if (toRemove.size > 0) sim.trains = sim.trains.filter((t) => !toRemove.has(t.id));

  sim.flyers.forEach((f) => (f.t += dt));
  sim.flyers = sim.flyers.filter((f) => f.t < FLY_TIME && sim.trains.some((t) => t.id === f.trainId));

  return boarded;
}

/** True when some looping train can still take a front passenger. */
export function canAnyTrainBoard(sim: RailSim): boolean {
  const fronts = new Set(sim.columns.filter((q) => q.length > 0).map((q) => q[0].color));
  return [...sim.trains, ...sim.pending].some((t) => t.mode === 'loop' && t.remaining > 0 && fronts.has(t.color));
}

/** True when nothing on the rail will ever change by itself (no boarding possible, no train leaving). */
export function isRailSettled(sim: RailSim): boolean {
  if (sim.flyers.length > 0) return false;
  if (sim.trains.some((t) => t.mode === 'exit' || t.remaining === 0)) return false;
  return !canAnyTrainBoard(sim);
}

/** Stuck: all slots are taken and no train on the rail can take any passenger in front. */
export function isRailStuck(sim: RailSim): boolean {
  return slotsUsed(sim) >= sim.slots && isRailSettled(sim);
}
