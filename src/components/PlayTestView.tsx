import React, { useState, useEffect, useRef } from 'react';
import { Arrow, Level, Point } from '../types';
import { ArrowRenderer } from './ArrowRenderer';
import {
  analyzeArrowExit,
  buildBoardIndex,
  getDirectionVector,
  getHeadDirection,
  getReverseHeadDirection,
  getEffectiveLayer,
  getExtendedTrack,
  computePolylineLengths,
  slicePolyline,
  splitDoubleHeadedArrow,
} from '../utils/geometry';
import { getColorHex } from '../constants/colors';
import { sound } from '../utils/sound';
import { RailScene } from './RailScene';
import {
  RailSim,
  createRailSim,
  isRailStuck,
  isRailSettled,
  passengersLeft,
  sendTrain,
  slotColors,
  slotsUsed,
  stepRailSim,
} from '../utils/railSim';
import { getEffectivePassengerGrid, getRailSlots, getTrainCapacity } from '../utils/passengers';
import { getColorId } from '../constants/colors';
import confetti from 'canvas-confetti';
import {
  RotateCcw,
  ArrowLeft,
  Heart,
  Lightbulb,
  Sparkles,
  Smartphone,
  Maximize2,
  Trophy,
  Frown,
  Settings,
  Scissors,
  Route,
  X,
  TrainFront,
} from 'lucide-react';

interface PlayTestViewProps {
  level: Level;
  onBackToEditor: () => void;
  onNextLevel?: () => void;
  hasNextLevel?: boolean;
}

