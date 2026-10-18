import { useId } from 'react';
import { Car, type CarSpec } from '@/art/vehicles';
import { Cloud } from '@/art/props';

const INK = '#16181D';
const LIME = '#C8E35A';
const FLOORS = 4;
const FLOOR_H = 52;
const GROUND = 272;
const BAYS = 6;
const BAY0 = 112;
const BAY_W = 50;
const PARKED = ['#5B8DEF', '#FF6B4A', '#E9B949', '#8C8F98', '#F4F2EC', '#3E9B5C', '#2B2E35'];
const floorY = (level: number) => GROUND - level * FLOOR_H;
const bayX = (i: number) => BAY0 + i * BAY_W + BAY_W / 2;

/** Is bay `i` on `level` taken by someone else? Deterministic, so the picture doesn't shuffle. */
const takenBy = (level: number, i: number) => ((level * 7 + i * 3) % 5 < 2 ? PARKED[(level * 3 + i) % PARKED.length]! : null);

/**
 * A cut-away of the garage showing where your car is (or will be). `parked` = checked in,
 * otherwise your bay is held for you and your car waits on the street.
 */
export function MiniGarage({ level, bayCode, spec, parked, className }: { level: number; bayCode: string; spec: CarSpec; parked: boolean; className?: string }) {
  const uid = useId().replace(/[^a-z0-9]/gi, '');
  const lv = Math.max(0, Math.min(FLOORS - 1, level));
  const num = Number(bayCode.split('-')[1] ?? 1);
  const bay = (Math.max(1, num) - 1) % BAYS;
  const fy = floorY(lv);
  const mx = bayX(bay);
  const pinY = parked ? fy - 40 : fy - 46;

  return (
    <svg viewBox="0 0 480 300" className={className} role="img" aria-label={parked ? `Your car is parked on ${lv === 0 ? 'the ground floor' : `level ${lv}`}, bay ${bayCode}` : `Bay ${bayCode} on ${lv === 0 ? 'the ground floor' : `level ${lv}`} is saved for you`}>
      <rect width="480" height="300" fill="#F4EFE6" />
      <circle cx="430" cy="34" r="16" fill="#E9B949" />
      <g className="sp-drift">
        <Cloud x={40} y={30} s={0.5} />
      </g>
      {/* street */}
      <rect x="0" y={GROUND} width="480" height="28" fill="#2A2D35" />
      <rect x="0" y={GROUND + 13} width="480" height="2" fill="url(#mg-dash)" />
      <defs>
        <pattern id="mg-dash" width="26" height="2" patternUnits="userSpaceOnUse">
          <rect width="14" height="2" fill="#F4EFE6" opacity="0.6" />
        </pattern>
      </defs>

      {/* building shell */}
      <rect x="92" y={floorY(FLOORS) + 4} width="356" height={GROUND - floorY(FLOORS) - 4} fill="#E3DCCD" />
      <rect x="86" y={floorY(FLOORS) - 4} width="368" height="10" rx="3" fill={INK} />
      <text x="270" y={floorY(FLOORS) - 10} textAnchor="middle" fontFamily="Anton, sans-serif" fontSize="15" fill={INK} letterSpacing="1">
        SMARTPARK CENTRAL
      </text>
      {/* lift */}
      <rect x="414" y={floorY(FLOORS) + 6} width="30" height={GROUND - floorY(FLOORS) - 6} fill="#CFC6B3" />
      <rect x="417" y={fy - 30} width="24" height="28" rx="3" fill={INK} opacity="0.85" />

      {Array.from({ length: FLOORS }, (_, l) => {
        const y = floorY(l);
        const mine = l === lv;
        return (
          <g key={l}>
            {mine && <rect x="92" y={y - FLOOR_H + 6} width="322" height={FLOOR_H - 6} fill={LIME} opacity="0.22" />}
            {/* slab */}
            <rect x="88" y={y - 3} width="362" height="6" fill={INK} opacity={l === 0 ? 0 : 0.85} />
            {/* floor tag */}
            <g transform={`translate(58 ${y - 26})`}>
              <rect x="-20" y="-11" width="40" height="22" rx="11" fill={mine ? INK : 'transparent'} stroke={INK} strokeOpacity={mine ? 1 : 0.25} />
              <text textAnchor="middle" y="5" fontFamily="ui-monospace, monospace" fontSize="11" fontWeight="700" fill={mine ? LIME : INK} fillOpacity={mine ? 1 : 0.5}>
                {l === 0 ? 'G' : `L${l}`}
              </text>
            </g>
            {/* bay lines + other people's cars */}
            {Array.from({ length: BAYS + 1 }, (_, i) => (
              <rect key={i} x={BAY0 + i * BAY_W - 1} y={y - 8} width="2" height="5" fill={INK} opacity="0.3" />
            ))}
            {Array.from({ length: BAYS }, (_, i) => {
              if (mine && i === bay) return null;
              const c = takenBy(l, i);
              return c ? (
                <g key={i} transform={`translate(${bayX(i)} ${y - 5}) scale(0.16)`} opacity="0.85">
                  <Car id={`mg${uid}-${l}-${i}`} color={c} flip={i % 2 === 1} />
                </g>
              ) : null;
            })}
          </g>
        );
      })}

      {/* your bay */}
      {!parked && <rect x={mx - BAY_W / 2 + 3} y={fy - 34} width={BAY_W - 6} height="30" rx="5" fill="none" stroke={LIME} strokeWidth="2.5" strokeDasharray="5 4" className="sp-glow" />}
      {parked ? (
        <g transform={`translate(${mx} ${fy - 5}) scale(0.16)`}>
          <Car id={`mg${uid}-me`} color={spec.color} body={spec.body} />
        </g>
      ) : (
        // waiting at the kerb, engine running
        <g className="sp-driving">
          <g transform={`translate(44 ${GROUND + 6}) scale(0.18)`}>
            <g className="sp-bob">
              <Car id={`mg${uid}-me`} color={spec.color} body={spec.body} driver />
            </g>
          </g>
        </g>
      )}

      {/* the pin */}
      <g transform={`translate(${mx} ${pinY})`}>
        <g className="sp-honk">
        <rect x="-44" y="-14" width="88" height="22" rx="11" fill={INK} />
        <path d="M-6 8 L0 15 L6 8 Z" fill={INK} />
        <text textAnchor="middle" y="1.5" fontFamily="ui-monospace, monospace" fontSize="10" fontWeight="700" fill={LIME}>
          {parked ? `YOU · ${bayCode}` : `SAVED · ${bayCode}`}
        </text>
        </g>
      </g>
    </svg>
  );
}
