import React from 'react';
import { Arrow, EditorTool, GridSize, Level, SelectionArea, StyleProfile } from '../types';
import { COLOR_TYPES, getColorId, getColorHex } from '../constants/colors';
import {
  Pencil,
  MousePointer,
  Trash2,
  Copy,
  FlipHorizontal,
  Eye,
  EyeOff,
  Grid,
  RotateCcw,
  Undo,
  Redo,
  Check,
  Palette,
  Wrench,
  Hash,
  ArrowLeftRight,
  Link2,
  Unlink2,
  Layers,
  Sparkles,
} from 'lucide-react';

interface RightToolPanelProps {
  tool: EditorTool;
  onSelectTool: (t: EditorTool) => void;
  activeColorId: number;
  onSelectColorId: (id: number) => void;
  selectedArrow: Arrow | null;
  onReverseArrow: () => void;
  onDuplicateArrow: () => void;
  onDeleteArrow: () => void;
  gridSize: GridSize;
  onChangeGridSize: (size: GridSize) => void;
  showRays: boolean;
  onToggleRays: () => void;
  showCoords: boolean;
  onToggleCoords: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onClearBoard: () => void;
  arrowCount: number;
  allArrows: Arrow[];
  onToggleDoubleHeaded: () => void;
  onLinkArrow: (targetArrowId: string | null) => void;
  onChangeLayer: (delta: number, isAbsolute?: boolean) => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  prebuildAreas?: SelectionArea[];
  prebuildArea?: SelectionArea | null;
  onRemovePrebuildArea?: (idOrIndex: string | number) => void;
  onClearPrebuildArea?: () => void;
  onClearPrebuildAreas?: () => void;
  onTriggerPrebuild?: () => void;
  allLevels?: Level[];
  currentLevelIndex?: number;
  referenceLevelId?: string;
  onSelectReferenceLevelId?: (id: string) => void;
  styleProfile?: StyleProfile | null;
  linkingSourceArrowId?: string | null;
  onStartLinking?: (sourceArrowId: string) => void;
  onCancelLinking?: () => void;
  passengerPanel?: React.ReactNode;
}

