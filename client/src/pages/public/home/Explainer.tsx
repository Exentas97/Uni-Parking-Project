import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Hand, Menu, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFacility, useMe } from '@/api/queries';
import { defaultInterval } from '@/lib/datetime';
import { rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/logo';
import { gsap, useGSAP } from '@/motion/gsap';
import { getLenis } from '@/motion/smooth-scroll';
import { CAR_BODIES, CAR_COLORS, setMyCar, useMyCar } from '@/art/my-car';
import { Qr } from '@/art/qr';
import { accountLinks } from '@/layouts/guards';
import { Bird, Bus, Cloud, Cng, Lamp, Person, Tree } from '@/art/props';
import { Car, RearCar } from '@/art/vehicles';
import { FLOORS, Garage, LIFT_X, MY_BAY, myBayX } from './garage';
import { BookingPhone, FALLBACK_ZONES, phoneBeat, phoneNarration, type PhoneZone } from './phone';
import { STORY } from './story';

/**
 * The home page as an animated explainer: one flat-illustrated world, one camera, one
 * GSAP timeline scrubbed by scroll. Your lime car circles the block, gets stuck, books on
 * the phone, drives out, scans in at the barrier, climbs the garage and parks in B-04.
 */

const C = {
  sky: '#F4EFE6',
  far: '#E6DFD2',
  mid: '#D6CDBD',
  ink: '#16181D',
  road: '#2A2D35',
  walk: '#C9C0AF',
  lime: '#C8E35A',
  coral: '#FF6B4A',
  blue: '#5B8DEF',
  sand: '#E9B949',
  white: '#FFFDF8',
  slab: '#3A3E48',
};

const LANE1 = 760; // car baseline, lane 1
const LANE2 = 860;

function Building({ x, w, h, color, windows = '#F4EFE6' }: { x: number; w: number; h: number; color: string; windows?: string }) {
  const cols = Math.max(2, Math.floor((w - 40) / 46));
  const rows = Math.max(1, Math.floor((h - 60) / 64));
  return (
    <g>
      <rect x={x} y={680 - h} width={w} height={h} fill={color} />
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => <rect key={`${r}-${c}`} x={x + 24 + c * 46} y={680 - h + 30 + r * 64} width="26" height="34" rx="3" fill={windows} opacity="0.7" />),
      )}
      {/* shop front + awning */}
      <rect x={x + 16} y={680 - 70} width={w - 32} height="70" fill="#FFFDF8" opacity="0.55" />
      <g>
        {Array.from({ length: Math.floor((w - 24) / 24) }, (_, i) => (
          <path key={i} d={`M${x + 12 + i * 24} ${680 - 92} h24 v18 q-12 10 -24 0 z`} fill={i % 2 ? '#FFFDF8' : ['#FF6B4A', '#3E9B5C', '#5B8DEF', '#E9B949'][Math.abs(Math.round(x)) % 4]} />
        ))}
      </g>
      {/* AC units */}
      {Array.from({ length: Math.min(rows, 3) }, (_, r) => (
        <rect key={`ac${r}`} x={x + w - 34} y={680 - h + 48 + r * 64} width="22" height="16" rx="3" fill="#B8B0A1" />
      ))}
      {/* water tank on the roof */}
      <g transform={`translate(${x + 30} ${680 - h})`}>
        <rect x="0" y="-34" width="40" height="34" rx="6" fill="#4A6FA5" />
        <rect x="6" y="-40" width="28" height="8" rx="4" fill="#4A6FA5" />
      </g>
    </g>
  );
}

