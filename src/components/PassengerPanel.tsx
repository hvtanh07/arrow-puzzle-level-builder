import React, { useMemo, useState } from 'react';
import { Arrow, Level, PassengerLayout } from '../types';
import { COLOR_TYPES, getColorHex } from '../constants/colors';
import {
  DEFAULT_RAIL_SLOTS,
  EMPTY_SEAT,
  PassengerPattern,
  checkPassengerBalance,
  columnsToGrid,
  countTrainCells,
  generatePassengerGrid,
  getEffectivePassengerGrid,
  getRailSlots,
  getTrainCapacity,
  gridToColumns,
  solvePassengersForLevel,
  suggestColumnCount,
} from '../utils/passengers';
import { Users, Wand2, TrainFront, CheckCircle2, AlertTriangle, Eraser } from 'lucide-react';

interface PassengerPanelProps {
  level: Level;
  activeColorId: number;
  selectedArrow: Arrow | null;
  onChangePassengers: (passengers: PassengerLayout | undefined) => void;
  onChangeRailSlots: (slots: number | undefined) => void;
  onChangeArrowCapacity: (arrowId: string, capacity: number | undefined) => void;
}

/**
 * Builder controls for the passenger mechanic: rail slots, train capacities,
 * passenger canvas painting / generation, and the passenger solvability check.
 */
