import { RearCar } from '@/art/vehicles';
import { STORY } from './story';

/**
 * SmartPark Central as a cutaway, at real-world proportions: 1 m ≈ 62 units (a 4.5 m car
 * is ~280 long). Bays are 2.7 m wide along the back wall of each floor; cars park nose-in
 * (you see their rears). The driving aisle runs in front, and a car lift (4.8 m platform)
 * links the floors on the right.
 *
 *   floors (car baseline):  L0 760 · L1 540 · L2 320 · L3 100      (3.5 m floor to floor)
 *   bays: B-01…B-12 at x = BAY0 + i * BAY_W                         lift: x 8640–8940
 */

export const FLOOR_H = 220;
export const FLOORS = [760, 760 - FLOOR_H, 760 - 2 * FLOOR_H, 760 - 3 * FLOOR_H];
export const BAY0 = 6520;
export const BAY_W = 170;
export const BAYS = 12;
export const LIFT_X = 8790;
export const MY_BAY = { floor: STORY.floor, index: STORY.bayIndex };
export const myBayX = BAY0 + MY_BAY.index * BAY_W;
export const ROOF = FLOORS[3]! - FLOOR_H; // top of the building

const INK = '#16181D';
const SLAB = '#3A3E48';
const COLORS = ['#5B8DEF', '#FF6B4A', '#E9B949', '#8C8F98', '#FFFDF8', '#3E9B5C', '#16181D', '#C9534A'];

/** Which bays are taken (false) or free (true), per floor. B-04 on L2 is free until you arrive. */
const FREE: boolean[][] = [
  [false, false, true, false, false, true, false, false, true, false, false, false],
  [false, true, false, false, true, false, false, false, false, true, false, false],
  [false, false, true, true, false, false, true, false, false, false, true, false],
  [true, false, false, true, false, true, false, false, true, false, false, true],
];