function World({ car }: { car: { body: 'sedan' | 'coupe' | 'suv' | 'hatch' | 'van' | 'pickup' | 'moto'; color: string } }) {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="ex-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FBD9B4" />
          <stop offset="0.55" stopColor="#F8E8D4" />
          <stop offset="1" stopColor="#F4EFE6" />
        </linearGradient>
      </defs>
      <rect x="-5000" y="-5000" width="20000" height="20000" fill="url(#ex-sky)" />
      <g id="sky">
        <circle cx="1220" cy="250" r="90" fill="#FFB86B" opacity="0.85" />
        <circle cx="1220" cy="250" r="140" fill="#FFB86B" opacity="0.18" />
        <Cloud className="ex-cloud" x={260} y={150} s={1.1} />
        <Cloud className="ex-cloud" x={900} y={110} s={0.8} />
        <Cloud className="ex-cloud" x={1450} y={190} s={1} />
        <Bird className="ex-bird" x={520} y={200} />
        <Bird className="ex-bird" x={556} y={186} />
        <Bird className="ex-bird" x={590} y={206} />
      </g>
      <g id="cam">
        {/* far skyline (parallax) */}
        <g id="far">
          {Array.from({ length: 30 }, (_, i) => (
            <rect key={i} x={-400 + i * 330} y={680 - (220 + ((i * 97) % 260))} width={260} height={220 + ((i * 97) % 260)} fill={C.far} />
          ))}
        </g>
        {/* street buildings */}
        {[
          [-300, 300, 360, C.mid], [40, 260, 300, '#E2C9A6'], [340, 320, 420, C.mid], [700, 240, 280, '#BFD0C4'], [980, 300, 380, '#E2C9A6'],
          [1320, 280, 320, C.mid], [1640, 340, 440, '#BFD0C4'], [2020, 260, 300, '#E2C9A6'], [2320, 300, 360, C.mid], [2660, 280, 420, '#BFD0C4'],
          [3000, 320, 330, '#E2C9A6'], [3360, 260, 380, C.mid], [3660, 300, 300, '#BFD0C4'], [4000, 340, 420, '#E2C9A6'], [4380, 280, 340, C.mid],
          [4700, 300, 380, '#BFD0C4'], [5040, 260, 300, '#E2C9A6'],
        ].map(([x, w, h, color], i) => (
          <Building key={i} x={x as number} w={w as number} h={h as number} color={color as string} />
        ))}
        {/* direction sign */}
        <g transform="translate(4600 560)">
          <rect x="-6" y="0" width="12" height="120" fill={C.ink} />
          <rect x="-150" y="-70" width="300" height="80" rx="16" fill={C.lime} />
          <text x="0" y="-18" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="34" fill={C.ink}>SMARTPARK →</text>
        </g>

        {/* street: trees, lamps, people */}
        {Array.from({ length: 26 }, (_, i) => {
          const x = -260 + i * 250;
          if (x > 4450 && x < 4750) return null;
          return i % 2 ? <Lamp key={i} x={x} /> : <Tree key={i} x={x} s={0.9 + ((i * 37) % 5) / 12} tone={['#7FA867', '#6C9A5A', '#8DB774'][i % 3]} />;
        })}
        {[[180, '#FF6B4A'], [930, '#5B8DEF'], [1500, '#E9B949'], [2480, '#3E9B5C'], [3720, '#C9534A'], [4300, '#5B8DEF']].map(([x, c], i) => (
          <g key={i} className="ex-walker">
            <Person x={x as number} y={694} shirt={c as string} skin={['#8A5A3B', '#C68B59', '#5C3B28'][i % 3]} bag={i % 2 === 0} />
          </g>
        ))}

        {/* road */}
        <rect x="-2000" y="680" width="12000" height="22" fill={C.walk} />
        <rect x="-2000" y="702" width="12000" height="200" fill={C.road} />
        <rect x="-2000" y="902" width="12000" height="3000" fill="#DCD3C3" />
        <rect x="-2000" y="902" width="12000" height="18" fill="#C9C0AF" />
        <g>
          {Array.from({ length: 70 }, (_, i) => (
            <g key={i} transform={`translate(${-1800 + i * 160 + ((i * 53) % 60)} 960)`}>
              <ellipse cx="0" cy="0" rx="46" ry="26" fill={i % 3 ? "#8DB774" : "#7FA867"} />
              <ellipse cx="-26" cy="6" rx="28" ry="18" fill="#7FA867" />
            </g>
          ))}
        </g>
        <g id="dashes">
          {Array.from({ length: 140 }, (_, i) => <rect key={i} x={-2000 + i * 90} y="802" width="50" height="6" rx="3" fill={C.sky} opacity="0.7" />)}
        </g>

        <Garage />

        {/* traffic jam */}
        {[2050, 2320, 2570, 2960, 3350, 3600].map((x, i) => (
          <g key={x}>
            {i === 1 || i === 4 ? <Cng id={`jam${i}`} x={x} y={LANE1} /> : i === 3 ? <Bus id={`jam${i}`} x={x} y={LANE1} /> : <Car id={`jam${i}`} color={[C.blue, C.coral, C.sand, '#8C8F98', C.white, C.blue][i]!} x={x} y={LANE1} />}
            <g className="honk" transform={`translate(${x} ${LANE1 - (i === 3 ? 225 : 175)})`} opacity="0">
              <g className="sp-honk" style={{ animationDelay: `${i * -0.37}s` }}>
                <path d="M-14 26 L0 46 L10 26 Z" fill={C.white} stroke={C.ink} strokeWidth="3" strokeLinejoin="round" />
                <rect x="-72" y="-30" width="144" height="58" rx="29" fill={C.white} stroke={C.ink} strokeWidth="3" />
                <rect x="-14" y="23" width="26" height="6" fill={C.white} />
                <text x="0" y="12" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="34" fill={i === 2 ? '#E5502F' : C.ink}>
                  {['BEEP!', 'HONK!', '!!!', 'MOVE!', 'BEEP!', 'HONK!'][i]}
                </text>
              </g>
            </g>
          </g>
        ))}

        {/* you */}
        {/* you: drawn over the queue (you overtake in the nearer lane) */}
        <Car id="me" color={car.color} body={car.body} x={-300} y={LANE1} driver beam />
        <RearCar id="me-rear" color={car.color} x={myBayX} y={FLOORS[MY_BAY.floor]! - 14} scale={0.84} plate={STORY.plate} />
        <g id="sweat" opacity="0">
          <path d="M0 0 C-8 12 -8 20 0 22 C8 20 8 12 0 0 Z" fill={C.blue} />
        </g>
        <g id="walker-me" opacity="0">
          <Person x={myBayX + 110} y={FLOORS[MY_BAY.floor]!} shirt="#16181D" bag />
        </g>
        {/* confetti */}
        <g id="confetti" transform={`translate(${myBayX} ${FLOORS[MY_BAY.floor]! - 120})`}>
          {Array.from({ length: 30 }, (_, i) => <rect key={i} className="cf" x="-6" y="-10" width="12" height="20" rx="3" fill={[C.lime, C.coral, C.blue, C.sand][i % 4]} opacity="0" />)}
        </g>
      </g>
    </svg>
  );
}