export const PlayTestView: React.FC<PlayTestViewProps> = ({
  level,
  onBackToEditor,
  onNextLevel,
  hasNextLevel = false,
}) => {
  const [activeArrows, setActiveArrows] = useState<Arrow[]>([]);
  const [lives, setLives] = useState<number>(3);
  const [blockedTapId, setBlockedTapId] = useState<string | null>(null);
  const [escapingAnimState, setEscapingAnimState] = useState<{
    animatingArrowIds: string[];
    items: { id: string; arrow: Arrow; currentPoints: Point[] }[];
  } | null>(null);
  const [hintArrowId, setHintArrowId] = useState<string | null>(null);
  const [isWon, setIsWon] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [phoneFrame, setPhoneFrame] = useState<boolean>(true);
  const [movesCount, setMovesCount] = useState<number>(0);

  const animFrameRef = useRef<number | null>(null);

  // Passenger rail simulation (mutable, re-rendered every frame)
  const simRef = useRef<RailSim>(createRailSim([], 5));
  const [, setFrame] = useState(0);
  const [gameOverReason, setGameOverReason] = useState<'lives' | 'stuck'>('lives');
  const [railFullAt, setRailFullAt] = useState<number | null>(null);
  const activeArrowsRef = useRef<Arrow[]>([]);
  const endedRef = useRef(false);
  const escapingRef = useRef(false);
  useEffect(() => {
    activeArrowsRef.current = activeArrows;
  }, [activeArrows]);
  useEffect(() => {
    escapingRef.current = escapingAnimState !== null;
  }, [escapingAnimState]);

  // Rail loop: moves the token trains, boards passengers, detects win / stuck
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sim = simRef.current;
      if (!endedRef.current) {
        const boarded = stepRailSim(sim, dt);
        if (boarded > 0) sound.playPop();

        const boardEmpty = activeArrowsRef.current.length === 0 && !escapingRef.current;
        const railEmpty = sim.trains.length === 0 && sim.pending.length === 0;
        if (boardEmpty && railEmpty && passengersLeft(sim) === 0) {
          endedRef.current = true;
          sound.playVictory();
          setIsWon(true);
          confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
        } else if (
          isRailStuck(sim) ||
          (boardEmpty && !escapingRef.current && isRailSettled(sim) && (sim.trains.length > 0 || passengersLeft(sim) > 0))
        ) {
          endedRef.current = true;
          sound.playGameOver();
          setGameOverReason('stuck');
          setIsGameOver(true);
        }
      }
      setFrame((f) => (f + 1) % 1000000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const railSlots = getRailSlots(level);
  const showRailFull = () => {
    sound.playBump();
    setRailFullAt(Date.now());
    setTimeout(() => setRailFullAt((t) => (t && Date.now() - t >= 1500 ? null : t)), 1600);
  };

  /** Puts cleared trains on the rail. Returns false (and shows the popup) when there is no room. */
  const sendToRail = (trains: Arrow[], dryRun = false): boolean => {
    const sim = simRef.current;
    if (slotsUsed(sim) + trains.length > sim.slots) {
      if (!dryRun) showRailFull();
      return false;
    }
    if (!dryRun) {
      for (const t of trains) sendTrain(sim, t.id, getColorId(t.color), getTrainCapacity(t));
    }
    return true;
  };

  // Decode the train sound early; clean up animation on unmount
  useEffect(() => {
    sound.preloadTrain();
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  // The 3 Boosters States
  const [isRemovalMode, setIsRemovalMode] = useState<boolean>(false);
  const [showPathsHighlight, setShowPathsHighlight] = useState<boolean>(false);

  // Initialize level
  useEffect(() => {
    resetGame();
  }, [level]);

  const resetGame = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setActiveArrows([...level.arrows]);
    activeArrowsRef.current = [...level.arrows];
    simRef.current = createRailSim(getEffectivePassengerGrid(level).grid, getRailSlots(level));
    endedRef.current = false;
    setGameOverReason('lives');
    setRailFullAt(null);
    setLives(3);
    setBlockedTapId(null);
    setEscapingAnimState(null);
    setHintArrowId(null);
    setIsWon(false);
    setIsGameOver(false);
    setMovesCount(0);
    setIsRemovalMode(false);
    setShowPathsHighlight(false);
  };

  const handleArrowTap = (arrowId: string) => {
    if (isWon || isGameOver || escapingAnimState) return;

    // Booster 2: If in "Remove Any Arrow" mode, remove tapped arrow directly!
    if (isRemovalMode) {
      const removed = activeArrows.find((a) => a.id === arrowId);
      if (!removed || !sendToRail([removed])) return;
      sound.playPop();
      setIsRemovalMode(false);
      const remaining = activeArrows.filter((a) => a.id !== arrowId);
      setActiveArrows(remaining);
      activeArrowsRef.current = remaining;
      return;
    }

    const arrow = activeArrows.find((a) => a.id === arrowId);
    if (!arrow) return;

    setMovesCount((prev) => prev + 1);

    // Element 2: Linked arrows group
    const targetArrows = arrow.linkedGroupId
      ? activeArrows.filter((a) => a.linkedGroupId === arrow.linkedGroupId)
      : [arrow];

    // Rail is full: angry emoji + "Railway is full!" popup, the train stays on the board
    if (!sendToRail(targetArrows, true)) {
      showRailFull();
      return;
    }

    // Check if any arrow in target group is blocked
    let blockedTarget: Arrow | null = null;
    let pinningTopArrowId: string | null = null;

    for (const target of targetArrows) {
      const analysis = analyzeArrowExit(target, activeArrows, level.gridSize);
      if (analysis.isBlocked) {
        blockedTarget = target;
        if (analysis.isBlockedByTopLayer && analysis.topPinArrowId) {
          pinningTopArrowId = analysis.topPinArrowId;
        }
        break;
      }
    }

    if (blockedTarget) {
      // BLOCKED!
      sound.playBump();
      setBlockedTapId(blockedTarget.id);
      if (pinningTopArrowId) {
        setHintArrowId(pinningTopArrowId); // Flash top arrow pinning it down!
        setTimeout(() => setHintArrowId(null), 1200);
      }
      setTimeout(() => setBlockedTapId(null), 400);

      const newLives = lives - 1;
      setLives(newLives);

      if (newLives <= 0) {
        endedRef.current = true;
        sound.playGameOver();
        setGameOverReason('lives');
        setIsGameOver(true);
      }
      return;
    }

    // ALL TARGET ARROWS UNBLOCKED! ESCAPE! The token train enters the rail right away.
    sendToRail(targetArrows);
    sound.playTrain();
    setHintArrowId(null);

    const exitDist = Math.max(level.gridSize.width, level.gridSize.height) + 10;
    interface EscapingComponent {
      id: string;
      arrow: Arrow;
      track: Point[];
      cumLengths: number[];
      arrowLength: number;
      totalTravel: number;
    }
    const components: EscapingComponent[] = [];

    for (const target of targetArrows) {
      if (target.isDoubleHeaded) {
        // Element 1: Two-headed arrow splits from midpoint!
        const { forwardHalf, reverseHalf } = splitDoubleHeadedArrow(target);

        // Forward half component
        const fwdTrack = getExtendedTrack(forwardHalf.points, exitDist);
        const fwdLengths = computePolylineLengths(fwdTrack);
        const fwdLen = fwdLengths[forwardHalf.points.length - 1];
        components.push({
          id: `${target.id}_fwd`,
          arrow: forwardHalf,
          track: fwdTrack,
          cumLengths: fwdLengths,
          arrowLength: fwdLen,
          totalTravel: fwdLengths[fwdLengths.length - 1] - fwdLen,
        });

        // Reverse half component
        const revTrack = getExtendedTrack(reverseHalf.points, exitDist);
        const revLengths = computePolylineLengths(revTrack);
        const revLen = revLengths[reverseHalf.points.length - 1];
        components.push({
          id: `${target.id}_rev`,
          arrow: reverseHalf,
          track: revTrack,
          cumLengths: revLengths,
          arrowLength: revLen,
          totalTravel: revLengths[revLengths.length - 1] - revLen,
        });
      } else {
        // Standard single-headed arrow
        const track = getExtendedTrack(target.points, exitDist);
        const cumLengths = computePolylineLengths(track);
        const arrowLength = cumLengths[target.points.length - 1];
        components.push({
          id: target.id,
          arrow: target,
          track,
          cumLengths,
          arrowLength,
          totalTravel: cumLengths[cumLengths.length - 1] - arrowLength,
        });
      }
    }

    const durationMs = 420;
    const startTime = performance.now();

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
    }

    const animateStep = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const easedProgress = Math.pow(progress, 1.4);

      const currentItems = components.map((comp) => {
        const currentDist = easedProgress * comp.totalTravel;
        const currentPoints = slicePolyline(
          comp.track,
          comp.cumLengths,
          currentDist,
          currentDist + comp.arrowLength
        );
        return {
          id: comp.id,
          arrow: comp.arrow,
          currentPoints,
        };
      });

      setEscapingAnimState({
        animatingArrowIds: targetArrows.map((a) => a.id),
        items: currentItems,
      });

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animateStep);
      } else {
        // Animation complete!
        animFrameRef.current = null;
        setEscapingAnimState(null);

        const targetIds = new Set(targetArrows.map((a) => a.id));
        const remaining = activeArrows.filter((a) => !targetIds.has(a.id));
        setActiveArrows(remaining);
        activeArrowsRef.current = remaining;
        escapingRef.current = false;
        // Victory / stuck are checked by the rail loop
      }
    };

    escapingRef.current = true;
    animFrameRef.current = requestAnimationFrame(animateStep);
  };

  // Booster 1: Hint
  const handleHintBooster = () => {
    if (isWon || isGameOver) return;
    sound.playPop();

    // Find any currently unblocked arrow
    const board = buildBoardIndex(activeArrows);
    const freeArrows = activeArrows.filter(
      (a) => !analyzeArrowExit(a, activeArrows, level.gridSize, board).isBlocked
    );
    const fronts = new Set(
      simRef.current.columns.filter((q) => q.length > 0).map((q) => q[0].color)
    );
    const free = freeArrows.find((a) => fronts.has(getColorId(a.color))) || freeArrows[0];

    if (free) {
      setHintArrowId(free.id);
      setTimeout(() => setHintArrowId(null), 3000);
    }
  };

  // Booster 2: Remove Any Arrow Mode Toggle
  const handleRemoveArrowBooster = () => {
    if (isWon || isGameOver || activeArrows.length === 0) return;
    sound.playClick();
    setIsRemovalMode(!isRemovalMode);
  };

  // Booster 3: Highlight Paths Toggle
  const handleHighlightPathsBooster = () => {
    sound.playClick();
    setShowPathsHighlight(!showPathsHighlight);
  };

  const cellSize = 54;
  const padding = 45;
  const boardWidth = level.gridSize.width * cellSize + padding * 2;
  const boardHeight = level.gridSize.height * cellSize + padding * 2;

  // Compute highlighted path trajectories for all active arrows
  const trajectoryBoard = showPathsHighlight ? buildBoardIndex(activeArrows) : null;
  const arrowTrajectories = trajectoryBoard
    ? activeArrows.map((arr) => {
        const analysis = analyzeArrowExit(arr, activeArrows, level.gridSize, trajectoryBoard);
        const head = arr.points[arr.points.length - 1];
        const dir = getHeadDirection(arr);
        const v = getDirectionVector(dir);

        let endX = head.x;
        let endY = head.y;

        if (analysis.firstObstacle) {
          endX = analysis.firstObstacle.x;
          endY = analysis.firstObstacle.y;
        } else {
          // off board
          while (
            endX >= 0 &&
            endX < level.gridSize.width &&
            endY >= 0 &&
            endY < level.gridSize.height
          ) {
            endX += v.x;
            endY += v.y;
          }
        }

        return {
          arrow: arr,
          isBlocked: analysis.isBlocked,
          color: getColorHex(arr.color),
          start: head,
          end: { x: endX, y: endY },
        };
      })
    : [];

  return (
    <div className="flex flex-col h-full bg-slate-900 select-none">
      {/* Top Controls Header */}
      <div className="flex items-center justify-between px-6 py-3 bg-slate-800 border-b border-slate-700 text-white z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToEditor}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold transition-all active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Editor</span>
          </button>
          <div className="h-5 w-px bg-slate-600" />
          <span className="text-sm font-bold text-slate-200">{level.name}</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setPhoneFrame(!phoneFrame)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold transition-all"
            title="Toggle Mobile Mockup Frame"
          >
            {phoneFrame ? <Maximize2 className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
            <span>{phoneFrame ? 'Fullscreen View' : 'Phone Frame'}</span>
          </button>

          <button
            onClick={resetGame}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all active:scale-95"
            title="Reset Level"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>

      {/* Main Play Area */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-radial from-slate-800 to-slate-950">
        <div
          className={`relative transition-all duration-300 ${
            phoneFrame
              ? 'w-full max-w-[420px] h-[830px] max-h-[92vh] bg-white rounded-[44px] shadow-2xl border-[10px] border-slate-700 flex flex-col overflow-hidden'
              : 'bg-white rounded-3xl shadow-2xl p-6 flex flex-col items-center'
          }`}
        >
          {/* Removal Mode Indicator Banner */}
          {isRemovalMode && (
            <div className="bg-rose-500 text-white px-4 py-1.5 text-xs font-bold flex items-center justify-between shadow-xs z-30 animate-in slide-in-from-top duration-150">
              <div className="flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5" />
                <span>Booster Active: Tap ANY arrow to eliminate it!</span>
              </div>
              <button
                onClick={() => setIsRemovalMode(false)}
                className="p-0.5 hover:bg-rose-600 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* In-Game Header: compact so the passenger canvas and rail fit */}
          <div className="w-full px-4 pt-3 pb-2 bg-gradient-to-b from-slate-50 to-white flex items-center justify-between gap-2 border-b border-slate-100">
            <button className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 shadow-2xs">
              <Settings className="w-4 h-4" />
            </button>
            <div className="flex flex-col items-center">
              <span className="text-sm font-black text-slate-800 tracking-wide leading-tight">
                {level.name.includes(':') ? level.name.split(':')[0] : level.name}
              </span>
              <div className="flex items-center gap-1 mt-0.5">
                {[1, 2, 3].map((h) => (
                  <Heart
                    key={h}
                    className={`w-4 h-4 transition-all duration-300 ${
                      h <= lives ? 'fill-rose-500 stroke-rose-600' : 'fill-slate-200 stroke-slate-300 opacity-60'
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              onClick={resetGame}
              className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 shadow-2xs hover:bg-indigo-100 transition-all"
              title="Reset Level"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Passenger canvas + rail */}
          <div className="w-full shrink-0">
            <RailScene sim={simRef.current} />
          </div>

          {/* Rail slots: one silhouette per slot, filled with the color of the train using it */}
          <div className="relative w-full flex items-center justify-center gap-1.5 py-1.5 bg-[#f6d9a8]/40 border-b border-amber-100">
            {Array.from({ length: railSlots }).map((_, i) => {
              const colors = slotColors(simRef.current);
              const c = colors[i];
              const filled = c !== undefined;
              return (
                <div
                  key={i}
                  className={`w-8 h-7 rounded-lg flex items-center justify-center transition-all duration-200 ${
                    filled ? 'bg-white shadow-xs scale-100' : 'bg-slate-200/70 scale-95'
                  }`}
                  title={filled ? 'Slot in use' : 'Free slot'}
                >
                  <TrainFront
                    className="w-5 h-5"
                    style={
                      filled
                        ? { color: getColorHex(c), fill: getColorHex(c), fillOpacity: 0.35 }
                        : { color: '#94a3b8', fill: '#cbd5e1', fillOpacity: 0.6 }
                    }
                  />
                </div>
              );
            })}
            {railFullAt !== null && (
              <span
                key={railFullAt}
                className="absolute -top-6 right-6 text-3xl animate-bounce pointer-events-none"
                aria-hidden
              >
                😡
              </span>
            )}
          </div>

          {railFullAt !== null && (
            <div
              key={`toast-${railFullAt}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 px-5 py-3 rounded-2xl bg-slate-900/90 text-white text-base font-black shadow-2xl pointer-events-none animate-in fade-in zoom-in-95 duration-150"
              role="status"
            >
              Railway is full!
            </div>
          )}

          {/* SVG Game Board */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-2 overflow-hidden">
            <svg
              width={boardWidth}
              height={boardHeight}
              viewBox={`0 0 ${boardWidth} ${boardHeight}`}
              className="max-w-full max-h-full block transition-transform select-none"
              style={{ overflow: 'visible' }}
            >
              {/* Board Container */}
              <rect
                x={padding - 8}
                y={padding - 8}
                width={level.gridSize.width * cellSize + 16}
                height={level.gridSize.height * cellSize + 16}
                rx={20}
                fill="#fcfcfd"
                stroke="#f1f5f9"
                strokeWidth={2}
              />

              {/* Grid dots */}
              {Array.from({ length: level.gridSize.width }).map((_, col) =>
                Array.from({ length: level.gridSize.height }).map((_, row) => (
                  <circle
                    key={`dot-${col}-${row}`}
                    cx={padding + col * cellSize}
                    cy={padding + row * cellSize}
                    r={2.5}
                    fill="#e2e8f0"
                  />
                ))
              )}

              {/* Booster 3: Highlight Paths in Arrow Colors */}
              {showPathsHighlight &&
                arrowTrajectories.map((traj, idx) => {
                  const sx = padding + traj.start.x * cellSize;
                  const sy = padding + traj.start.y * cellSize;
                  const ex = padding + traj.end.x * cellSize;
                  const ey = padding + traj.end.y * cellSize;

                  return (
                    <g key={`traj-${idx}`} className="pointer-events-none">
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke={traj.color}
                        strokeWidth={3}
                        strokeDasharray="6 4"
                        strokeOpacity={0.8}
                      />
                      {traj.isBlocked && (
                        <circle
                          cx={ex}
                          cy={ey}
                          r={6}
                          fill="#ef4444"
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                      )}
                    </g>
                  );
                })}

              {/* Element 2: Linked Arrows Visual Link Lines in PlayTest */}
              {activeArrows.map((a1, idx) => {
                if (!a1.linkedGroupId) return null;
                const partners = activeArrows.slice(idx + 1).filter((a2) => a2.linkedGroupId === a1.linkedGroupId);
                const mid1 = a1.points[Math.floor(a1.points.length / 2)];
                return partners.map((a2) => {
                  const mid2 = a2.points[Math.floor(a2.points.length / 2)];
                  return (
                    <g key={`link-${a1.id}-${a2.id}`} className="pointer-events-none">
                      <line
                        x1={padding + mid1.x * cellSize}
                        y1={padding + mid1.y * cellSize}
                        x2={padding + mid2.x * cellSize}
                        y2={padding + mid2.y * cellSize}
                        stroke="#38bdf8"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        strokeOpacity={0.7}
                      />
                    </g>
                  );
                });
              })}

              {/* Active Arrows (Sorted by Layer for Element 3) */}
              {[...activeArrows]
                .sort((a, b) => getEffectiveLayer(a, activeArrows) - getEffectiveLayer(b, activeArrows))
                .filter((arr) => !escapingAnimState?.animatingArrowIds.includes(arr.id))
                .map((arr) => {
                  const isBlockedTap = arr.id === blockedTapId;
                  const isHinted = arr.id === hintArrowId;

                  return (
                    <ArrowRenderer
                      key={arr.id}
                      arrow={arr}
                      cellSize={cellSize}
                      padding={padding}
                      isBlockedTap={isBlockedTap}
                      isEscaping={false}
                      isHinted={isHinted}
                      isTargetForRemoval={isRemovalMode}
                      onClick={() => handleArrowTap(arr.id)}
                      counter={getTrainCapacity(arr)}
                    />
                  );
                })}

              {/* Animating Escaping Components (Two-Headed Splits, Linked Arrows) */}
              {escapingAnimState?.items.map((item) => (
                <ArrowRenderer
                  key={item.id}
                  arrow={{ ...item.arrow, points: item.currentPoints }}
                  cellSize={cellSize}
                  padding={padding}
                  isBlockedTap={false}
                  isEscaping={true}
                  isHinted={false}
                  isTargetForRemoval={false}
                />
              ))}
            </svg>
          </div>

          {/* Bottom Game Power-ups Bar: STRICTLY 3 BOOSTERS */}
          <div className="w-full px-6 py-2 bg-white border-t border-slate-100 flex items-center justify-around">
            {/* Booster 1: Hint */}
            <button
              onClick={handleHintBooster}
              className="group flex flex-col items-center gap-1 active:scale-95 transition-transform"
              title="Hint Booster: Highlight free arrow"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500 shadow-xs relative group-hover:bg-amber-100">
                <Lightbulb className="w-7 h-7 fill-amber-400 stroke-amber-600" />
                <span className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  2
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-600">Hint</span>
            </button>

            {/* Booster 2: Remove Any Arrow */}
            <button
              onClick={handleRemoveArrowBooster}
              className={`group flex flex-col items-center gap-1 active:scale-95 transition-transform`}
              title="Booster: Remove any arrow from board"
            >
              <div
                className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-xs relative transition-colors ${
                  isRemovalMode
                    ? 'bg-rose-500 text-white border-rose-600 ring-2 ring-rose-400/40'
                    : 'bg-rose-50 border-rose-200 text-rose-500 group-hover:bg-rose-100'
                }`}
              >
                <Scissors className={`w-7 h-7 ${isRemovalMode ? 'stroke-white' : 'stroke-rose-600'}`} />
                <span className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  3
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-600">Remove Arrow</span>
            </button>

            {/* Booster 3: Highlight Paths in Arrow Colors */}
            <button
              onClick={handleHighlightPathsBooster}
              className="group flex flex-col items-center gap-1 active:scale-95 transition-transform"
              title="Booster: Highlight arrow paths in their colors"
            >
              <div
                className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-xs relative transition-colors ${
                  showPathsHighlight
                    ? 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-400/40'
                    : 'bg-blue-50 border-blue-200 text-blue-500 group-hover:bg-blue-100'
                }`}
              >
                <Route className={`w-7 h-7 ${showPathsHighlight ? 'stroke-white' : 'stroke-blue-600'}`} />
                <span
                  className={`absolute -top-1.5 -right-1.5 text-white text-[9px] font-bold px-1 py-0.5 rounded-full flex items-center justify-center ${
                    showPathsHighlight ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                >
                  {showPathsHighlight ? 'ON' : '2'}
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-600">Highlight Path</span>
            </button>
          </div>

          {/* Victory Modal Overlay */}
          {isWon && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-6 z-50 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-full max-w-xs bg-white rounded-3xl p-6 text-center shadow-2xl flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-500 flex items-center justify-center mb-3 shadow-inner">
                  <Trophy className="w-9 h-9" />
                </div>

                <h3 className="text-xl font-black text-slate-800">LEVEL CLEARED!</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Cleared in <b className="text-slate-700">{movesCount}</b> taps!
                </p>

                {/* Stars */}
                <div className="flex gap-1.5 my-4">
                  {[1, 2, 3].map((star) => (
                    <span
                      key={star}
                      className={`text-3xl ${
                        star <= (lives === 3 ? 3 : lives === 2 ? 2 : 1)
                          ? 'text-amber-400 drop-shadow-sm'
                          : 'text-slate-200'
                      }`}
                    >
                      ★
                    </span>
                  ))}
                </div>

                <div className="flex flex-col gap-2 w-full mt-2">
                  {hasNextLevel && onNextLevel && (
                    <button
                      onClick={onNextLevel}
                      className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm shadow-md transition-all active:scale-95"
                    >
                      Next Level →
                    </button>
                  )}
                  <button
                    onClick={resetGame}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm transition-all"
                  >
                    Play Again
                  </button>
                  <button
                    onClick={onBackToEditor}
                    className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 font-semibold text-xs transition-all"
                  >
                    Return to Level Editor
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Game Over Modal Overlay */}
          {isGameOver && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-6 z-50 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-full max-w-xs bg-white rounded-3xl p-6 text-center shadow-2xl flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-500 flex items-center justify-center mb-3">
                  <Frown className="w-9 h-9" />
                </div>

                <h3 className="text-xl font-black text-slate-800">
                  {gameOverReason === 'stuck' ? 'RAILWAY STUCK!' : 'OUT OF LIVES!'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {gameOverReason === 'stuck'
                    ? 'Every rail slot is taken and no train can pick up the passengers in front.'
                    : 'You bumped into obstacles 3 times.'}
                </p>

                <div className="flex flex-col gap-2 w-full mt-5">
                  <button
                    onClick={resetGame}
                    className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-sm shadow-md transition-all active:scale-95"
                  >
                    Try Again
                  </button>
                  <button
                    onClick={onBackToEditor}
                    className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 font-semibold text-xs transition-all"
                  >
                    Return to Level Editor
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
