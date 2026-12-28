import React, { useState, useEffect, useRef } from 'react';
import { Arrow, Level, Point } from '../types';
import { ArrowRenderer } from './ArrowRenderer';
import {
  analyzeArrowExit,
  buildBoardIndex,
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
import { frontColors, pickRailTrainsToClear, removePassengersOfColor, shuffleFreeTrains } from '../utils/boosters';
import confetti from 'canvas-confetti';
import {
  RotateCcw,
  ArrowLeft,
  Heart,
  Smartphone,
  Maximize2,
  Trophy,
  Frown,
  Settings,
  Scissors,
  TrainFront,
  Shuffle,
  Zap,
} from 'lucide-react';

interface PlayTestViewProps {
  level: Level;
  onBackToEditor: () => void;
  onNextLevel?: () => void;
  hasNextLevel?: boolean;
  /** Label for the back button (default: "Back to Editor"). */
  backLabel?: string;
  /** Called once when the level is won. */
  onWin?: () => void;
}

export const PlayTestView: React.FC<PlayTestViewProps> = ({
  level,
  onBackToEditor,
  onNextLevel,
  hasNextLevel = false,
  backLabel = 'Back to Editor',
  onWin,
}) => {
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;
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
          onWinRef.current?.();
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

  // Short label shown after a booster is used (e.g. "No free train")
  const [boosterToast, setBoosterToast] = useState<{ text: string; at: number } | null>(null);
  const showBoosterToast = (text: string) => {
    const at = Date.now();
    setBoosterToast({ text, at });
    setTimeout(() => setBoosterToast((b) => (b && b.at === at ? null : b)), 1400);
  };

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
    setBoosterToast(null);
  };

  /**
   * byRemoveBooster: the Remove booster takes this (free) train off the board together with
   * passengers of its color instead of sending it to the rail.
   */
  const handleArrowTap = (arrowId: string, byRemoveBooster = false) => {
    if (isWon || isGameOver || escapingAnimState) return;

    const arrow = activeArrows.find((a) => a.id === arrowId);
    if (!arrow) return;

    if (!byRemoveBooster) setMovesCount((prev) => prev + 1);

    // Element 2: Linked arrows group
    const targetArrows = arrow.linkedGroupId
      ? activeArrows.filter((a) => a.linkedGroupId === arrow.linkedGroupId)
      : [arrow];

    if (byRemoveBooster) {
      for (const t of targetArrows) {
        removePassengersOfColor(simRef.current, getColorId(t.color), getTrainCapacity(t));
      }
      sound.playPop();
    }

    // Rail is full: angry emoji + "Railway is full!" popup, the train stays on the board
    if (!byRemoveBooster && !sendToRail(targetArrows, true)) {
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
    if (!byRemoveBooster) sendToRail(targetArrows);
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

  const freeBoardArrows = () => {
    const board = buildBoardIndex(activeArrows);
    return activeArrows.filter((a) => !analyzeArrowExit(a, activeArrows, level.gridSize, board).isBlocked);
  };

  // Booster 1: Remove: a random free train leaves with passengers of its color (fills it)
  const handleRemoveBooster = () => {
    if (isWon || isGameOver || escapingAnimState) return;
    const free = freeBoardArrows();
    // Linked trains count only when the whole group is free
    const candidates = free.filter(
      (a) => !a.linkedGroupId || activeArrows.filter((b) => b.linkedGroupId === a.linkedGroupId).every((b) => free.includes(b))
    );
    if (candidates.length === 0) {
      sound.playBump();
      showBoosterToast('No free train');
      return;
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    handleArrowTap(pick.id, true);
  };

  // Booster 2: Shuffle: free trains take the colors of up to 3 colors at the front of the queues
  const handleShuffleBooster = () => {
    if (isWon || isGameOver || escapingAnimState) return;
    const freeIds = new Set(freeBoardArrows().map((a) => a.id));
    const targets = frontColors(simRef.current, 3);
    const { arrows: next, changed } = shuffleFreeTrains(activeArrows, freeIds, targets);
    if (changed === 0) {
      sound.playBump();
      showBoosterToast('Nothing to shuffle');
      return;
    }
    sound.playClick();
    setActiveArrows(next);
    activeArrowsRef.current = next;
    showBoosterToast(`Shuffled ${changed} train${changed > 1 ? 's' : ''}`);
  };

  // Booster 3: Highlight (rail clear): up to 3 rail trains with the most seats left leave with their passengers
  const handleRailClearBooster = () => {
    if (isWon || isGameOver) return;
    const sim = simRef.current;
    const picks = pickRailTrainsToClear(sim, 3);
    if (picks.length === 0) {
      sound.playBump();
      showBoosterToast('Rail is empty');
      return;
    }
    const ids = new Set(picks.map((t) => t.id));
    for (const t of picks) removePassengersOfColor(sim, t.color, t.remaining);
    sim.trains = sim.trains.filter((t) => !ids.has(t.id));
    sim.pending = sim.pending.filter((t) => !ids.has(t.id));
    sim.flyers = sim.flyers.filter((f) => !ids.has(f.trainId));
    sound.playPop();
    showBoosterToast(`Cleared ${picks.length} train${picks.length > 1 ? 's' : ''} from the rail`);
  };

  const cellSize = 54;
  const padding = 45;
  const boardWidth = level.gridSize.width * cellSize + padding * 2;
  const boardHeight = level.gridSize.height * cellSize + padding * 2;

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
            <span>{backLabel}</span>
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
                      isTargetForRemoval={false}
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

          {/* Bottom Game Power-ups Bar: 3 boosters */}
          <div className="relative w-full px-6 py-2 bg-white border-t border-slate-100 flex items-center justify-around">
            {boosterToast && (
              <div
                key={boosterToast.at}
                className="absolute -top-9 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl bg-slate-900/85 text-white text-xs font-bold whitespace-nowrap pointer-events-none"
                role="status"
              >
                {boosterToast.text}
              </div>
            )}
            <button
              onClick={handleRemoveBooster}
              className="group flex flex-col items-center gap-1 active:scale-95 transition-transform"
              title="Remove: a random free train leaves with passengers of its color"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border-rose-200 hover:bg-rose-100 border flex items-center justify-center shadow-xs relative">
                <Scissors className="w-7 h-7 stroke-rose-600" />
              </div>
              <span className="text-[11px] font-bold text-slate-600">Remove</span>
            </button>
            <button
              onClick={handleShuffleBooster}
              className="group flex flex-col items-center gap-1 active:scale-95 transition-transform"
              title="Shuffle: free trains take the colors waiting at the front"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border-amber-200 hover:bg-amber-100 border flex items-center justify-center shadow-xs relative">
                <Shuffle className="w-7 h-7 stroke-amber-600" />
              </div>
              <span className="text-[11px] font-bold text-slate-600">Shuffle</span>
            </button>
            <button
              onClick={handleRailClearBooster}
              className="group flex flex-col items-center gap-1 active:scale-95 transition-transform"
              title="Highlight: up to 3 rail trains with the most seats left leave with their passengers"
            >
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border-blue-200 hover:bg-blue-100 border flex items-center justify-center shadow-xs relative">
                <Zap className="w-7 h-7 stroke-blue-600" />
              </div>
              <span className="text-[11px] font-bold text-slate-600">Highlight</span>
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
                    {backLabel}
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
                    {backLabel}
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