const STEPS = [`Pick ${STORY.levelName}`, `Pick bay ${STORY.bay}`, 'Pay', 'Get your ticket'];
const CAPTIONS = [
  { at: 0, k: 'hero' },
  { at: 0.1, k: 'lap' },
  { at: 0.2, k: 'phone' },
  { at: 0.45, k: 'drive' },
  { at: 0.55, k: 'scan' },
  { at: 0.63, k: 'climb' },
  { at: 0.8, k: 'parked' },
  { at: 0.905, k: 'cta' },
] as const;

export function Explainer() {
  const root = useRef<HTMLDivElement>(null);
  const [cap, setCap] = useState<(typeof CAPTIONS)[number]['k']>('hero');
  const [phoneT, setPhoneT] = useState(-1);
  const [clock, setClock] = useState('6:41');
  const [lap, setLap] = useState(1);
  const [menu, setMenu] = useState(false);
  const me = useMe();
  const when = useMemo(() => defaultInterval(), []);
  const facility = useFacility({ startAt: when.start.toISOString(), endAt: when.end.toISOString(), vehicleType: 'CAR' });
  const zones = facility.data?.zones;
  const free = zones?.reduce((s, z) => s + (z.availableSpaces ?? 0), 0);
  const zoneB = zones?.find((z) => z.code === 'B');
  const total = zoneB?.minRate ? rate(Number(zoneB.minRate) * 2) : '৳140';
  const account = accountLinks(me.data?.role, !!me.data);
  const myCar = useMyCar();
  // the phone lists real car zones (live free counts), always including the story's zone
  const phoneZones: PhoneZone[] = useMemo(() => {
    if (!zones) return FALLBACK_ZONES;
    const car = zones.filter((z) => z.suitableSpaces > 0 && z.status === 'OPEN');
    const pick = car.slice(0, 4);
    const mine = car.find((z) => z.code === STORY.zoneCode);
    if (mine && !pick.includes(mine)) pick[pick.length - 1] = mine;
    return pick.map((z) => ({ code: z.code, name: z.name, free: z.availableSpaces ?? z.totalSpaces }));
  }, [zones]);
  // the barrier waits for you: scrolling pauses until you drag your ticket onto the scanner
  const [gate, setGate] = useState<'idle' | 'waiting' | 'done'>('idle');
  const scanned = useRef(false);
  const lastP = useRef<number | null>(null);
  const timing = useRef<{ start: number; end: number; dur: number } | null>(null);
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null);
  const scan = useCallback(() => {
    if (scanned.current) return;
    scanned.current = true;
    setGate('done');
    const lenis = getLenis();
    const t = timing.current;
    if (lenis && t) {
      lenis.start();
      lenis.scrollTo(t.start + (60.6 / t.dur) * (t.end - t.start), { duration: 2.4 });
    }
  }, []);

  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const cam = q('#cam');
      const S = 1600 / 2;
      const V = 900 / 2;
      // camera: centre the world point (x, y) at scale s
      const camTo = (x: number, y: number, s: number) => ({ x: S - x * s, y: V - y * s, scale: s });
      gsap.set(cam, { svgOrigin: '0 0', ...camTo(800, 520, 1) });
      gsap.set(q('#arm'), { svgOrigin: '6270 669' });
      q('[class^="wh-"]').forEach((w) => gsap.set(w, { transformOrigin: '50% 50%' }));
      const meWheels = q('.wh-me');
      const meAt = (x: number, y: number, extra: gsap.TweenVars = {}, rot = 0) => ({ attr: { transform: `translate(${x} ${y}) rotate(${rot})` }, ...extra });
      gsap.set(q('#me'), meAt(-300, LANE1));

      q('.ex-cloud').forEach((c, i) => gsap.to(c, { x: '+=220', duration: 40 + i * 12, repeat: -1, yoyo: true, ease: 'sine.inOut' }));
      gsap.to(q('.ex-bird'), { x: '+=900', y: '-=60', duration: 30, repeat: -1, ease: 'none' });
      gsap.to(q('.ex-bird'), { scaleY: 0.4, transformOrigin: '50% 50%', duration: 0.35, repeat: -1, yoyo: true, stagger: 0.1 });
      q('.ex-walker').forEach((w, i) => {
        const dir = i % 2 ? -1 : 1;
        const fig = w.firstElementChild!;
        gsap.set(fig, { scaleX: dir, transformOrigin: '50% 100%' });
        const d = 16 + i * 3;
        gsap
          .timeline({ repeat: -1 })
          .to(w, { x: 260 * dir, duration: d, ease: 'none' })
          .set(fig, { scaleX: -dir })
          .to(w, { x: 0, duration: d, ease: 'none' })
          .set(fig, { scaleX: dir });
        gsap.to(w.querySelectorAll('.legs rect'), { scaleY: 0.85, transformOrigin: '50% 0%', duration: 0.3, repeat: -1, yoyo: true, stagger: 0.3 });
      });

      // ── camera rig ─────────────────────────────────────────────────────────────
      // mode 0: free camera centred on (fx, fy). mode 1: locked to the car, which then sits at
      // (kx, ky) px from the screen centre. Zooms and re-framing only happen while the car is
      // stopped, so a moving car can never appear to slide backwards on screen.
      const rig = { mode: 0, fx: 800, fy: 520, s: 1, kx: -100, ky: 240 };
      const meEl = q('#me')[0]!;
      const carPos = () => {
        const m = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(meEl.getAttribute('transform') ?? '');
        return m ? [Number(m[1]), Number(m[2])] : [0, 0];
      };
      const applyCam = () => {
        const [cx, cy] = carPos();
        const followX = cx! - rig.kx / rig.s;
        const followY = cy! - rig.ky / rig.s;
        const x = rig.fx + (followX - rig.fx) * rig.mode;
        const y = rig.fy + (followY - rig.fy) * rig.mode;
        gsap.set(cam, camTo(x, y, rig.s));
      };

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        onUpdate: applyCam,
        scrollTrigger: {
          trigger: root.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.7,
          onUpdate: (self) => {
            const p = self.progress;
            timing.current = { start: self.start, end: self.end, dur: tl.duration() };
            // pause at the barrier until the ticket is scanned (only with smooth scroll on)
            const lock = 57.4 / tl.duration();
            const lenis = getLenis();
            const crossed = lastP.current != null && lastP.current < lock && p >= lock; // scrolled into it, not reloaded past it
            lastP.current = p;
            if (lenis && !scanned.current && crossed) {
              lenis.scrollTo(self.start + lock * (self.end - self.start), { immediate: true, force: true });
              lenis.stop();
              setGate('waiting');
              const scr = root.current?.querySelector('#scan-screen')?.getBoundingClientRect();
              if (scr) setTarget({ x: scr.left + scr.width / 2, y: scr.top + scr.height / 2 });
            }
            const c = [...CAPTIONS].reverse().find((c) => p >= c.at)!;
            setCap(c.k);
            setPhoneT(p < 0.2 || p > 0.445 ? -1 : Math.min(1, Math.max(0, (p - 0.205) / 0.225)));
            const mins = Math.round(41 + Math.min(p, 0.9) * 22);
            setClock(`${mins >= 60 ? 7 : 6}:${String(mins % 60).padStart(2, '0')}`);
            setLap(Math.min(3, 1 + Math.floor(p * 30)));
          },
        },
      });

      // 0–7 · the car drives in under a still camera
      tl.addLabel('a', 0)
        .fromTo(q('#me'), meAt(-300, LANE1), meAt(700, LANE1, { duration: 7 }), 'a')
        .to(meWheels, { rotation: '+=2200', duration: 7 }, 'a')
        // 7–13 · the camera locks on; the car rolls up to the back of the jam
        .addLabel('b', 7)
        .set(rig, { mode: 1 }, 'b')
        .to(q('#me'), meAt(1730, LANE1, { duration: 6, ease: 'power2.out' }), 'b')
        .to(meWheels, { rotation: '+=2400', duration: 6, ease: 'power2.out' }, 'b')
        // honks pop in one by one and stay up for the whole jam, then clear as you open the app
        .fromTo(q('.honk'), { opacity: 0, scale: 0.6, transformOrigin: '50% 100%' }, { opacity: 1, scale: 1, stagger: 1.1, duration: 0.6, ease: 'back.out(2)' }, 'b+=3')
        .to(q('.honk'), { opacity: 0, y: -14, stagger: 0.15, duration: 0.8 }, 27) // = c+7 (label c is added below, so use the absolute time)
        .to(q('.me-beam'), { opacity: 0, duration: 0.6 }, 'b+=4.5')
        .fromTo(q('#sweat'), { opacity: 0, x: 1730 + 34, y: LANE1 - 112 }, { opacity: 1, y: LANE1 - 98, duration: 1.5 }, 'b+=7')
        // stopped: frame the car left, the queue and the phone right
        .to(rig, { s: 1.15, kx: -300, ky: 190, duration: 4, ease: 'power2.inOut' }, 'b+=8')
        // 20–43 · the phone (HTML overlay); the camera holds
        .addLabel('c', 20)
        .to({}, { duration: 23 }, 'c')
        .to(q('#sweat'), { opacity: 0, duration: 1 }, 'c+=20')
        // 43–45 · still stopped: pull back for the drive
        .to(rig, { s: 0.75, kx: -380, ky: 230, duration: 2, ease: 'power2.inOut' }, 'c+=23')
        // 45–55 · lane change and away past the queue; the camera rides along
        .addLabel('d', 45)
        .to(q('.me-beam'), { opacity: 1, duration: 0.6 }, 'd')
        .to(q('#me'), meAt(2050, LANE2, { duration: 2, ease: 'power1.in' }), 'd')
        .to(q('#me'), meAt(5400, LANE2, { duration: 7 }), 'd+=2')
        .to(q('#dashes'), { x: -200, duration: 7 }, 'd+=2')
        .to(q('#far'), { x: 1500, duration: 10 }, 'd')
        .to(meWheels, { rotation: '+=8800', duration: 9 }, 'd')
        // 55–63 · brake at the barrier (still following), scan, arm up, roll in
        .addLabel('e', 55)
        .to(q('#me'), meAt(5780, LANE1, { duration: 2, ease: 'power2.out' }), 'e')
        .to(meWheels, { rotation: '+=900', duration: 2, ease: 'power2.out' }, 'e')
        .to(rig, { s: 0.95, kx: -160, ky: 200, duration: 1.6, ease: 'power2.inOut' }, 'e+=2.2')
        .to(q('#beam'), { opacity: 0.9, duration: 0.5, yoyo: true, repeat: 3 }, 'e+=2.2')
        .to(q('#scanner'), { attr: { fill: '#7CE05A' }, duration: 0.2 }, 'e+=4')
        .to(q('#arm'), { rotation: 80, duration: 1.4, ease: 'back.out(1.6)' }, 'e+=4.2')
        .to(q('#me'), meAt(6700, LANE1, { duration: 2.4, ease: 'power1.in' }), 'e+=5.6')
        .to(meWheels, { rotation: '+=2000', duration: 2.4, ease: 'power1.in' }, 'e+=5.6')
        // 63–66 · inside and stopped: let go of the car and pull back to the whole building
        .addLabel('f', 63)
        // car is stopped at (6700, 760) with s .95, kx -160, ky 200: the same view as a free camera
        .set(rig, { mode: 0, fx: 6700 + 160 / 0.95, fy: 760 - 200 / 0.95 }, 'f')
        .to(rig, { fx: 7680, fy: 330, s: 0.5, duration: 3, ease: 'power2.inOut' }, 'f')
        .to(q('#arm'), { rotation: 0, duration: 1 }, 'f+=1')
        .set(q('#me-rear'), { opacity: 0 }, 0)
        // 66–69 · along the L0 aisle (in front of the parked cars) onto the lift
        .to(q('#me'), meAt(LIFT_X, FLOORS[0]!, { duration: 3, ease: 'power2.inOut' }), 'f+=3')
        .to(meWheels, { rotation: '+=4000', duration: 3, ease: 'power2.inOut' }, 'f+=3')
        // 69–72 · the lift carries you to Level 2
        .to(q('#lift'), { attr: { transform: `translate(0 ${FLOORS[MY_BAY.floor]})` }, duration: 3, ease: 'power1.inOut' }, 'f+=6')
        .to(q('#me'), meAt(LIFT_X, FLOORS[MY_BAY.floor]!, { duration: 3, ease: 'power1.inOut' }), 'f+=6')
        // 72 · turn round to face the bays (stopped)
        .set(q('.me-flip'), { attr: { transform: 'scale(-1 1)' } }, 'f+=9.2')
        // 72–76 · drive along the L2 aisle and stop in front of B-04
        .to(q('#me'), meAt(myBayX, FLOORS[MY_BAY.floor]!, { duration: 4, ease: 'power2.inOut' }), 'f+=9.4')
        .to(meWheels, { rotation: '+=3200', duration: 4, ease: 'power2.inOut' }, 'f+=9.4')
        // 76–78 · turn in: the side view swings round to the rear view, nose-in to the bay
        .to(q('.me-flip'), { attr: { transform: 'scale(0.05 1)' }, duration: 0.9, ease: 'power2.in' }, 'f+=13.6')
        .to(q('#me'), { opacity: 0, duration: 0.2 }, 'f+=14.4')
        .fromTo(q('#me-rear'), { opacity: 0, attr: { transform: `translate(${myBayX} ${FLOORS[MY_BAY.floor]! - 4}) scale(0.1 0.92)` } }, { opacity: 1, attr: { transform: `translate(${myBayX} ${FLOORS[MY_BAY.floor]! - 16}) scale(0.86 0.86)` }, duration: 1, ease: 'power2.out' }, 'f+=14.4')
        // 82–92 · parked: zoom to the bay, it lights up, confetti, you walk off
        .addLabel('g', 82)
        .to(rig, { fx: myBayX - 170, fy: FLOORS[MY_BAY.floor]! - 90, s: 1.05, duration: 4, ease: 'power2.inOut' }, 'g')
        .to(q('#my-bay'), { opacity: 1, duration: 1.5 }, 'g+=2')
        .fromTo(
          q('.cf'),
          { opacity: 1, x: 0, y: 0, rotation: 0 },
          { opacity: 0, x: () => gsap.utils.random(-520, 520), y: () => gsap.utils.random(-380, 60), rotation: () => gsap.utils.random(-540, 540), duration: 4, ease: 'power2.out', immediateRender: false },
          'g+=3',
        )
        .fromTo(q('#walker-me'), { opacity: 0, x: 0 }, { opacity: 1, x: 0, duration: 0.5 }, 'g+=3.5')
        .to(q('#walker-me'), { x: 600, duration: 5 }, 'g+=4')
        // 92–102 · pull back for the call to action
        .addLabel('h', 92)
        .to(rig, { fx: 7450, fy: 330, s: 0.42, duration: 8, ease: 'power2.inOut' }, 'h')
        .to({}, { duration: 2 });

      // ── motion physics: the body leans on its suspension, puffs of exhaust on pull-away ──
      const lean = q('.me-lean');
      const puff = q('.me-puff');
      gsap.set(lean, { transformOrigin: '50% 100%' });
      gsap.set(puff, { transformOrigin: '50% 50%' });
      const launch = (at: number) => {
        tl.fromTo(puff, { opacity: 0.9, scale: 0.4, x: 0 }, { opacity: 0, scale: 1.8, x: -50, duration: 1.4, ease: 'power1.out', immediateRender: false }, at)
          .to(lean, { rotation: -2.2, duration: 0.5, ease: 'power2.out' }, at)
          .to(lean, { rotation: 0, duration: 1, ease: 'power2.inOut' }, at + 0.5);
      };
      const brake = (at: number) => {
        tl.to(lean, { rotation: 2.6, duration: 0.45, ease: 'power2.in' }, at)
          .to(lean, { rotation: 0, y: 3, duration: 0.35, ease: 'power2.out' }, at + 0.45)
          .to(lean, { y: 0, duration: 0.6, ease: 'back.out(3)' }, at + 0.8);
      };
      launch(0.05);
      brake(11.4); // rolling up to the back of the jam
      launch(45); // out of the jam
      brake(55.8); // at the barrier
      launch(60.6); // through the barrier
      launch(66); // along L0 to the lift
      brake(68.2); // onto the lift
      launch(72.4); // off the lift on L2
      brake(75.6); // in front of the bay
      applyCam();
    },
    { scope: root, dependencies: [myCar.body, myCar.color], revertOnUpdate: true },
  );

  const mono = 'font-mono text-[11px] uppercase tracking-[0.18em]';
  const big = 'font-display uppercase leading-[0.86] text-[#16181D]';
  const capCls = (on: boolean) => cn('absolute transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]', on ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0');

  return (
    <div ref={root} className="relative h-[1400svh]" style={{ background: C.sky }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <World car={myCar} />

        {/* nav */}
        <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5 text-[#16181D]" aria-label="SmartPark home">
            <LogoMark className="size-7" />
            <span className="font-display text-[1.35rem] uppercase leading-none">SmartPark</span>
          </Link>
          <nav aria-label="Main" className={cn(mono, 'hidden items-center gap-7 text-[#16181D]/70 md:flex')}>
            <Link to="/" className="text-[#16181D]">Home</Link>
            <Link to="/book" className="hover:text-[#16181D]">Book</Link>
            {account.map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-[#16181D]">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/book" className={cn(mono, 'flex h-10 items-center gap-2 rounded-full bg-[#16181D] pl-4 pr-1.5 font-medium text-white')}>
              Book a bay
              <span className="flex size-7 items-center justify-center rounded-full bg-[#C8E35A] text-[#16181D]"><ArrowUpRight className="size-3.5" /></span>
            </Link>
            <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="flex size-10 items-center justify-center rounded-full border-2 border-[#16181D] text-[#16181D] md:hidden">
              <Menu className="size-4" />
            </button>
          </div>
        </header>
        {menu && (
          <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex flex-col bg-[#F4EFE6] px-5 py-5">
            <div className="flex items-center justify-between">
              <span className="font-display text-[1.35rem] uppercase">SmartPark</span>
              <button type="button" onClick={() => setMenu(false)} aria-label="Close menu" className="flex size-10 items-center justify-center rounded-full border-2 border-[#16181D]">
                <X className="size-4" />
              </button>
            </div>
            <nav aria-label="Mobile" className="mt-12 flex flex-col gap-2">
              {[['/', 'Home'], ['/book', 'Book a bay'], ...account.map((l) => [l.to, l.label]), ...(me.data ? [] : [['/register', 'Create account']])].map(([to, label]) => (
                <Link key={label} to={to!} onClick={() => setMenu(false)} className="border-b-2 border-[#16181D]/10 py-4 font-display text-[2.6rem] uppercase leading-none text-[#16181D]">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        )}

        {gate === 'waiting' && (
          <div className="absolute inset-0 z-30">
            {target && (
              <span aria-hidden className="pointer-events-none absolute size-24 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-4 border-[#C8E35A]" style={{ left: target.x, top: target.y }} />
            )}
            <div className="absolute bottom-8 left-5 flex flex-col items-start gap-3 sm:left-8">
              <p className={cn(mono, 'flex items-center gap-2 rounded-full bg-[#16181D] px-4 py-2 text-white')}>
                <Hand className="size-4 text-[#C8E35A]" /> Drag your ticket onto the scanner
              </p>
              <motion.div
                drag
                dragSnapToOrigin
                dragMomentum={false}
                whileDrag={{ scale: 1.06, rotate: -4 }}
                onDragEnd={(e) => {
                  // where the card actually is on screen (robust to page scroll and zoom)
                  const card = (e.target as Element | null)?.closest('[data-ticket]')?.getBoundingClientRect();
                  const scr = root.current?.querySelector('#scan-screen')?.getBoundingClientRect();
                  if (!card || !scr) return;
                  const hit = card.right > scr.left - 60 && card.left < scr.right + 60 && card.bottom > scr.top - 60 && card.top < scr.bottom + 60;
                  if (hit) scan();
                }}
                initial={{ y: 40, opacity: 0, rotate: -6 }}
                animate={{ y: 0, opacity: 1, rotate: -6 }}
                data-ticket
                className="w-[180px] cursor-grab touch-none select-none rounded-2xl bg-[#C8E35A] p-3 text-[#16181D] shadow-[0_24px_40px_-18px_rgb(22_24_29/0.7)] active:cursor-grabbing"
                aria-hidden
              >
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] opacity-60">SmartPark ticket</p>
                <div className="flex items-baseline justify-between">
                  <p className="font-display text-[2rem] leading-none">{STORY.bay}</p>
                  <p className="font-mono text-[9px] uppercase opacity-60">{STORY.levelName}</p>
                </div>
                <div className="mt-2 rounded-lg bg-white p-1.5"><Qr className="block aspect-square w-full" /></div>
              </motion.div>
              <button type="button" onClick={scan} className={cn(mono, 'rounded-full border-2 border-[#16181D] bg-[#FFFDF8] px-4 py-2 text-[#16181D]')}>
                Or tap to scan
              </button>
            </div>
          </div>
        )}

        {/* HUD */}
        <div className={cn(mono, 'absolute right-5 top-20 z-10 text-right text-[#16181D]/70 sm:right-8')}>
          <p><span className="font-display text-[2.2rem] leading-none tracking-normal text-[#16181D]">{clock}</span> pm</p>
          <p className="mt-1">Lap {lap} · Gulshan Ave</p>
        </div>

        <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(55%_65%_at_0%_25%,rgb(244_239_230/0.88),rgb(244_239_230/0.55)_45%,transparent_75%)]" />
        {/* captions: a few words per scene */}
        <div className="pointer-events-none absolute inset-0 z-10 px-5 sm:px-8">
          <div className={capCls(cap === 'hero')} style={{ left: 20, top: 96 }}>
            <h1 className={cn(big, 'text-[clamp(4rem,10vw,10.5rem)]')}>Stop<br /><span className="text-[#6B8A12]">circling.</span></h1>
            <p className={cn(mono, 'mt-4 text-[#16181D]/60')}>Scroll · {free != null ? `${free} bays free in Gulshan right now` : 'SmartPark Central, Gulshan 2'}</p>
          </div>
          <div className={capCls(cap === 'hero')} style={{ right: 20, top: 150 }}>
            <div className="pointer-events-auto w-[min(23rem,calc(100vw-2.5rem))] rounded-[26px] bg-[#FFFDF8]/85 p-3 shadow-[0_10px_30px_-18px_rgb(22_24_29/0.5)] backdrop-blur">
              <p className={cn(mono, 'px-1 text-[#16181D]/60')}>Pick your car, it stars in the story</p>
              <div role="radiogroup" aria-label="Body style" className="mt-2 flex flex-wrap gap-1.5">
                {CAR_BODIES.map((b) => (
                  <button key={b.body} type="button" role="radio" aria-checked={myCar.body === b.body} onClick={() => setMyCar({ ...myCar, body: b.body })} className={cn('h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors', myCar.body === b.body ? 'bg-[#16181D] text-white' : 'bg-[#16181D]/5 text-[#16181D] hover:bg-[#16181D]/10')}>
                    {b.label}
                  </button>
                ))}
              </div>
              <div role="radiogroup" aria-label="Colour" className="mt-2 flex flex-wrap gap-2 px-1">
                {CAR_COLORS.map((c) => (
                  <button key={c.color} type="button" role="radio" aria-checked={myCar.color === c.color} aria-label={c.label} onClick={() => setMyCar({ ...myCar, color: c.color })} className={cn('size-8 rounded-full ring-2 ring-offset-2 ring-offset-[#FFFDF8] transition-transform hover:scale-110', myCar.color === c.color ? 'ring-[#16181D]' : 'ring-transparent')} style={{ background: c.color, boxShadow: 'inset 0 0 0 1px rgb(22 24 29 / 0.15)' }} />
                ))}
              </div>
            </div>
          </div>
          <div className={capCls(cap === 'lap')} style={{ left: 20, top: 110 }}>
            <h2 className={cn(big, 'text-[clamp(3rem,7vw,7rem)]')}>Third lap.<br /><span className="text-[#E5502F]">Still full.</span></h2>
          </div>
          <div className={capCls(cap === 'drive')} style={{ left: 20, top: 110 }}>
            <h2 className={cn(big, 'text-[clamp(3rem,7vw,7rem)]')}>Booked.<br />Now just drive.</h2>
          </div>
          <div className={capCls(cap === 'scan')} style={{ left: 20, top: 110 }}>
            {gate === 'waiting' ? (
              <h2 className={cn(big, 'text-[clamp(3rem,7vw,7rem)]')}>Your ticket<br /><span className="text-[#6B8A12]">is the key.</span></h2>
            ) : (
              <h2 className={cn(big, 'text-[clamp(3rem,7vw,7rem)]')}>Scan.<br /><span className="text-[#6B8A12]">Barrier’s up.</span></h2>
            )}
          </div>
          <div className={capCls(cap === 'climb')} style={{ left: 20, top: 110 }}>
            <h2 className={cn(big, 'text-[clamp(3rem,7vw,7rem)]')}>Straight up<br />to Level 2.</h2>
          </div>
          <div className={capCls(cap === 'parked')} style={{ left: 20, bottom: 40 }}>
            <h2 className={cn(big, 'text-[clamp(4rem,10vw,10rem)]')}>B-04.<br /><span className="text-[#6B8A12]">Parked.</span></h2>
            <p className="mt-3 text-[18px] text-[#16181D]/70">Zero laps. Go eat.</p>
          </div>
          <div className={cn(capCls(cap === 'cta'), 'flex flex-wrap items-end justify-between gap-6')} style={{ left: 20, right: 20, bottom: 40 }}>
            <h2 className={cn(big, 'text-[clamp(4rem,11vw,11rem)]')}>Your turn.</h2>
            <div className="pointer-events-auto flex flex-wrap gap-3">
              <Link to="/book" tabIndex={cap === 'cta' ? 0 : -1} className={cn(mono, 'flex h-14 items-center gap-2 rounded-full bg-[#16181D] px-7 font-medium text-white')}>
                Book a bay <ArrowUpRight className="size-4 text-[#C8E35A]" />
              </Link>
              <Link to="/zones" tabIndex={cap === 'cta' ? 0 : -1} className={cn(mono, 'flex h-14 items-center rounded-full border-2 border-[#16181D] px-7 text-[#16181D]')}>
                See the zones
              </Link>
            </div>
          </div>

          {/* the phone, and what's happening on it, narrated on the left */}
          {(() => {
            const on = phoneT >= 0;
            const t = Math.max(0, phoneT);
            const { beat, local } = phoneBeat(t);
            const [l1, l2] = phoneNarration(t, total);
            return (
              <>
                <div className={capCls(on)} style={{ left: 20, top: 110 }}>
                  <p className={cn(mono, 'text-[#16181D]/60')}>6:4{Math.min(9, 1 + beat * 2)} pm · still stuck · Open SmartPark</p>
                  <h2 key={l1 + l2} className={cn(big, 'mt-3 animate-[ex-pop_420ms_cubic-bezier(0.16,1,0.3,1)] text-[clamp(2.8rem,6.5vw,6.5rem)]')}>
                    {l1}
                    {l2 && (
                      <>
                        <br />
                        <span className="text-[#6B8A12]">{l2}</span>
                      </>
                    )}
                  </h2>
                  <ol className={cn(mono, 'mt-6 grid gap-2.5')}>
                    {STEPS.map((step, i) => {
                      const done = i < beat || (i === beat && local >= (i === 2 ? 0.85 : i === 3 ? 0.7 : 0.55));
                      const now = i === beat && !done;
                      return (
                        <li key={step} className={cn('flex items-center gap-3 transition-colors duration-300', done ? 'text-[#16181D]' : now ? 'text-[#16181D]' : 'text-[#16181D]/35')}>
                          <span className={cn('flex size-5 items-center justify-center rounded-full border-2 text-[10px] transition-all duration-300', done ? 'border-[#6B8A12] bg-[#C8E35A]' : now ? 'border-[#16181D]' : 'border-[#16181D]/25')}>
                            {done ? '✓' : now ? <span className="size-1.5 animate-pulse rounded-full bg-[#16181D]" /> : ''}
                          </span>
                          {step}
                        </li>
                      );
                    })}
                  </ol>
                </div>
                <div className={cn('absolute right-5 top-1/2 -translate-y-1/2 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:right-[8vw]', on ? 'translate-x-0 opacity-100' : 'translate-x-24 opacity-0')}>
                  <BookingPhone t={t} total={total} zones={phoneZones} />
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