export const RightToolPanel: React.FC<RightToolPanelProps> = ({
  tool,
  onSelectTool,
  activeColorId,
  onSelectColorId,
  selectedArrow,
  onReverseArrow,
  onDuplicateArrow,
  onDeleteArrow,
  gridSize,
  onChangeGridSize,
  showRays,
  onToggleRays,
  showCoords,
  onToggleCoords,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onClearBoard,
  arrowCount,
  allArrows,
  onToggleDoubleHeaded,
  onLinkArrow,
  onChangeLayer,
  onBringToFront,
  onSendToBack,
  prebuildAreas,
  prebuildArea,
  onRemovePrebuildArea,
  onClearPrebuildArea,
  onClearPrebuildAreas,
  onTriggerPrebuild,
  allLevels,
  currentLevelIndex,
  referenceLevelId,
  onSelectReferenceLevelId,
  styleProfile,
  linkingSourceArrowId,
  onStartLinking,
  onCancelLinking,
  passengerPanel,
}) => {
  const effectiveAreas = prebuildAreas || (prebuildArea ? [prebuildArea] : []);
  const totalAreaCells = effectiveAreas.reduce(
    (sum, a) => sum + (a.maxX - a.minX + 1) * (a.maxY - a.minY + 1),
    0
  );
  return (
    <aside className="w-72 sm:w-80 h-full bg-white border-l border-slate-200 flex flex-col shrink-0 z-20 shadow-xs select-none overflow-y-auto">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-blue-600" />
          <h3 className="font-bold text-slate-800 text-sm">Level Inspector</h3>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-25"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-25"
            title="Redo (Ctrl+Y)"
          >
            <Redo className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* Tool Mode Selection */}
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">
            Tool
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => onSelectTool('draw')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                tool === 'draw'
                  ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-400/20'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Draw (D)</span>
            </button>

            <button
              onClick={() => onSelectTool('select')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                tool === 'select'
                  ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-400/20'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>Select (S)</span>
            </button>

            <button
              onClick={() => onSelectTool('prebuild')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                tool === 'prebuild'
                  ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-400/20'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Prebuild (B)</span>
            </button>
          </div>
        </div>

        {/* Prebuild Mode Card */}
        {tool === 'prebuild' && (
          <div className="p-3.5 bg-gradient-to-b from-indigo-50/90 to-purple-50/60 border border-indigo-200/80 rounded-2xl space-y-3 shadow-xs animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-indigo-200/60">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Prebuild Area Fill</span>
              </div>
              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded-full">
                Procedural
              </span>
            </div>

            {/* Reference Style Level Selector */}
            <div>
              <label className="text-[11px] font-bold text-indigo-950 block mb-1">
                Source Style Reference:
              </label>
              {allLevels && allLevels.length > 0 && onSelectReferenceLevelId ? (
                <select
                  value={referenceLevelId}
                  onChange={(e) => onSelectReferenceLevelId(e.target.value)}
                  className="w-full text-xs font-semibold bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-400 cursor-pointer"
                >
                  {allLevels.map((lvl, idx) => {
                    const isPrev =
                      currentLevelIndex !== undefined && idx === currentLevelIndex - 1;
                    return (
                      <option key={lvl.id} value={lvl.id}>
                        {isPrev ? `★ Previous: ${lvl.name}` : lvl.name}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <div className="text-xs text-slate-600 bg-white p-2 rounded-xl border border-indigo-100">
                  {styleProfile?.sourceLevelName || 'Previous Level'}
                </div>
              )}
            </div>

            {/* Style Profile Details */}
            {styleProfile && (
              <div className="bg-white/90 p-2.5 rounded-xl border border-indigo-100 text-[11px] space-y-1.5 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                  Analyzed Design Style
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate-600">
                  <div>
                    <span className="text-slate-400">Avg Length: </span>
                    <b className="text-slate-800">{styleProfile.avgLength} cells</b>
                  </div>
                  <div>
                    <span className="text-slate-400">Total Arrows: </span>
                    <b className="text-slate-800">{styleProfile.arrowCount}</b>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1 border-t border-indigo-50 text-[10px]">
                  <span className="text-slate-400">Complexity:</span>
                  <span className="font-semibold text-slate-700">
                    {Math.round(styleProfile.turnComplexity.straightRatio * 100)}% Straight •{' '}
                    {Math.round(styleProfile.turnComplexity.singleTurnRatio * 100)}% L-Hook •{' '}
                    {Math.round(styleProfile.turnComplexity.multiTurnRatio * 100)}% Winding
                  </span>
                </div>

                {/* Color swatches */}
                {styleProfile.colorPalette.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-slate-400 text-[10px]">Colors:</span>
                    <div className="flex items-center gap-1">
                      {styleProfile.colorPalette.map((cid) => (
                        <div
                          key={cid}
                          className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-2xs"
                          style={{ backgroundColor: getColorHex(cid) }}
                          title={`Color ${cid}`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Selection Area Status & Fill CTA */}
            <div className="p-2.5 bg-white/90 rounded-xl border border-indigo-100 shadow-2xs">
              {effectiveAreas.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                      <span>Marked Areas:</span>
                      <span className="bg-indigo-100 text-indigo-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                        {effectiveAreas.length}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200/60">
                      {totalAreaCells} total cells
                    </span>
                  </div>

                  {/* List of individual marked areas */}
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {effectiveAreas.map((area, idx) => {
                      const w = area.maxX - area.minX + 1;
                      const h = area.maxY - area.minY + 1;
                      const cells = w * h;
                      return (
                        <div
                          key={area.id || idx}
                          className="flex items-center justify-between px-2 py-1.5 bg-slate-50 hover:bg-slate-100/80 rounded-lg border border-slate-200/60 text-xs transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-mono font-bold text-slate-700 text-[11px]">
                              {w} × {h}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              ({cells} cells)
                            </span>
                          </div>
                          {onRemovePrebuildArea && (
                            <button
                              onClick={() => onRemovePrebuildArea(area.id || idx)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                              title={`Remove Area #${idx + 1}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[10px] text-slate-400 italic">
                    Drag more areas on canvas to add to the list
                  </p>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      onClick={onTriggerPrebuild}
                      className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98"
                    >
                      <Sparkles className="w-3.5 h-3.5 fill-current" />
                      <span>
                        Fill {effectiveAreas.length > 1 ? `All ${effectiveAreas.length} Areas` : 'Area'} with Style
                      </span>
                    </button>
                    {(onClearPrebuildAreas || onClearPrebuildArea) && (
                      <button
                        onClick={() => {
                          if (onClearPrebuildAreas) onClearPrebuildAreas();
                          else if (onClearPrebuildArea) onClearPrebuildArea();
                        }}
                        className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors cursor-pointer"
                        title="Clear All Marked Areas"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-2.5 text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-indigo-950">Drag on canvas to mark areas</p>
                  <p className="text-[10px] text-slate-400">
                    Click & drag across grid dots to select multiple bounding boxes to fill
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 8 Colors Selection */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-400" />
              Colors (8 Types)
            </label>
            <span className="text-[11px] text-slate-400 font-mono">ID: {activeColorId}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {COLOR_TYPES.map((c) => {
              const isSelected = activeColorId === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => onSelectColorId(c.id)}
                  className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-xs bg-blue-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
                  }`}
                >
                  <div
                    className="w-5 h-5 rounded-lg flex items-center justify-center shrink-0 shadow-2xs relative"
                    style={{ backgroundColor: c.hex }}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                  </div>
                  <div className="flex-1 min-w-0 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 truncate">{c.name}</span>
                    <span className="text-[10px] font-mono text-slate-400 font-semibold px-1 rounded bg-slate-100">
                      {c.id}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Arrow Properties */}
        {selectedArrow && (
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-200/60">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1">
                <Hash className="w-3.5 h-3.5 text-amber-600" />
                {selectedArrow.id}
              </span>
              <span className="text-[10px] font-mono text-amber-700">
                {selectedArrow.points.length} points
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={onReverseArrow}
                className="flex flex-col items-center justify-center gap-1 py-1.5 px-2 bg-white hover:bg-amber-100 text-amber-800 rounded-xl text-[11px] font-semibold border border-amber-200 transition-colors shadow-2xs"
                title="Reverse Direction"
              >
                <FlipHorizontal className="w-3.5 h-3.5 text-amber-600" />
                <span>Flip</span>
              </button>

              <button
                onClick={onDuplicateArrow}
                className="flex flex-col items-center justify-center gap-1 py-1.5 px-2 bg-white hover:bg-amber-100 text-amber-800 rounded-xl text-[11px] font-semibold border border-amber-200 transition-colors shadow-2xs"
                title="Duplicate Arrow"
              >
                <Copy className="w-3.5 h-3.5 text-amber-600" />
                <span>Duplicate</span>
              </button>

              <button
                onClick={onDeleteArrow}
                className="flex flex-col items-center justify-center gap-1 py-1.5 px-2 bg-white hover:bg-rose-100 text-rose-700 rounded-xl text-[11px] font-semibold border border-rose-200 transition-colors shadow-2xs"
                title="Delete Arrow"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Delete</span>
              </button>
            </div>

            {/* Element 1: Two-Headed Toggle */}
            <div className="mt-2.5 pt-2 border-t border-amber-200/60">
              <button
                onClick={onToggleDoubleHeaded}
                className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-all ${
                  selectedArrow.isDoubleHeaded
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Two-Headed Arrow</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/10">
                  {selectedArrow.isDoubleHeaded ? 'ACTIVE' : 'OFF'}
                </span>
              </button>
            </div>

            {/* Element 2: Linked Arrows */}
            <div className="mt-2.5 pt-2 border-t border-amber-200/60 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
                <span className="flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-amber-700" />
                  <span>Linked Arrows</span>
                </span>
                {selectedArrow.linkedGroupId ? (
                  <button
                    onClick={() => onLinkArrow(null)}
                    className="text-[10px] text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-0.5 font-bold cursor-pointer"
                    title="Unlink this arrow"
                  >
                    <Unlink2 className="w-3 h-3" />
                    Unlink
                  </button>
                ) : (
                  <span className="text-[10px] text-amber-600/70 font-normal">Independent</span>
                )}
              </div>

              {linkingSourceArrowId === selectedArrow.id ? (
                <div className="p-2.5 bg-amber-100/90 border border-amber-400/80 rounded-xl space-y-2 animate-pulse">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-950">
                    <span className="flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-amber-700 animate-spin" />
                      <span>Pick Target Arrow...</span>
                    </span>
                    <button
                      onClick={onCancelLinking}
                      className="text-[10px] font-bold text-slate-700 bg-white hover:bg-slate-100 px-2 py-0.5 rounded-lg border border-amber-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-amber-900">
                    Click any arrow on canvas to link it with this arrow (or press Esc to cancel).
                  </p>
                </div>
              ) : selectedArrow.linkedGroupId ? (
                <div className="space-y-1.5">
                  <div className="text-[10px] text-amber-800 font-semibold">Linked with:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {allArrows
                      .filter((a) => a.linkedGroupId === selectedArrow.linkedGroupId && a.id !== selectedArrow.id)
                      .map((partner) => {
                        const pColor = COLOR_TYPES.find((c) => c.id === partner.color)?.name || 'Arrow';
                        return (
                          <span
                            key={partner.id}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-mono font-bold bg-white border border-amber-300 text-amber-950 shadow-xs"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: getColorHex(partner.color) }}
                            />
                            <span>{partner.id}</span>
                            <span className="text-[10px] text-slate-500 font-normal">({pColor})</span>
                          </span>
                        );
                      })}
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      onClick={() => onStartLinking?.(selectedArrow.id)}
                      className="flex-1 py-1.5 px-2 bg-white hover:bg-amber-50 active:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all"
                      title="Link with additional arrow"
                    >
                      <Link2 className="w-3.5 h-3.5 text-amber-700" />
                      <span>Link another arrow...</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <button
                    onClick={() => onStartLinking?.(selectedArrow.id)}
                    className="w-full py-2 px-3 bg-white hover:bg-amber-50 active:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl font-bold text-xs shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Link2 className="w-4 h-4 text-amber-600" />
                    <span>Select Arrow to Link...</span>
                  </button>
                  <p className="text-[10px] text-amber-700/80 text-center font-medium">
                    Click button then pick any arrow on canvas
                  </p>
                </div>
              )}
            </div>

            {/* Element 3: Layer Order (Overlaps) */}
            <div className="mt-2.5 pt-2 border-t border-amber-200/60">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-900 mb-1.5">
                <span className="flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-amber-700" />
                  <span>Layer (Overlaps)</span>
                </span>
                <span className="text-[10px] font-mono bg-amber-200/70 px-1.5 py-0.5 rounded text-amber-950 font-bold">
                  Layer {selectedArrow.layer ?? 0}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                <button
                  onClick={onBringToFront}
                  className="py-1 px-1 text-[10px] font-bold bg-white hover:bg-amber-100 text-amber-900 rounded-lg border border-amber-200 text-center transition-colors"
                  title="Bring to Front (Highest Layer)"
                >
                  Front
                </button>
                <button
                  onClick={() => onChangeLayer(1)}
                  className="py-1 px-1 text-[10px] font-bold bg-white hover:bg-amber-100 text-amber-900 rounded-lg border border-amber-200 text-center transition-colors"
                  title="Layer Up"
                >
                  +1
                </button>
                <button
                  onClick={() => onChangeLayer(-1)}
                  className="py-1 px-1 text-[10px] font-bold bg-white hover:bg-amber-100 text-amber-900 rounded-lg border border-amber-200 text-center transition-colors"
                  title="Layer Down"
                >
                  -1
                </button>
                <button
                  onClick={onSendToBack}
                  className="py-1 px-1 text-[10px] font-bold bg-white hover:bg-amber-100 text-amber-900 rounded-lg border border-amber-200 text-center transition-colors"
                  title="Send to Back (Lowest Layer)"
                >
                  Back
                </button>
              </div>
              <p className="text-[9px] text-amber-700/80 mt-1 leading-tight">
                Top arrows must be cleared first before bottom arrows are unlocked.
              </p>
            </div>
          </div>
        )}

        {/* Passenger canvas, rail slots and train capacity */}
        {passengerPanel}

        {/* Grid Size Configuration: Manual X and Y inputs */}
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
            <Grid className="w-3.5 h-3.5 text-slate-400" />
            Grid Size (X & Y)
          </label>

          {/* Width (X) and Height (Y) inputs */}
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Width (X / Cols)
              </span>
              <div className="flex items-center justify-between mt-1">
                <button
                  onClick={() => onChangeGridSize({ ...gridSize, width: Math.max(3, gridSize.width - 1) })}
                  className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 flex items-center justify-center text-xs active:scale-95"
                >
                  -
                </button>
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={gridSize.width}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val) && val >= 3 && val <= 30) {
                      onChangeGridSize({ ...gridSize, width: val });
                    }
                  }}
                  className="w-12 text-center font-bold text-sm bg-transparent outline-none text-slate-800"
                />
                <button
                  onClick={() => onChangeGridSize({ ...gridSize, width: Math.min(30, gridSize.width + 1) })}
                  className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 flex items-center justify-center text-xs active:scale-95"
                >
                  +
                </button>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Height (Y / Rows)
              </span>
              <div className="flex items-center justify-between mt-1">
                <button
                  onClick={() => onChangeGridSize({ ...gridSize, height: Math.max(3, gridSize.height - 1) })}
                  className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 flex items-center justify-center text-xs active:scale-95"
                >
                  -
                </button>
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={gridSize.height}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val) && val >= 3 && val <= 30) {
                      onChangeGridSize({ ...gridSize, height: val });
                    }
                  }}
                  className="w-12 text-center font-bold text-sm bg-transparent outline-none text-slate-800"
                />
                <button
                  onClick={() => onChangeGridSize({ ...gridSize, height: Math.min(30, gridSize.height + 1) })}
                  className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 flex items-center justify-center text-xs active:scale-95"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap gap-1">
            {[
              { label: '6×5', w: 6, h: 5 },
              { label: '7×5', w: 7, h: 5 },
              { label: '8×6', w: 8, h: 6 },
              { label: '9×6', w: 9, h: 6 },
              { label: '9×7', w: 9, h: 7 },
              { label: '8×8', w: 8, h: 8 },
            ].map((preset) => (
              <button
                key={preset.label}
                onClick={() => onChangeGridSize({ width: preset.w, height: preset.h })}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-all ${
                  gridSize.width === preset.w && gridSize.height === preset.h
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* View Toggles & Helpers */}
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">
            Display Options
          </label>
          <div className="space-y-2">
            <button
              onClick={onToggleRays}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                showRays
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {showRays ? <Eye className="w-4 h-4 text-indigo-600" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                <span>Escape Trajectories</span>
              </div>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  showRays ? 'bg-indigo-200/60 text-indigo-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {showRays ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              onClick={onToggleCoords}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                showCoords
                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-slate-400" />
                <span>Coordinate Labels</span>
              </div>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  showCoords ? 'bg-blue-200/60 text-blue-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {showCoords ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Clear Board Action */}
        <div className="pt-2 border-t border-slate-100">
          <button
            onClick={onClearBoard}
            disabled={arrowCount === 0}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-100/70 text-rose-700 text-xs font-bold transition-all disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
            <span>Clear Board Canvas</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
