/**
 * The flat vehicle set used across the site. Side views face RIGHT (+x) unless `flip`:
 * front (headlight, long bonnet) on the right, back (tail light) on the left, the driver
 * behind the windscreen. Origin = the ground point under the car. ~280 units long.
 */

export type BodyStyle = 'sedan' | 'coupe' | 'suv' | 'hatch' | 'van' | 'pickup' | 'moto';
export interface CarSpec {
  body: BodyStyle;
  color: string;
  ev?: boolean;
}

const INK = '#16181D';
const GLASS = '#CFE0F2';

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`;
}

type Shape = {
  d: string; // body
  rear: string; // rear side glass
  front: string; // front door glass
  wheels: [number, number];
  r: number;
  base: number; // underside y (wheels sit just below)
  front_x: number;
  back_x: number;
  lampY: number;
  driver: [number, number];
  extra?: (dark: string) => React.ReactNode;
};

const SHAPES: Record<Exclude<BodyStyle, 'moto'>, Shape> = {
  sedan: {
    d: 'M-132 -22 L-132 -50 Q-132 -56 -124 -56 L-78 -56 L-50 -94 Q-46 -100 -38 -100 L22 -100 Q30 -100 35 -95 L72 -60 L128 -52 Q142 -50 142 -38 L142 -22 Q142 -12 132 -12 L-122 -12 Q-132 -12 -132 -22 Z',
    rear: 'M-72 -58 L-47 -92 L-12 -92 L-12 -58 Z',
    front: 'M-4 -92 L20 -92 Q26 -92 30 -88 L62 -58 L-4 -58 Z',
    wheels: [-84, 92],
    r: 25,
    base: -12,
    front_x: 142,
    back_x: -132,
    lampY: -48,
    driver: [14, -74],
  },
  coupe: {
    d: 'M-134 -22 L-134 -48 Q-134 -54 -126 -54 L-92 -54 L-46 -86 Q-40 -90 -30 -90 L18 -90 Q26 -90 32 -85 L74 -56 L130 -50 Q144 -48 144 -36 L144 -22 Q144 -12 134 -12 L-124 -12 Q-134 -12 -134 -22 Z',
    rear: 'M-84 -56 L-44 -82 L-10 -82 L-10 -56 Z',
    front: 'M-2 -82 L16 -82 Q22 -82 28 -78 L62 -56 L-2 -56 Z',
    wheels: [-86, 94],
    r: 25,
    base: -12,
    front_x: 144,
    back_x: -134,
    lampY: -46,
    driver: [12, -68],
  },
  hatch: {
    d: 'M-120 -22 L-120 -70 Q-120 -98 -96 -100 L20 -100 Q28 -100 33 -95 L70 -60 L118 -52 Q130 -50 130 -38 L130 -22 Q130 -12 120 -12 L-110 -12 Q-120 -12 -120 -22 Z',
    rear: 'M-106 -60 L-104 -88 Q-102 -92 -96 -92 L-12 -92 L-12 -60 Z',
    front: 'M-4 -92 L20 -92 Q26 -92 30 -88 L62 -58 L-4 -58 Z',
    wheels: [-76, 84],
    r: 24,
    base: -12,
    front_x: 130,
    back_x: -120,
    lampY: -48,
    driver: [14, -74],
  },
  suv: {
    d: 'M-134 -26 L-134 -70 Q-134 -112 -108 -114 L30 -116 Q40 -116 46 -110 L80 -72 L130 -66 Q144 -64 144 -50 L144 -26 Q144 -16 134 -16 L-124 -16 Q-134 -16 -134 -26 Z',
    rear: 'M-120 -72 L-118 -100 Q-116 -106 -108 -106 L-10 -106 L-10 -72 Z',
    front: 'M-2 -106 L30 -106 Q38 -106 42 -100 L70 -72 L-2 -72 Z',
    wheels: [-86, 94],
    r: 28,
    base: -16,
    front_x: 144,
    back_x: -134,
    lampY: -62,
    driver: [18, -88],
    extra: (dark) => <rect x="-110" y="-124" width="120" height="6" rx="3" fill={dark} />,
  },
  van: {
    d: 'M-136 -24 L-136 -118 Q-136 -128 -126 -128 L60 -128 Q72 -128 78 -118 L104 -72 L132 -66 Q144 -64 144 -50 L144 -24 Q144 -14 134 -14 L-126 -14 Q-136 -14 -136 -24 Z',
    rear: 'M-122 -112 L-40 -112 L-40 -78 L-122 -78 Z',
    front: 'M-28 -112 L58 -112 Q66 -112 70 -104 L92 -74 L-28 -74 Z',
    wheels: [-92, 96],
    r: 26,
    base: -14,
    front_x: 144,
    back_x: -136,
    lampY: -60,
    driver: [30, -92],
    extra: (dark) => <path d="M-34 -112 L-34 -20" stroke={dark} strokeWidth="3" />,
  },
  pickup: {
    d: 'M-136 -22 L-136 -64 L-30 -64 L-30 -96 Q-30 -102 -22 -102 L26 -102 Q34 -102 39 -97 L74 -64 L130 -56 Q144 -54 144 -42 L144 -22 Q144 -12 134 -12 L-126 -12 Q-136 -12 -136 -22 Z',
    rear: 'M-22 -94 L-8 -94 L-8 -66 L-22 -66 Z',
    front: 'M0 -94 L24 -94 Q30 -94 34 -90 L64 -66 L0 -66 Z',
    wheels: [-88, 94],
    r: 25,
    base: -12,
    front_x: 144,
    back_x: -136,
    lampY: -50,
    driver: [16, -78],
    extra: (dark) => <rect x="-132" y="-70" width="98" height="6" rx="3" fill={dark} />,
  },
};

function Wheel({ x, y, r, cls }: { x: number; y: number; r: number; cls?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={INK} />
      <g className={cls}>
        <circle r={r * 0.52} fill="#C9CED8" />
        <circle r={r * 0.16} fill={INK} opacity="0.6" />
        {[0, 72, 144, 216, 288].map((a) => (
          <rect key={a} x={-r * 0.065} y={-r * 0.48} width={r * 0.13} height={r * 0.32} rx="1.5" fill={INK} opacity="0.45" transform={`rotate(${a})`} />
        ))}
      </g>
    </g>
  );
}

/** A motorbike with its rider, facing right. */
function Moto({ id, color, driver }: { id: string; color: string; driver?: boolean }) {
  return (
    <>
      <ellipse cx="0" cy="2" rx="96" ry="8" fill={INK} opacity="0.2" />
      <Wheel x={-62} y={-26} r={26} cls={`wh-${id}`} />
      <Wheel x={64} y={-26} r={26} cls={`wh-${id}`} />
      <path d="M-62 -26 L-20 -54 L30 -54 L64 -26" stroke={INK} strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M-40 -58 Q-30 -82 6 -80 L34 -76 Q46 -74 44 -62 L-30 -54 Z" fill={color} />
      <path d="M34 -76 L52 -98" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M60 -82 L74 -80 L72 -72 L58 -74 Z" fill="#FFF3C4" />
      {driver && (
        <g>
          <path d="M-10 -80 L6 -124 L28 -118 L18 -80 Z" fill="#2B2E35" />
          <circle cx="16" cy="-136" r="15" fill={color} />
          <path d="M18 -142 L32 -138 L30 -130 L18 -132 Z" fill={GLASS} />
          <path d="M20 -110 L44 -100" stroke="#2B2E35" strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
    </>
  );
}

/** Side-view car (any body style). `beam` adds a soft headlight cone. */
export function Car({ id, color, x = 0, y = 0, flip, driver, beam, body = 'sedan' }: { id: string; color: string; x?: number; y?: number; flip?: boolean; driver?: boolean; beam?: boolean; body?: BodyStyle }) {
  const dark = shade(color, -0.14);
  if (body === 'moto')
    return (
      <g id={id} transform={`translate(${x} ${y})`}>
        <g className={`${id}-flip`} transform={flip ? 'scale(-1 1)' : 'scale(1 1)'}>
          <Moto id={id} color={color} driver={driver} />
        </g>
      </g>
    );
  const s = SHAPES[body];
  return (
    <g id={id} transform={`translate(${x} ${y})`}>
      {/* body and wheels mirror together, so wheels always spin 'forward' with rotation += */}
      <g className={`${id}-flip`} transform={flip ? 'scale(-1 1)' : 'scale(1 1)'}>
        <ellipse cx="6" cy="2" rx="140" ry="9" fill={INK} opacity="0.2" />
        {/* exhaust puffs at the tail (animated by the story when pulling away) */}
        <g className={`${id}-puff`} opacity="0" transform={`translate(${s.back_x - 10} ${s.base - 8})`}>
          <circle cx="0" cy="0" r="9" fill="#D8D2C6" />
          <circle cx="-14" cy="-6" r="12" fill="#E4DFD5" />
          <circle cx="-30" cy="-2" r="8" fill="#EEEAE2" />
        </g>
        {/* body on its suspension: leans when braking/accelerating, wheels stay planted */}
        <g className={`${id}-lean`}>
        {beam && <path className={`${id}-beam`} d={`M${s.front_x - 2} ${s.lampY + 4} L${s.front_x + 108} ${s.lampY - 10} L${s.front_x + 108} ${s.lampY + 28} Z`} fill="#FFF3C4" opacity="0.22" />}
        <path d={s.d} fill={color} />
        <path d={`M${s.back_x} ${s.base - 18} L${s.front_x} ${s.base - 18} L${s.front_x} ${s.base - 10} Q${s.front_x} ${s.base} ${s.front_x - 10} ${s.base} L${s.back_x + 10} ${s.base} Q${s.back_x} ${s.base} ${s.back_x} ${s.base - 10} Z`} fill={dark} />
        {s.extra?.(dark)}
        <path d={s.rear} fill={GLASS} />
        <path d={s.front} fill={GLASS} />
        {driver && (
          <g>
            <circle cx={s.driver[0]} cy={s.driver[1]} r="11" fill="#8A5A3B" />
            <path d={`M${s.driver[0] - 11} ${s.driver[1] - 4} C${s.driver[0] - 11} ${s.driver[1] - 16} ${s.driver[0] + 11} ${s.driver[1] - 16} ${s.driver[0] + 11} ${s.driver[1] - 4} Z`} fill={INK} />
          </g>
        )}
        <rect x="-2" y={s.base - 38} width="14" height="4" rx="2" fill={dark} />
        <rect x={s.front_x - 14} y={s.lampY + 12} width="14" height="10" rx="3" fill={INK} opacity="0.55" />
        <path d={`M${s.front_x - 16} ${s.lampY} L${s.front_x - 1} ${s.lampY + 4} L${s.front_x - 1} ${s.lampY + 12} L${s.front_x - 18} ${s.lampY + 10} Z`} fill="#FFF3C4" />
        <rect x={s.back_x} y={s.lampY - 4} width="9" height="14" rx="3" fill="#E5402F" />
        </g>
        {[s.wheels[0], s.wheels[1]].map((wx) => (
          <Wheel key={wx} x={wx} y={11 - s.r} r={s.r} cls={`wh-${id}`} />
        ))}
      </g>
    </g>
  );
}

/** A car parked nose-in, seen from behind: tail lights, rear glass, plate. ~170 wide. */
export function RearCar({ id, color, x, y, scale = 0.86, plate = 'DHAKA' }: { id?: string; color: string; x: number; y: number; scale?: number; plate?: string }) {
  const dark = shade(color, -0.16);
  return (
    <g id={id} transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="92" ry="8" fill={INK} opacity="0.22" />
      <rect x="-76" y="-28" width="26" height="28" rx="6" fill={INK} />
      <rect x="50" y="-28" width="26" height="28" rx="6" fill={INK} />
      <rect x="-84" y="-84" width="168" height="64" rx="20" fill={color} />
      <rect x="-84" y="-42" width="168" height="22" rx="10" fill={dark} />
      <path d="M-60 -84 L-48 -124 Q-46 -130 -38 -130 L38 -130 Q46 -130 48 -124 L60 -84 Z" fill={color} />
      <path d="M-50 -88 L-40 -120 L40 -120 L50 -88 Z" fill={GLASS} />
      <rect x="-80" y="-74" width="26" height="12" rx="4" fill="#E5402F" />
      <rect x="54" y="-74" width="26" height="12" rx="4" fill="#E5402F" />
      <rect x="-24" y="-54" width="48" height="16" rx="3" fill="#FFFDF8" />
      <text x="0" y="-42" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="10" fontWeight="700" fill={INK}>
        {plate}
      </text>
    </g>
  );
}
