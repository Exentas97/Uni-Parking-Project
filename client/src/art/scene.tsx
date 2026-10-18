import { useId } from 'react';
import { cn } from '@/lib/utils';
import { Lamp, Person, Tree } from './props';
import { Car, RearCar, type CarSpec } from './vehicles';

/**
 * Reusable animated flat scenes (same world as the home page). All motion is CSS, so it
 * runs without JS and stops under prefers-reduced-motion (see .sp-* rules in index.css).
 */

const INK = '#16181D';

/** One vehicle, side-on. `drive` spins the wheels and adds a little road bounce. */
export function VehiclePicture({ spec, drive, driver, className, alt }: { spec: CarSpec; drive?: boolean; driver?: boolean; className?: string; alt?: string }) {
  const id = `v${useId().replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg viewBox="-175 -165 350 190" className={cn('block w-full', drive && 'sp-driving', className)} role={alt ? 'img' : undefined} aria-label={alt} aria-hidden={alt ? undefined : true}>
      <g className={drive ? 'sp-bob' : undefined}>
        <Car id={id} color={spec.color} body={spec.body} driver={driver} />
      </g>
    </svg>
  );
}

function Block({ x, w, h, color }: { x: number; w: number; h: number; color: string }) {
  const cols = Math.max(2, Math.floor((w - 30) / 40));
  const rows = Math.max(1, Math.floor((h - 50) / 54));
  return (
    <g>
      <rect x={x} y={200 - h} width={w} height={h} fill={color} />
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => <rect key={`${r}-${c}`} x={x + 18 + c * 40} y={200 - h + 24 + r * 54} width="22" height="28" rx="3" fill="#F4EFE6" opacity="0.7" />))}
      <g>
        {Array.from({ length: Math.floor((w - 16) / 20) }, (_, i) => (
          <path key={i} d={`M${x + 8 + i * 20} ${200 - 60} h20 v14 q-10 8 -20 0 z`} fill={i % 2 ? '#FFFDF8' : '#FF6B4A'} />
        ))}
      </g>
    </g>
  );
}

/**
 * A strip of Gulshan Avenue: buildings, trees, lamps, people, and traffic driving past on
 * a loop. Used as a banner in page headers and empty states. 1600×300 artboard, sliced.
 */
export function StreetStrip({ className, traffic = true, parked }: { className?: string; traffic?: boolean; parked?: boolean }) {
  const cars: { spec: CarSpec; lane: number; dur: number; delay: number }[] = [
    { spec: { body: 'sedan', color: '#C8E35A' }, lane: 252, dur: 11, delay: 0 },
    { spec: { body: 'suv', color: '#5B8DEF' }, lane: 252, dur: 13, delay: -5 },
    { spec: { body: 'van', color: '#E9B949' }, lane: 252, dur: 15, delay: -10 },
  ];
  return (
    <svg viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice" className={cn('block h-full w-full', className)} aria-hidden>
      <defs>
        <linearGradient id="ss-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FBD9B4" />
          <stop offset="1" stopColor="#F4EFE6" />
        </linearGradient>
      </defs>
      <rect width="1600" height="300" fill="url(#ss-sky)" />
      <circle cx="1300" cy="90" r="56" fill="#FFB86B" opacity="0.8" />
      <g className="sp-drift">
        <rect x="200" y="40" width="130" height="30" rx="15" fill="#FFFDF8" opacity="0.9" />
        <rect x="900" y="60" width="100" height="24" rx="12" fill="#FFFDF8" opacity="0.9" />
      </g>
      {[[0, 220, 160, '#D6CDBD'], [240, 180, 120, '#E2C9A6'], [440, 240, 170, '#BFD0C4'], [700, 200, 140, '#D6CDBD'], [920, 220, 180, '#E2C9A6'], [1160, 200, 130, '#BFD0C4'], [1380, 240, 160, '#D6CDBD']].map(([x, w, h, c], i) => (
        <Block key={i} x={x as number} w={w as number} h={h as number} color={c as string} />
      ))}
      <g transform="translate(0 -480) scale(1)">
        {[180, 620, 1060, 1500].map((x, i) => (i % 2 ? <Lamp key={x} x={x} y={680} /> : <Tree key={x} x={x} y={680} s={0.8} />))}
      </g>
      <g transform="translate(0 -480)">
        <Person x={380} y={690} shirt="#5B8DEF" />
        <Person x={1220} y={690} shirt="#FF6B4A" bag />
      </g>
      <rect y="200" width="1600" height="10" fill="#C9C0AF" />
      <rect y="210" width="1600" height="90" fill="#2A2D35" />
      {Array.from({ length: 20 }, (_, i) => <rect key={i} x={i * 90} y="252" width="50" height="5" rx="2.5" fill="#F4EFE6" opacity="0.6" />)}
      {parked && <RearCar color="#C8E35A" x={800} y={208} scale={0.5} plate="SP-0404" />}
      {traffic &&
        cars.map((c, i) => (
          <g key={i} className="sp-driving sp-drive" style={{ animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
            <g transform={`translate(0 ${c.lane + 30}) scale(0.42)`}>
              <Car id={`ss${i}`} color={c.spec.color} body={c.spec.body} driver={i === 0} />
            </g>
          </g>
        ))}
    </svg>
  );
}

/** A car pulling into a lime-lit bay, then a check: for "booking confirmed" moments. */
export function ParkedScene({ className, color = '#C8E35A' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 600 300" className={cn('block w-full', className)} aria-hidden>
      <rect width="600" height="300" rx="28" fill="#E9E2D5" />
      {[90, 230, 370, 510].map((x) => (
        <rect key={x} x={x - 68} y="70" width="4" height="170" fill="#FFFDF8" opacity="0.8" />
      ))}
      <rect x="166" y="210" width="134" height="18" rx="6" fill="#C8E35A" opacity="0.5" className="sp-glow" />
      <text x="230" y="110" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="30" fill="#6B8A12">B-04</text>
      <RearCar color="#5B8DEF" x={90} y={230} scale={0.62} />
      <RearCar color="#E9B949" x={370} y={230} scale={0.62} />
      <g className="sp-park-in">
        <RearCar color={color} x={230} y={230} scale={0.62} plate="SP-0404" />
      </g>
      <rect y="240" width="600" height="60" fill="#3A3E48" />
      <g className="sp-pop" transform="translate(480 70)">
        <circle r="34" fill="#3E9B5C" />
        <path d="M-14 0 L-4 10 L16 -12" stroke="#FFFDF8" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} className="sp-confetti" x={230 + ((i * 37) % 160) - 80} y="60" width="8" height="14" rx="2" fill={['#C8E35A', '#FF6B4A', '#5B8DEF', '#E9B949'][i % 4]} style={{ animationDelay: `${0.8 + (i % 7) * 0.08}s` }} />
      ))}
      <rect x="0" y="0" width="600" height="300" rx="28" fill="none" stroke={INK} strokeOpacity="0.06" />
    </svg>
  );
}
