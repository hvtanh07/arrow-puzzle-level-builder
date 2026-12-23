export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface Point {
  x: number;
  y: number;
}

export interface Arrow {
  id: string;
  points: Point[]; // ordered from tail (points[0]) to head (points[points.length - 1])
  color: number | string; // 0..7 or hex code
  isDoubleHeaded?: boolean; // Element 1: Two-headed arrow (heads at both points[0] and points[len-1])
  linkedGroupId?: string; // Element 2: Linked arrows group ID
  layer?: number; // Element 3: Overlap layer (higher layer is on top of lower layer)
  capacity?: number; // Passengers this train must pick up before it leaves the rail (default: its number of cars/cells)
}

export interface GridSize {
  width: number;
  height: number;
}

/**
 * Passenger canvas shown above the rail.
 * grid[row][col] is a color id (0..7) or -1 for an empty seat; row 0 is the top row,
 * the last row is the one next to the rail (the front of each column's queue).
 * Passengers fall down their column when the one below boards a train.
 */
export interface PassengerLayout {
  grid: number[][];
}

export interface Level {
  id: string;
  name: string;
  gridSize: GridSize;
  arrows: Arrow[];
  passengers?: PassengerLayout; // Missing = generated automatically from the trains
  railSlots?: number; // How many trains fit on the rail at once (default 5)
}

export interface CollisionPoint {
  x: number;
  y: number;
  arrowId: string;
  obstacleArrowId: string;
}

export interface SolvabilityResult {
  isSolvable: boolean;
  hasOverlaps: boolean;
  overlaps: { arrow1Id: string; arrow2Id: string; point: Point }[];
  stepOrder: string[]; // sequence of arrow IDs to solve
  deadlockedArrowIds: string[];
  blockingGraph: Record<string, string[]>; // arrowId -> array of arrowIds that block it
  message: string;
}

export interface MoveAnalysis {
  arrowId: string;
  isBlocked: boolean;
  blockedByArrowIds: string[];
  firstObstacle?: {
    x: number;
    y: number;
    arrowId: string;
    distance: number;
  };
  // Diagnostics for the 3 new elements
  isBlockedByReverseHead?: boolean;
  firstObstacleReverse?: {
    x: number;
    y: number;
    arrowId: string;
    distance: number;
  };
  isBlockedByTopLayer?: boolean;
  topPinArrowId?: string;
  isBlockedByLinkedGroup?: boolean;
  blockingPartnerId?: string;
}

export type EditorTool = 'select' | 'draw' | 'erase' | 'prebuild';

export interface SelectionArea {
  id?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface StyleProfile {
  sourceLevelId: string;
  sourceLevelName: string;
  arrowCount: number;
  avgLength: number;
  minLength: number;
  maxLength: number;
  turnComplexity: {
    straightRatio: number; // 0 turns (2 points)
    singleTurnRatio: number; // 1 turn (3 points, L-shapes)
    multiTurnRatio: number; // 2+ turns (4+ points, serpentine)
  };
  directionDistribution: Record<Direction, number>; // UP, DOWN, LEFT, RIGHT
  colorPalette: number[]; // Unique color IDs
  density: number; // Occupied cells / bounding box area
}