export function Garage() {
  const wallTop = ROOF - 20;
  return (
    <g id="garage">
      {/* back wall */}
      <rect x="6400" y={wallTop} width="2560" height={790 - wallTop} fill="#E9E2D5" />
      {FLOORS.map((fy, f) => (
        <g key={fy}>
          {/* ceiling lights (under the slab above) */}
          {[6640, 6980, 7320, 7660, 8000, 8340].map((lx) => (
            <g key={lx}>
              <rect x={lx - 34} y={fy - FLOOR_H + 26} width="68" height="7" rx="3.5" fill="#FFF3C4" />
              <path d={`M${lx - 34} ${fy - FLOOR_H + 33} L${lx + 34} ${fy - FLOOR_H + 33} L${lx + 74} ${fy} L${lx - 74} ${fy} Z`} fill="#FFF3C4" opacity="0.1" />
            </g>
          ))}
          {/* bays on the back wall: numbered, nose-in parked cars */}
          {FREE[f]!.map((isFree, i) => {
            const bx = BAY0 + i * BAY_W;
            const mine = f === MY_BAY.floor && i === MY_BAY.index;
            return (
              <g key={i}>
                <rect x={bx - BAY_W / 2 - 2} y={fy - 158} width="4" height="144" fill="#FFFDF8" opacity="0.8" />
                {i === BAYS - 1 && <rect x={bx + BAY_W / 2 - 2} y={fy - 158} width="4" height="144" fill="#FFFDF8" opacity="0.8" />}
                <rect id={mine ? 'my-bay' : undefined} x={bx - 76} y={fy - 30} width="152" height="18" rx="5" fill="#C8E35A" opacity={mine ? 0.35 : isFree ? 0.22 : 0} />
                <text x={bx} y={fy - 170} textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="22" fill={mine ? '#6B8A12' : INK} opacity={mine ? 1 : 0.28}>
                  B-{String(i + 1).padStart(2, '0')}
                </text>
                {!isFree && <RearCar color={COLORS[(f * 5 + i) % COLORS.length]!} x={bx} y={fy - 14} scale={0.84} plate={`GA-${(f * 13 + i) * 7 + 100}`} />}
              </g>
            );
          })}
          {/* floor slab (front edge, in front of the parked cars) */}
          <rect x="6400" y={fy} width="2240" height="22" fill={SLAB} />
          <rect x="6400" y={fy - 4} width="2240" height="4" fill="#E9B949" opacity="0.7" />
          <text x="6418" y={fy - 176} fontFamily="Anton, Impact, sans-serif" fontSize="44" fill={INK} opacity="0.1">
            L{f}
          </text>
        </g>
      ))}
      {/* roof + edges */}
      <rect x="6400" y={ROOF - 20} width="2560" height="26" fill={SLAB} />
      <rect x="6400" y={ROOF - 20} width="20" height={810 - ROOF} fill={SLAB} />
      <rect x="8640" y={ROOF - 20} width="20" height={810 - ROOF} fill={SLAB} />
      <rect x="8940" y={ROOF - 20} width="20" height={810 - ROOF} fill={SLAB} />
      {/* car lift: 300 wide shaft, 290 platform (a 4.5 m car fits with room to spare) */}
      <rect x="8660" y={ROOF + 6} width="280" height={760 - ROOF} fill="#2E323B" />
      {[8676, 8924].map((rx) => <rect key={rx} x={rx - 3} y={ROOF + 6} width="6" height={760 - ROOF} fill="#4A4F5B" />)}
      <text x="8800" y={ROOF + 50} textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="26" fill="#E9B949">CAR LIFT</text>
      <g id="lift" transform="translate(0 760)">
        <rect x="8650" y="0" width="290" height="16" fill="#E9B949" />
        <rect x="8650" y="16" width="290" height="8" fill="url(#ex-stripe)" />
      </g>
      <defs>
        <pattern id="ex-stripe" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="24" fill="#E9B949" />
          <rect x="12" width="12" height="24" fill={INK} />
        </pattern>
      </defs>
      {/* P sign by the entrance */}
      <g transform="translate(6436 590)">
        <rect x="0" y="0" width="70" height="70" rx="14" fill="#2F62F0" />
        <text x="35" y="54" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="52" fill="#FFFDF8">P</text>
      </g>
      {/* roof sign */}
      <g transform={`translate(7680 ${ROOF - 90})`}>
        <rect x="-380" y="-50" width="760" height="96" rx="20" fill={INK} />
        <text x="0" y="20" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="66" fill="#C8E35A">SMARTPARK CENTRAL</text>
      </g>

      {/* ── entrance: a boom barrier. Cabinet at x 6258–6342, hinge at (6270, 669); the closed
           boom reaches x 5960 and rests on a fork, just ahead of where your car stops (front ≈ 5922). */}
      <defs>
        <pattern id="arm-stripes" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="44" height="44" fill="#FFFDF8" />
          <rect width="20" height="44" fill="#E5402F" />
        </pattern>
      </defs>
      <rect x="6362" y="500" width="10" height="260" rx="4" fill="#3A3E48" />
      <g transform="translate(6175 498)">
        <rect width="200" height="54" rx="12" fill={INK} />
        <text x="22" y="38" fontFamily="Anton, Impact, sans-serif" fontSize="30" fill="#FFFDF8">ENTRY</text>
        <path d="M128 27 h34 m-12 -12 l12 12 l-12 12" stroke="#7CE05A" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <rect x="5968" y="684" width="10" height="76" rx="4" fill="#3A3E48" />
      <path d="M5960 668 v14 q0 6 6 6 h14 q6 0 6 -6 v-14" stroke="#3A3E48" strokeWidth="6" fill="none" strokeLinecap="round" />
      <g id="arm">
        <rect x="5956" y="660" width="330" height="18" rx="9" fill="url(#arm-stripes)" stroke={INK} strokeWidth="3" />
        <circle cx="5970" cy="669" r="5" fill="#E5402F" stroke={INK} strokeWidth="2" />
      </g>
      <rect x="6250" y="752" width="100" height="12" rx="3" fill="url(#ex-stripe)" />
      <rect x="6258" y="640" width="84" height="114" rx="16" fill={INK} />
      <rect x="6256" y="632" width="88" height="16" rx="8" fill="#C8E35A" />
      <circle cx="6270" cy="669" r="13" fill="#3A3E48" stroke="#FFFDF8" strokeWidth="3" />
      <circle cx="6270" cy="669" r="4" fill="#FFFDF8" />
      {/* the scanner screen (the drag target for your ticket) + status light */}
      <rect id="scan-screen" x="6292" y="660" width="38" height="30" rx="6" fill="#2B2F38" />
      <g fill="#CFE0F2">
        <rect x="6298" y="665" width="8" height="8" rx="1.5" />
        <rect x="6316" y="665" width="8" height="8" rx="1.5" />
        <rect x="6298" y="677" width="8" height="8" rx="1.5" />
        <rect x="6311" y="678" width="4" height="4" />
        <rect x="6318" y="680" width="6" height="5" />
      </g>
      <circle id="scanner" cx="6311" cy="706" r="7" fill="#FF6B4A" />
      {[722, 730, 738].map((y) => <rect key={y} x="6290" y={y} width="42" height="3" rx="1.5" fill="#FFFDF8" opacity="0.2" />)}
      <path id="beam" d="M5812 686 L6292 668 L6292 688 Z" fill="#C8E35A" opacity="0" />
    </g>
  );
}
