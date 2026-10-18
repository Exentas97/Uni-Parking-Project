/** Flat-illustration props for the explainer world. All origins are at the ground point. */

const INK = '#16181D';

export function Tree({ x, y = 680, s = 1, tone = '#7FA867' }: { x: number; y?: number; s?: number; tone?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-7" y="-90" width="14" height="90" rx="6" fill="#7A5A43" />
      <circle cx="0" cy="-120" r="52" fill={tone} />
      <circle cx="-34" cy="-96" r="34" fill={tone} />
      <circle cx="36" cy="-98" r="36" fill={tone} />
      <circle cx="-14" cy="-138" r="22" fill="#FFFFFF" opacity="0.12" />
    </g>
  );
}

export function Lamp({ x, y = 680 }: { x: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-4" y="-170" width="8" height="170" fill={INK} />
      <path d="M0 -170 C0 -186 14 -190 30 -190 L44 -190" stroke={INK} strokeWidth="8" fill="none" strokeLinecap="round" />
      <ellipse cx="46" cy="-184" rx="16" ry="8" fill={INK} />
      <path d="M32 -180 L60 -180 L84 -100 L8 -100 Z" fill="#FFE8A3" opacity="0.28" />
      <circle cx="46" cy="-180" r="6" fill="#FFE8A3" />
    </g>
  );
}

export function Person({ id, x, y = 680, shirt = '#5B8DEF', skin = '#8A5A3B', bag }: { id?: string; x: number; y?: number; shirt?: string; skin?: string; bag?: boolean }) {
  return (
    <g id={id} transform={`translate(${x} ${y})`}>
      <g className="legs">
        <rect x="-9" y="-40" width="8" height="40" rx="4" fill={INK} />
        <rect x="2" y="-40" width="8" height="40" rx="4" fill={INK} />
      </g>
      <rect x="-14" y="-86" width="28" height="50" rx="12" fill={shirt} />
      <circle cx="0" cy="-100" r="13" fill={skin} />
      <path d="M-13 -104 C-12 -118 12 -118 13 -104 Z" fill={INK} />
      {bag && <rect x="12" y="-64" width="18" height="22" rx="4" fill="#E9B949" />}
    </g>
  );
}

/** A green CNG auto-rickshaw, Dhaka's signature three-wheeler. 170 wide. */
export function Cng({ id, x, y }: { id: string; x: number; y: number }) {
  return (
    <g id={id} transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="2" rx="88" ry="8" fill={INK} opacity="0.18" />
      <path d="M-80 -20 L-80 -108 C-80 -122 -70 -128 -56 -128 L40 -128 C60 -128 70 -118 74 -100 L84 -40 C86 -28 80 -20 70 -20 Z" fill="#3E9B5C" />
      <path d="M-66 -110 L-10 -110 L-10 -60 L-66 -60 Z M2 -110 L40 -110 C52 -110 58 -102 60 -90 L66 -60 L2 -60 Z" fill="#DCE7F5" />
      <rect x="-80" y="-50" width="160" height="10" fill="#2F7A48" />
      <path d="M-84 -128 L76 -128 L70 -140 L-78 -140 Z" fill="#2F7A48" />
      <rect x="72" y="-48" width="10" height="8" rx="3" fill="#FFF3C4" />
      {[-52, 58].map((wx) => (
        <g key={wx} transform={`translate(${wx} -12)`}>
          <circle r="20" fill={INK} />
          <g className={`wh-${id}`}>
            <circle r="9" fill="#C9CED8" />
            <rect x="-1.5" y="-9" width="3" height="18" fill={INK} opacity="0.5" />
          </g>
        </g>
      ))}
    </g>
  );
}

/** A city bus. 420 wide. */
export function Bus({ id, x, y }: { id: string; x: number; y: number }) {
  return (
    <g id={id} transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="2" rx="210" ry="10" fill={INK} opacity="0.18" />
      <rect x="-210" y="-170" width="420" height="152" rx="26" fill="#D9473A" />
      <rect x="-210" y="-60" width="420" height="16" fill="#B5372C" />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={-188 + i * 62} y="-150" width="50" height="58" rx="8" fill="#DCE7F5" />)}
      <rect x="176" y="-150" width="24" height="90" rx="8" fill="#DCE7F5" />
      <rect x="196" y="-40" width="12" height="10" rx="3" fill="#FFF3C4" />
      <text x="-60" y="-26" fontFamily="Anton, Impact, sans-serif" fontSize="22" fill="#FFFDF8">GULSHAN · 2</text>
      {[-130, 136].map((wx) => (
        <g key={wx} transform={`translate(${wx} -14)`}>
          <circle r="28" fill={INK} />
          <g className={`wh-${id}`}>
            <circle r="13" fill="#C9CED8" />
            <rect x="-2" y="-13" width="4" height="26" fill={INK} opacity="0.5" />
          </g>
        </g>
      ))}
    </g>
  );
}

export function Cloud({ x, y, s = 1, className }: { x: number; y: number; s?: number; className?: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-90" y="-20" width="180" height="40" rx="20" fill="#FFFDF8" opacity="0.9" />
      <circle cx="-30" cy="-22" r="34" fill="#FFFDF8" opacity="0.9" />
      <circle cx="26" cy="-14" r="26" fill="#FFFDF8" opacity="0.9" />
    </g>
  );
}

export function Bird({ x, y, className }: { x: number; y: number; className?: string }) {
  return <path className={className} d={`M${x - 14} ${y} Q${x - 7} ${y - 10} ${x} ${y} Q${x + 7} ${y - 10} ${x + 14} ${y}`} stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />;
}
