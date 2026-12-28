import React from 'react';
import { getColorHex } from '../constants/colors';
import {
  CANVAS_BOTTOM,
  CANVAS_TOP,
  CANVAS_X0,
  CANVAS_X1,
  CAR,
  EXIT_SPUR_PATH,
  FLY_TIME,
  FORK_X,
  RAIL_Y,
  RailSim,
  SCENE_H,
  SCENE_W,
  SPUR_X,
  carPositions,
  columnX,
  headPosition,
  passengerSize,
  passengerY,
} from '../utils/railSim';

interface RailSceneProps {
  sim: RailSim;
}

const darken = (hex: string, amount = 0.25) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.round(((n >> 16) & 255) * (1 - amount));
  const g = Math.round(((n >> 8) & 255) * (1 - amount));
  const b = Math.round((n & 255) * (1 - amount));
  return `rgb(${r},${g},${b})`;
};

/** Passenger canvas + rail with the token trains (pure view of the simulation). */
export const RailScene: React.FC<RailSceneProps> = ({ sim }) => {
  const size = passengerSize(sim);
  const sleepers: number[] = [];
  for (let x = 4; x < SCENE_W; x += 14) sleepers.push(x);

  return (
    <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} className="w-full block select-none" style={{ overflow: 'hidden' }}>
      <defs>
        <clipPath id="passenger-canvas-clip">
          <rect x={CANVAS_X0 - 6} y={CANVAS_TOP} width={CANVAS_X1 - CANVAS_X0 + 12} height={CANVAS_BOTTOM - CANVAS_TOP} rx={14} />
        </clipPath>
      </defs>

      {/* Ground */}
      <rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="#f6d9a8" />

      {/* Passenger canvas */}
      <rect
        x={CANVAS_X0 - 6}
        y={CANVAS_TOP}
        width={CANVAS_X1 - CANVAS_X0 + 12}
        height={CANVAS_BOTTOM - CANVAS_TOP}
        rx={14}
        fill="#fdeee4"
        stroke="#f3cdb5"
        strokeWidth={2}
      />
      <g clipPath="url(#passenger-canvas-clip)">
        {sim.columns.map((q, c) =>
          q.map((p, k) => {
            const x = columnX(sim, c);
            const y = passengerY(sim, p.row);
            const hex = getColorHex(p.color);
            return (
              <g
                key={p.id}
                style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform 160ms ease-out' }}
              >
                {/* one passenger = one pixel of the picture */}
                <rect
                  x={-size * 0.46}
                  y={-size * 0.46}
                  width={size * 0.92}
                  height={size * 0.92}
                  rx={size * 0.18}
                  fill={hex}
                  stroke={size >= 8 ? darken(hex) : 'none'}
                  strokeWidth={size >= 8 ? 0.8 : 0}
                />
                {size >= 14 && (
                  <>
                    <circle cx={-size * 0.16} cy={-size * 0.08} r={size * 0.07} fill={darken(hex, 0.55)} />
                    <circle cx={size * 0.16} cy={-size * 0.08} r={size * 0.07} fill={darken(hex, 0.55)} />
                  </>
                )}
              </g>
            );
          })
        )}
      </g>

      {/* Exit branch */}
      <path d={EXIT_SPUR_PATH} fill="none" stroke="#8b6b4a" strokeWidth={9} strokeLinecap="round" />
      <path d={EXIT_SPUR_PATH} fill="none" stroke="#cbd5e1" strokeWidth={5} strokeDasharray="2 5" />
      <text x={SPUR_X + 9} y={RAIL_Y - 36} fontSize={8} fontWeight={800} fill="#7c5a3a" transform={`rotate(-90 ${SPUR_X + 9} ${RAIL_Y - 36})`}>
        EXIT
      </text>

      {/* Main rail (loops off both edges) */}
      {sleepers.map((x) => (
        <rect key={x} x={x} y={RAIL_Y - 8} width={5} height={16} rx={1} fill="#8b6b4a" />
      ))}
      <line x1={0} y1={RAIL_Y - 5} x2={SCENE_W} y2={RAIL_Y - 5} stroke="#64748b" strokeWidth={2} />
      <line x1={0} y1={RAIL_Y + 5} x2={SCENE_W} y2={RAIL_Y + 5} stroke="#64748b" strokeWidth={2} />
      <circle cx={FORK_X} cy={RAIL_Y} r={2.5} fill="#f59e0b" />

      {/* Token trains: locomotive + 2 cars */}
      {sim.trains.map((t) => {
        const hex = getColorHex(t.color);
        const cars = carPositions(t);
        const head = cars[0];
        const scale = t.pulse > 0 ? 1.12 : 1;
        return (
          <g key={t.id}>
            {[...cars].reverse().map((p, i) => {
              const isHead = i === cars.length - 1;
              return (
                <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.angle}) scale(${isHead ? scale : 1})`}>
                  {isHead ? (
                    <path
                      d={`M ${-CAR / 2 + 1} -6 L ${CAR / 2 - 4} -6 Q ${CAR / 2 + 2} -6 ${CAR / 2 + 2} 0 Q ${CAR / 2 + 2} 6 ${CAR / 2 - 4} 6 L ${-CAR / 2 + 1} 6 Z`}
                      fill={hex}
                      stroke={darken(hex)}
                      strokeWidth={1.2}
                    />
                  ) : (
                    <rect x={-CAR / 2 + 1} y={-5.5} width={CAR - 2} height={11} rx={2.5} fill={hex} stroke={darken(hex)} strokeWidth={1.2} />
                  )}
                  {isHead && <rect x={-CAR / 2 + 3} y={-3.5} width={5} height={7} rx={1} fill="#ffffff" fillOpacity={0.75} />}
                </g>
              );
            })}
            {/* Counter on the locomotive */}
            <g transform={`translate(${head.x} ${head.y - 15})`}>
              <circle r={8} fill="#ffffff" stroke={hex} strokeWidth={2} />
              <text textAnchor="middle" dy={3.2} fontSize={t.remaining >= 10 ? 8 : 9.5} fontWeight={900} fill="#0f172a">
                {t.remaining}
              </text>
            </g>
          </g>
        );
      })}

      {/* Passengers flying into their train */}
      {sim.flyers.map((f) => {
        const train = sim.trains.find((t) => t.id === f.trainId);
        if (!train || f.t < 0) return null;
        const to = headPosition(train);
        const r = Math.min(1, f.t / FLY_TIME);
        const e = r * r;
        const x = f.fromX + (to.x - f.fromX) * e;
        const y = f.fromY + (to.y - f.fromY) * e;
        return <circle key={f.id} cx={x} cy={y} r={size * 0.3 * (1 - r * 0.5)} fill={getColorHex(f.color)} stroke="#fff" strokeWidth={1} />;
      })}
    </svg>
  );
};
