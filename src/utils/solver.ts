import { Arrow, GridSize, SolvabilityResult } from '../types';
import { analyzeArrowExit, buildBoardIndex, checkArrowOverlaps, getArrowOccupiedPoints } from './geometry';

export function solveLevel(arrows: Arrow[], gridSize: GridSize): SolvabilityResult {
  if (arrows.length === 0) {
    return {
      isSolvable: true,
      hasOverlaps: false,
      overlaps: [],
      stepOrder: [],
      deadlockedArrowIds: [],
      blockingGraph: {},
      message: 'Empty level (place arrows to test solvability)',
    };
  }

  // 0. Validate that all arrows are strictly orthogonal and have >= 2 points
  for (const arrow of arrows) {
    if (!arrow.points || arrow.points.length < 2) {
      return {
        isSolvable: false,
        hasOverlaps: false,
        overlaps: [],
        stepOrder: [],
        deadlockedArrowIds: [arrow.id],
        blockingGraph: {},
        message: `Invalid Level: Arrow "${arrow.id}" has fewer than 2 points.`,
      };
    }

    for (let i = 0; i < arrow.points.length - 1; i++) {
      const p1 = arrow.points[i];
      const p2 = arrow.points[i + 1];
      const dx = Math.abs(p2.x - p1.x);
      const dy = Math.abs(p2.y - p1.y);

      // Must be strictly orthogonal (either dx === 0 and dy > 0, or dy === 0 and dx > 0)
      if ((dx > 0 && dy > 0) || (dx === 0 && dy === 0)) {
        return {
          isSolvable: false,
          hasOverlaps: false,
          overlaps: [],
          stepOrder: [],
          deadlockedArrowIds: [arrow.id],
          blockingGraph: {},
          message: `Invalid Level: Arrow "${arrow.id}" contains non-orthogonal (diagonal) segments or duplicate points.`,
        };
      }
    }
  }

  // 0b. Dual-Head trains: the game splits them into two halves of at least 2 cells each,
  // so a Dual-Head train needs at least 4 cells or the game rejects the level.
  for (const arrow of arrows) {
    if (arrow.isDoubleHeaded && getArrowOccupiedPoints(arrow).length < 4) {
      return {
        isSolvable: false,
        hasOverlaps: false,
        overlaps: [],
        stepOrder: [],
        deadlockedArrowIds: [arrow.id],
        blockingGraph: {},
        message: `Invalid Level: Dual-Head arrow "${arrow.id}" must be at least 4 cells long.`,
      };
    }
  }

  // 1. Check for overlapping arrows at rest
  const overlapCheck = checkArrowOverlaps(arrows);

  // 2. Build initial blocking graph for diagnostics
  const initialBlockingGraph: Record<string, string[]> = {};
  const initialBoard = buildBoardIndex(arrows);
  for (const arrow of arrows) {
    const analysis = analyzeArrowExit(arrow, arrows, gridSize, initialBoard);
    initialBlockingGraph[arrow.id] = analysis.blockedByArrowIds;
  }

  // 3. Simulate greedy clearance
  let remaining = [...arrows];
  const stepOrder: string[] = [];

  while (remaining.length > 0) {
    // Find all arrows that can currently escape
    const board = buildBoardIndex(remaining);
    const freeArrows = remaining.filter((arrow) => {
      const analysis = analyzeArrowExit(arrow, remaining, gridSize, board);
      return !analysis.isBlocked;
    });

    if (freeArrows.length === 0) {
      // Deadlock detected! None of the remaining arrows can escape
      const deadlockedIds = remaining.map((a) => a.id);
      
      // Filter blocking graph for remaining arrows
      const activeBlockingGraph: Record<string, string[]> = {};
      for (const arrow of remaining) {
        const analysis = analyzeArrowExit(arrow, remaining, gridSize, board);
        activeBlockingGraph[arrow.id] = analysis.blockedByArrowIds;
      }

      return {
        isSolvable: false,
        hasOverlaps: overlapCheck.hasOverlaps,
        overlaps: overlapCheck.overlaps,
        stepOrder,
        deadlockedArrowIds: deadlockedIds,
        blockingGraph: activeBlockingGraph,
        message: overlapCheck.hasOverlaps 
          ? `Unsolvable: ${overlapCheck.overlaps.length} overlap(s) detected and ${deadlockedIds.length} arrow(s) are deadlocked.`
          : `Unsolvable: Deadlock detected! ${deadlockedIds.length} arrow(s) cannot escape because they block each other.`,
      };
    }

    // Pick the first free arrow to clear (clearing linked groups atomically)
    const chosen = freeArrows[0];
    if (chosen.linkedGroupId) {
      const groupMembers = remaining.filter((a) => a.linkedGroupId === chosen.linkedGroupId);
      for (const member of groupMembers) {
        stepOrder.push(member.id);
      }
      const groupIds = new Set(groupMembers.map((a) => a.id));
      remaining = remaining.filter((a) => !groupIds.has(a.id));
    } else {
      stepOrder.push(chosen.id);
      remaining = remaining.filter((a) => a.id !== chosen.id);
    }
  }

  // All cleared successfully!
  return {
    isSolvable: !overlapCheck.hasOverlaps,
    hasOverlaps: overlapCheck.hasOverlaps,
    overlaps: overlapCheck.overlaps,
    stepOrder,
    deadlockedArrowIds: [],
    blockingGraph: initialBlockingGraph,
    message: overlapCheck.hasOverlaps
      ? `Warning: Clearance sequence found (${stepOrder.length} steps), but illegal co-planar collision(s) detected.`
      : `Solvable in ${stepOrder.length} steps! (${stepOrder.join(' → ')})`,
  };
}

// Results keyed by the (immutable) arrows array, so lists of many levels only
// re-solve the level that actually changed.
const solveCache = new WeakMap<Arrow[], { width: number; height: number; result: SolvabilityResult }>();

export function solveLevelCached(arrows: Arrow[], gridSize: GridSize): SolvabilityResult {
  const cached = solveCache.get(arrows);
  if (cached && cached.width === gridSize.width && cached.height === gridSize.height) {
    return cached.result;
  }
  const result = solveLevel(arrows, gridSize);
  solveCache.set(arrows, { width: gridSize.width, height: gridSize.height, result });
  return result;
}
