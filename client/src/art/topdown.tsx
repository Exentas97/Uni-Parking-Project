import { shade } from './vehicles';

/** A car seen from above, nose UP, in a 40 × 68 box (≈ 1.9 m × 4.5 m at the floor plan's scale). */
export function TopCar({ color, className }: { color: string; className?: string }) {
  const dark = shade(color, -0.16);
  return (
    <svg viewBox="-20 -34 40 68" className={className} aria-hidden>
      <rect x="-19" y="-31" width="38" height="64" rx="12" fill="#000" opacity="0.18" />
      <rect x="-17" y="-33" width="34" height="64" rx="11" fill={color} />
      <rect x="-17" y="-6" width="34" height="18" fill={dark} opacity="0.25" />
      <path d="M-13 -16 Q0 -22 13 -16 L12 -6 L-12 -6 Z" fill="#CFE0F2" />
      <rect x="-12" y="-4" width="24" height="14" rx="4" fill={dark} />
      <path d="M-12 14 L12 14 L13 21 Q0 25 -13 21 Z" fill="#CFE0F2" />
      <rect x="-20" y="-12" width="4" height="7" rx="2" fill={dark} />
      <rect x="16" y="-12" width="4" height="7" rx="2" fill={dark} />
      <rect x="-15" y="-33" width="8" height="4" rx="2" fill="#FFF3C4" />
      <rect x="7" y="-33" width="8" height="4" rx="2" fill="#FFF3C4" />
      <rect x="-15" y="27" width="8" height="4" rx="2" fill="#E5402F" />
      <rect x="7" y="27" width="8" height="4" rx="2" fill="#E5402F" />
    </svg>
  );
}
