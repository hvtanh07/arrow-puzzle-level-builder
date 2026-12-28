import React, { useEffect, useMemo, useState } from 'react';
import { Level } from '../types';
import { PREMADE_LEVELS } from '../data/premadeLevels';
import { PlayTestView } from '../components/PlayTestView';
import { getColorHex } from '../constants/colors';
import { getEffectivePassengerGrid } from '../utils/passengers';
import { Check, Lock, Play, TrainFront } from 'lucide-react';

// Standalone playtest demo: a level list in front of the builder's Play Test view.
// Progress is kept in this browser only.

const STORE_KEY = 'tj_demo_cleared_v1';

type Element = 'Overlap' | 'Dual-Head' | 'Linked';

function cellsOf(points: { x: number; y: number }[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let x = a.x;
    let y = a.y;
    if (i === 0) out.push(`${x},${y}`);
    while (x !== b.x || y !== b.y) {
      x += dx;
      y += dy;
      out.push(`${x},${y}`);
    }
  }
  if (points.length === 1) out.push(`${points[0].x},${points[0].y}`);
  return out;
}

function levelElements(level: Level): Element[] {
  const els: Element[] = [];
  const seen = new Set<string>();
  let overlap = false;
  for (const a of level.arrows) {
    for (const c of new Set(cellsOf(a.points))) {
      if (seen.has(c)) overlap = true;
      seen.add(c);
    }
  }
  if (overlap) els.push('Overlap');
  if (level.arrows.some((a) => a.isDoubleHeaded)) els.push('Dual-Head');
  if (level.arrows.some((a) => a.linkedGroupId)) els.push('Linked');
  return els;
}

function levelStats(level: Level) {
  const { grid } = getEffectivePassengerGrid(level);
  const colors = new Set<number>();
  let passengers = 0;
  for (const row of grid) for (const v of row) if (v >= 0) { passengers++; colors.add(v); }
  return { trains: level.arrows.length, passengers, colors: [...colors] };
}

function loadCleared(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveCleared(ids: string[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(ids));
  } catch {
    /* storage may be unavailable */
  }
}

// #level-N opens the N-th level of the list
function hashIndex(count: number): number | null {
  const m = location.hash.match(/^#level-(\d+)$/);
  const i = m ? Number(m[1]) - 1 : -1;
  return i >= 0 && i < count ? i : null;
}

const levelNumber = (l: Level, i: number) => {
  const m = l.name.match(/Level\s*(\d+)/i);
  return m ? m[1] : String(i + 1);
};
const levelTitle = (l: Level) => (l.name.includes(':') ? l.name.split(':').slice(1).join(':').trim() : '');

const ELEMENT_STYLE: Record<Element, string> = {
  Overlap: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
  'Dual-Head': 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  Linked: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
};

export const DemoApp: React.FC = () => {
  const levels = PREMADE_LEVELS;
  const [current, setCurrent] = useState<number | null>(() => {
    return hashIndex(levels.length);
  });
  const [cleared, setCleared] = useState<string[]>(loadCleared);
  const [unlockAll, setUnlockAll] = useState(true);

  const meta = useMemo(() => levels.map((l) => ({ els: levelElements(l), ...levelStats(l) })), [levels]);
  // First level where each element appears, for the "new" marker
  const firstOf = useMemo(() => {
    const f: Partial<Record<Element, number>> = {};
    meta.forEach((m, i) => m.els.forEach((e) => { if (f[e] === undefined) f[e] = i; }));
    return f;
  }, [meta]);

  useEffect(() => {
    const onHash = () => {
      setCurrent(hashIndex(levels.length));
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [levels]);

  const open = (i: number | null) => {
    setCurrent(i);
    const h = i === null ? '' : `#level-${i + 1}`;
    if (location.hash !== h) history.replaceState(null, '', h || location.pathname + location.search);
  };

  const markCleared = (id: string) => {
    setCleared((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveCleared(next);
      return next;
    });
  };

  if (current !== null) {
    const level = levels[current];
    return (
      <div className="h-screen">
        <PlayTestView
          key={level.id}
          level={level}
          backLabel="Level list"
          onBackToEditor={() => open(null)}
          hasNextLevel={current < levels.length - 1}
          onNextLevel={() => { markCleared(level.id); open(current + 1); }}
          onWin={() => markCleared(level.id)}
        />
      </div>
    );
  }

  const firstLocked = levels.findIndex((l) => !cleared.includes(l.id));

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="bg-slate-800 border-b border-slate-700">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg">
              <TrainFront className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Train Journey playtest</h1>
              <p className="text-sm text-slate-400">
                {levels.length} levels · {cleared.length} cleared in this browser
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none px-3 py-2 rounded-xl bg-slate-700">
              <input
                id="unlock-all"
                type="checkbox"
                className="w-4 h-4 accent-blue-500"
                checked={unlockAll}
                onChange={(e) => setUnlockAll(e.target.checked)}
              />
              Unlock all levels
            </label>
            {cleared.length > 0 && (
              <button
                onClick={() => { setCleared([]); saveCleared([]); }}
                className="text-sm px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300"
              >
                Reset progress
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <p className="text-sm text-slate-400 mb-5 max-w-3xl">
          Tap a train to send it out of the yard. It joins the rail and picks up passengers of its colour from the
          bottom row, then leaves when full. The rail holds a limited number of trains: if it fills up and nobody can
          board, the level is stuck. Overlap trains start at level {firstOf.Overlap !== undefined ? levelNumber(levels[firstOf.Overlap], firstOf.Overlap) : '–'},
          Dual-Head at {firstOf['Dual-Head'] !== undefined ? levelNumber(levels[firstOf['Dual-Head']], firstOf['Dual-Head']) : '–'},
          Linked at {firstOf.Linked !== undefined ? levelNumber(levels[firstOf.Linked], firstOf.Linked) : '–'}.
        </p>

        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,160px),1fr))]">
          {levels.map((l, i) => {
            const m = meta[i];
            const done = cleared.includes(l.id);
            const locked = !unlockAll && firstLocked !== -1 && i > firstLocked;
            return (
              <button
                key={l.id}
                disabled={locked}
                onClick={() => open(i)}
                className={`group text-left rounded-2xl p-4 border transition-all ${
                  locked
                    ? 'bg-slate-800/40 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-slate-800 border-slate-700 hover:border-blue-500 hover:bg-slate-750 active:scale-[0.98]'
                } focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-3xl font-bold leading-none">{levelNumber(l, i)}</div>
                    <div className="text-sm text-slate-300 mt-1 leading-snug">{levelTitle(l)}</div>
                  </div>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      done ? 'bg-emerald-500 text-white' : locked ? 'bg-slate-700' : 'bg-blue-600 text-white opacity-80 group-hover:opacity-100'
                    }`}
                  >
                    {done ? <Check className="w-4 h-4" /> : locked ? <Lock className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-xs text-slate-400">
                  <span>{l.gridSize.width}×{l.gridSize.height}</span>
                  <span>{m.trains} trains</span>
                  <span>{m.passengers} passengers</span>
                </div>
                <div className="flex items-center gap-1 mt-2">
                  {m.colors.map((c) => (
                    <span key={c} className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: getColorHex(c) }} />
                  ))}
                </div>
                {m.els.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-3">
                    {m.els.map((e) => (
                      <span key={e} className={`text-[11px] px-2 py-0.5 rounded-full border ${ELEMENT_STYLE[e]}`}>
                        {e}
                        {firstOf[e] === i ? ' · new' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
};