export const PassengerPanel: React.FC<PassengerPanelProps> = ({
  level,
  activeColorId,
  selectedArrow,
  onChangePassengers,
  onChangeRailSlots,
  onChangeArrowCapacity,
}) => {
  const { grid, isAuto } = getEffectivePassengerGrid(level);
  const balance = useMemo(() => checkPassengerBalance(level.arrows, grid), [level.arrows, grid]);
  const solve = useMemo(() => solvePassengersForLevel(level), [level]);
  const totalNeeded = balance.colors.reduce((s, c) => s + c.needed, 0);
  const columns = grid[0]?.length || 0;

  const [pattern, setPattern] = useState<PassengerPattern>('rows');
  const [genColumns, setGenColumns] = useState<number>(0);
  const [seed, setSeed] = useState<number>(1);

  const setGrid = (next: number[][]) => onChangePassengers({ grid: next });

  const paintCell = (row: number, col: number, erase: boolean) => {
    const next = grid.map((r) => [...r]);
    next[row][col] = erase ? EMPTY_SEAT : next[row][col] === activeColorId ? EMPTY_SEAT : activeColorId;
    setGrid(next);
  };

  const resizeColumns = (delta: number) => {
    const n = Math.max(1, columns + delta);
    const next = grid.length > 0 ? grid.map((r) => (delta > 0 ? [...r, EMPTY_SEAT] : r.slice(0, n))) : [[EMPTY_SEAT]];
    setGrid(next);
  };

  const resizeRows = (delta: number) => {
    if (delta > 0) setGrid([Array(Math.max(1, columns)).fill(EMPTY_SEAT), ...grid]);
    else if (grid.length > 1) setGrid(grid.slice(1));
  };

  const compact = () => setGrid(columnsToGrid(gridToColumns(grid)));

  const generate = () => {
    const cols = genColumns > 0 ? genColumns : suggestColumnCount(totalNeeded);
    const result = generatePassengerGrid(level.arrows, level.gridSize, { columns: cols, pattern, seed }, getRailSlots(level));
    setGrid(result.grid);
    setSeed((s) => s + 1);
  };

  const cellPx = Math.max(10, Math.min(20, Math.floor(250 / Math.max(1, columns))));

  return (
    <div className="p-3.5 bg-gradient-to-b from-emerald-50/80 to-white border border-emerald-200/80 rounded-2xl space-y-3 shadow-xs">
      <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>Passengers & Rail</span>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isAuto ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'
          }`}
          title={isAuto ? 'No passenger data saved: a layout is generated from the trains' : 'Saved in level data'}
        >
          {isAuto ? 'Auto' : 'Custom'}
        </span>
      </div>

      {/* Passenger solvability */}
      <div
        className={`flex items-start gap-1.5 text-[11px] font-semibold rounded-xl px-2 py-1.5 border ${
          solve.solvable
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}
      >
        {solve.solvable ? (
          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        )}
        <span>{solve.message}</span>
      </div>

      {/* Rail slots */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-700">Rail slots</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onChangeRailSlots(Math.max(1, getRailSlots(level) - 1))}
            className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 text-xs"
          >
            -
          </button>
          <span className="w-6 text-center text-sm font-bold text-slate-800">{getRailSlots(level)}</span>
          <button
            onClick={() => onChangeRailSlots(Math.min(9, getRailSlots(level) + 1))}
            className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 text-xs"
          >
            +
          </button>
          {level.railSlots !== undefined && level.railSlots !== DEFAULT_RAIL_SLOTS && (
            <button
              onClick={() => onChangeRailSlots(undefined)}
              className="text-[10px] text-slate-500 hover:underline ml-1"
            >
              reset
            </button>
          )}
        </div>
      </div>

      {/* Selected train capacity */}
      {selectedArrow && (
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-2 py-1.5">
          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
            <TrainFront className="w-3.5 h-3.5" style={{ color: getColorHex(selectedArrow.color) }} />
            Capacity
          </span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={99}
              value={getTrainCapacity(selectedArrow)}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!isNaN(v) && v > 0) {
                  onChangeArrowCapacity(selectedArrow.id, v === countTrainCells(selectedArrow) ? undefined : v);
                }
              }}
              className="w-12 text-center font-bold text-sm bg-slate-50 border border-slate-200 rounded-lg outline-none text-slate-800"
            />
            <span className="text-[10px] text-slate-400">
              {selectedArrow.capacity ? 'custom' : `= ${countTrainCells(selectedArrow)} cars`}
            </span>
          </div>
        </div>
      )}

      {/* Color balance */}
      <div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
          Passengers / needed by trains
        </div>
        <div className="flex flex-wrap gap-1">
          {balance.colors.map((c) => (
            <span
              key={c.colorId}
              className={`flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-lg border ${
                c.needed === c.present ? 'bg-white border-slate-200 text-slate-700' : 'bg-rose-50 border-rose-300 text-rose-700'
              }`}
              title={COLOR_TYPES[c.colorId]?.name}
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: getColorHex(c.colorId) }} />
              {c.present}/{c.needed}
            </span>
          ))}
        </div>
      </div>

      {/* Passenger canvas editor */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Canvas {columns}×{grid.length}
          </span>
          <div className="flex items-center gap-1 text-[10px]">
            <span className="text-slate-400">Cols</span>
            <button onClick={() => resizeColumns(-1)} className="px-1.5 rounded bg-white border border-slate-200 font-bold">-</button>
            <button onClick={() => resizeColumns(1)} className="px-1.5 rounded bg-white border border-slate-200 font-bold">+</button>
            <span className="text-slate-400 ml-1">Rows</span>
            <button onClick={() => resizeRows(-1)} className="px-1.5 rounded bg-white border border-slate-200 font-bold">-</button>
            <button onClick={() => resizeRows(1)} className="px-1.5 rounded bg-white border border-slate-200 font-bold">+</button>
          </div>
        </div>
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-1.5 flex justify-center overflow-x-auto">
          <div
            className="grid gap-px"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, columns)}, ${cellPx}px)` }}
            onContextMenu={(e) => e.preventDefault()}
          >
            {grid.map((row, r) =>
              row.map((c, col) => (
                <button
                  key={`${r}-${col}`}
                  onMouseDown={(e) => paintCell(r, col, e.button === 2 || e.shiftKey)}
                  className="rounded-full border border-black/5 hover:ring-2 hover:ring-slate-400"
                  style={{
                    width: cellPx,
                    height: cellPx,
                    background: c >= 0 ? getColorHex(c) : 'transparent',
                    borderStyle: c >= 0 ? 'solid' : 'dashed',
                  }}
                  title={`Row ${r + 1}, col ${col + 1}`}
                />
              ))
            )}
          </div>
        </div>
        <div className="h-1.5 mt-1 rounded-full bg-slate-400" title="Rail (front of each column)" />
        <p className="text-[9px] text-slate-400 mt-1 leading-tight">
          Click paints the active color, right-click (or Shift) empties a seat. The bottom row is next to the rail.
        </p>
        <div className="flex gap-1 mt-1.5">
          <button
            onClick={compact}
            className="flex-1 flex items-center justify-center gap-1 text-[10px] font-bold py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50"
            title="Drop passengers down their columns, removing gaps"
          >
            <Eraser className="w-3 h-3" /> Drop gaps
          </button>
          {!isAuto && (
            <button
              onClick={() => onChangePassengers(undefined)}
              className="flex-1 text-[10px] font-bold py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600"
              title="Remove saved passenger data and use an automatic layout"
            >
              Use auto layout
            </button>
          )}
        </div>
      </div>

      {/* Generator */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 space-y-1.5">
        <div className="flex items-center gap-1">
          {(['rows', 'mixed', 'columns'] as PassengerPattern[]).map((p) => (
            <button
              key={p}
              onClick={() => setPattern(p)}
              className={`flex-1 text-[10px] font-bold py-1 rounded-lg border ${
                pattern === p ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
              title={
                p === 'rows'
                  ? 'Row by row from the rail, in a clearing order'
                  : p === 'mixed'
                    ? 'Row by row with nearby passengers shuffled'
                    : 'Each train fills tall single-color columns'
              }
            >
              {p === 'rows' ? 'Rows' : p === 'mixed' ? 'Mixed' : 'Columns'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-500">Cols</span>
          <input
            type="number"
            min={0}
            max={16}
            value={genColumns}
            onChange={(e) => setGenColumns(Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="w-10 text-center text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg"
            title="0 = automatic"
          />
          <button
            onClick={generate}
            className="flex-1 flex items-center justify-center gap-1 text-[11px] font-bold py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Wand2 className="w-3.5 h-3.5" /> Generate passengers
          </button>
        </div>
      </div>
    </div>
  );
};
