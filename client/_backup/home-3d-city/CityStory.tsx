import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { useFacility, useMe } from '@/api/queries';
import { defaultInterval } from '@/lib/datetime';
import { rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/logo';
import { gsap, ScrollTrigger, useGSAP } from '@/motion/gsap';
import { webglAvailable } from '@/three/studio';
import { ACCENT, type CityWorld } from '@/three/city-world';
import { homeFor } from '@/layouts/guards';

const display = 'font-display uppercase leading-[0.84] tracking-[-0.005em]';
const mono = 'font-mono text-[11px] uppercase tracking-[0.18em]';

/** Chapter windows over the scroll (0..1). */
const CH = [
  { from: 0, to: 0.07 }, // stop circling
  { from: 0.07, to: 0.16 }, // dhaka moves
  { from: 0.16, to: 0.26 }, // third lap
  { from: 0.26, to: 0.4 }, // the phone
  { from: 0.4, to: 0.51 }, // one place to land
  { from: 0.51, to: 0.6 }, // scan
  { from: 0.6, to: 0.74 }, // every light is a bay
  { from: 0.74, to: 0.88 }, // B-04
  { from: 0.88, to: 1.01 }, // your turn
];

/** The booking, as it happens on the phone. */
function Phone({ step, rate }: { step: number; rate: string }) {
  return (
    <div className="w-[min(260px,62vw)] rounded-[38px] bg-[#0A0B0E] p-2.5 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)] ring-1 ring-white/15">
      <div className="relative h-[460px] overflow-hidden rounded-[30px] bg-[#F3F1EC] text-[#0E0F12]">
        <div className="mx-auto mt-2 h-5 w-20 rounded-full bg-[#0A0B0E]" />
        {/* 0: zones */}
        <div className={cn('absolute inset-x-4 top-12 transition-all duration-500', step === 0 ? 'opacity-100' : '-translate-x-6 opacity-0')}>
          <p className="font-display text-[1.6rem] uppercase leading-none">Where to?</p>
          {['Ground · Express', 'Level 1', 'Level 2', 'Rooftop'].map((z, i) => (
            <div key={z} className={cn('mt-2 flex items-center justify-between rounded-2xl px-3 py-3 text-[13px] font-medium', i === 2 ? 'bg-[#0E0F12] text-white' : 'bg-black/5')}>
              {z}
              <span className={cn('font-mono text-[10px]', i === 2 ? 'text-[#C8E35A]' : 'text-black/40')}>{[8, 10, 12, 14][i]} free</span>
            </div>
          ))}
        </div>
        {/* 1: bay */}
        <div className={cn('absolute inset-x-4 top-12 transition-all duration-500', step === 1 ? 'opacity-100' : step < 1 ? 'translate-x-6 opacity-0' : '-translate-x-6 opacity-0')}>
          <p className="font-display text-[1.6rem] uppercase leading-none">Pick a bay</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {Array.from({ length: 16 }, (_, i) => (
              <div key={i} className={cn('flex h-12 items-end justify-center rounded-lg pb-1 font-mono text-[9px]', i === 3 ? 'bg-[#C8E35A] text-[#0E0F12]' : [1, 2, 6, 9, 10, 13].includes(i) ? 'bg-black/10 text-black/25' : 'bg-black/5 text-black/50')}>
                B-{String(i + 1).padStart(2, '0')}
              </div>
            ))}
          </div>
        </div>
        {/* 2: pay */}
        <div className={cn('absolute inset-x-4 top-12 transition-all duration-500', step === 2 ? 'opacity-100' : step < 2 ? 'translate-x-6 opacity-0' : '-translate-x-6 opacity-0')}>
          <p className="font-display text-[1.6rem] uppercase leading-none">Pay</p>
          <div className="mt-4 space-y-2 text-[13px]">
            <div className="flex justify-between"><span className="text-black/50">Bay</span><span>L2 · B-04</span></div>
            <div className="flex justify-between"><span className="text-black/50">Stay</span><span>2 hours</span></div>
            <div className="flex items-baseline justify-between border-t border-black/10 pt-3"><span>Total</span><span className="font-display text-[2rem]">{rate}</span></div>
          </div>
          <div className="mt-6 flex h-12 items-center justify-center rounded-full bg-[#0E0F12] text-[13px] font-medium text-white">Pay now</div>
        </div>
        {/* 3: ticket */}
        <div className={cn('absolute inset-x-4 top-12 transition-all duration-500', step === 3 ? 'opacity-100' : 'translate-x-6 opacity-0')}>
          <p className="font-display text-[1.6rem] uppercase leading-none">You’re in ✓</p>
          <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-black/40">SmartPark ticket</p>
            <p className="font-display text-[2.4rem] leading-none">B-04</p>
            <div className="mt-3 grid grid-cols-9 gap-[2px]">
              {Array.from({ length: 81 }, (_, i) => <span key={i} className={cn('aspect-square rounded-[1px]', (i * 7 + (i % 5) * 3) % 3 === 0 ? 'bg-[#0E0F12]' : '')} />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Chapter({ on, className, children }: { on: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!on}
      className={cn('absolute transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]', on ? 'translate-y-0 opacity-100 blur-0' : 'pointer-events-none translate-y-8 opacity-0 blur-sm', className)}
    >
      {children}
    </div>
  );
}

/**
 * "Stop circling." The home page is one WebGL world (night-time Gulshan) on a sticky stage;
 * scrolling flies the camera from the city's traffic to SmartPark Central, pulls the
 * building apart floor by floor (each bay lit from live data) and lands on bay B-04.
 */
export function CityStory() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<CityWorld | null>(null);
  const loader = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(0);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [noGl] = useState(() => !webglAvailable());
  const me = useMe();
  const when = useMemo(() => defaultInterval(), []);
  const facility = useFacility({ startAt: when.start.toISOString(), endAt: when.end.toISOString(), vehicleType: 'CAR' });
  const zones = facility.data?.zones;
  const byLevel = [3, 2, 1, 0].map((lv) => {
    const zs = (zones ?? []).filter((z) => z.level === lv);
    return { lv, free: zs.reduce((s, z) => s + (z.availableSpaces ?? 0), 0), total: zs.reduce((s, z) => s + z.totalSpaces, 0) };
  });
  const totalFree = byLevel.reduce((s, l) => s + l.free, 0);
  const zoneB = zones?.find((z) => z.code === 'B');
  const dashboard = me.data ? homeFor(me.data.role) : '/login?next=%2Fdashboard';

  // world
  useEffect(() => {
    if (noGl || !canvas.current) return void setReady(true);
    let alive = true;
    let cleanup = () => {};
    void import('@/three/city-world').then(({ createCityWorld }) => {
      if (!alive || !canvas.current) return;
      const w = createCityWorld(canvas.current);
      world.current = w;
      const size = () => w.resize(canvas.current!.clientWidth, canvas.current!.clientHeight);
      size();
      const ro = new ResizeObserver(size);
      ro.observe(canvas.current);
      const io = new IntersectionObserver(([e]) => (e!.isIntersecting ? w.start() : w.stop()));
      io.observe(canvas.current);
      cleanup = () => {
        ro.disconnect();
        io.disconnect();
        w.dispose();
      };
      setReady(true);
    });
    return () => {
      alive = false;
      cleanup();
      world.current = null;
    };
  }, [noGl]);

  // live data → bays
  useEffect(() => {
    if (!zones || !world.current) return;
    world.current.setZones(zones.map((z) => ({ level: z.level, free: z.availableSpaces ?? 0, total: z.suitableSpaces || z.totalSpaces })));
  }, [zones, ready]);

  // scroll → story
  useGSAP(
    () => {
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onRefresh: (self) => apply(self.progress),
        onUpdate: (self) => apply(self.progress),
      });
      function apply(p: number) {
        world.current?.update(p);
        if (rail.current) rail.current.style.transform = `scaleY(${p})`;
        let i = CH.findIndex((c) => p >= c.from && p < c.to);
        if (i < 0) i = CH.length - 1;
        setChapter(i);
        const c = CH[i]!;
        // phone and scanner steps advance within their chapter
        setStep(Math.min(3, Math.floor(((p - c.from) / (c.to - c.from)) * 4)));
      }
    },
    { scope: root },
  );

  // loader
  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const n = { v: 0 };
      const set = () => counter.current && (counter.current.textContent = String(Math.round(n.v)).padStart(3, '0'));
      if (reduce) return void gsap.set(loader.current, { autoAlpha: 0 });
      gsap.to(n, { v: 86, duration: 1.4, ease: 'power2.out', onUpdate: set });
      const out = () =>
        gsap
          .timeline()
          .to(n, { v: 100, duration: 0.4, onUpdate: set })
          .to('.cs-count', { yPercent: -110, duration: 0.6, ease: 'power3.in' })
          .to(loader.current, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1, ease: 'power4.inOut' }, '-=0.1')
          .fromTo('.cs-hero', { yPercent: 110 }, { yPercent: 0, duration: 1.2, stagger: 0.1, ease: 'expo.out' }, '-=0.5');
      (root.current as HTMLDivElement & { __out?: () => void }).__out = out;
      const finish = () => gsap.globalTimeline.getChildren(true, true, false).forEach((t) => t.progress(1));
      window.addEventListener('sp:motion-finish', finish);
      return () => window.removeEventListener('sp:motion-finish', finish);
    },
    { scope: root },
  );
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => (root.current as (HTMLDivElement & { __out?: () => void }) | null)?.__out?.(), 900);
    return () => window.clearTimeout(id);
  }, [ready]);

  return (
    <div ref={root} className="relative h-[1300svh] bg-[#0A0B0E] text-white">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
        {noGl && <div aria-hidden className="absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_60%,rgb(200_227_90/0.12),transparent_70%)]" />}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_45%,transparent_55%,rgb(10_11_14/0.85))]" />

        {/* nav */}
        <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="SmartPark home">
            <LogoMark className="size-7" />
            <span className="font-display text-[1.35rem] uppercase leading-none">SmartPark</span>
          </Link>
          <nav aria-label="Main" className={cn(mono, 'hidden items-center gap-7 text-white/65 md:flex')}>
            <Link to="/book" className="hover:text-white">/ Book</Link>
            <Link to="/zones" className="hover:text-white">/ Zones</Link>
            <Link to={dashboard} className="hover:text-white">/ {me.data ? 'Dashboard' : 'Sign in'}</Link>
          </nav>
          <Link to="/book" className={cn(mono, 'group flex h-10 items-center gap-2 rounded-full pl-4 pr-1.5 font-medium text-[#0A0B0E]')} style={{ background: ACCENT }}>
            Book a bay
            <span className="flex size-7 items-center justify-center rounded-full bg-[#0A0B0E] text-white transition-transform group-hover:rotate-45"><ArrowUpRight className="size-3.5" /></span>
          </Link>
        </header>

        {/* chapters */}
        <div className="pointer-events-none absolute inset-0 z-10 px-5 sm:px-8">
          <Chapter on={chapter === 0} className="inset-x-5 bottom-14 sm:inset-x-8 sm:bottom-12">
            <h1 className={cn(display, 'text-[clamp(4.5rem,13vw,15rem)]')}>
              <span className="block overflow-hidden"><span className="cs-hero block">Stop</span></span>
              <span className="block overflow-hidden"><span className="cs-hero block" style={{ color: ACCENT }}>circling.</span></span>
            </h1>
            <div className={cn(mono, 'mt-6 flex flex-wrap items-center justify-between gap-4 text-white/55')}>
              <span>SmartPark Central · Gulshan 2 · Dhaka</span>
              <span className="flex items-center gap-2"><span className="size-1.5 rounded-full" style={{ background: ACCENT }} />{zones ? `${totalFree} bays free right now` : 'Counting bays…'}</span>
              <span className="flex items-center gap-2">Scroll <ArrowDown className="size-3 animate-bounce" /></span>
            </div>
          </Chapter>

          <Chapter on={chapter === 1} className="left-5 top-1/2 -translate-y-1/2 sm:left-8">
            <p className={cn(mono, 'text-white/50')}>01</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(3rem,8vw,8.5rem)]')}>Dhaka never<br />stops moving.</h2>
            <p className="mt-4 text-[18px] text-white/60">…mostly looking for parking.</p>
          </Chapter>

          <Chapter on={chapter === 2} className="left-5 top-24 sm:left-8">
            <p className={cn(mono, 'text-white/50')}>02 · 6:41 pm · Gulshan Avenue</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(3rem,8vw,8.5rem)]')}>Third lap.<br /><span style={{ color: ACCENT }}>Again.</span></h2>
            <p className="mt-4 text-[18px] text-white/60">That lime one’s you.</p>
          </Chapter>

          <Chapter on={chapter === 3} className="inset-x-5 top-24 bottom-10 flex items-center justify-between gap-6 sm:inset-x-8">
            <div className="hidden sm:block">
              <p className={cn(mono, 'text-white/50')}>03 · still stuck</p>
              <h2 className={cn(display, 'mt-3 text-[clamp(3rem,7vw,7.5rem)]')}>Open<br /><span style={{ color: ACCENT }}>SmartPark.</span></h2>
              <ol className={cn(mono, 'mt-6 grid gap-2 text-white/40')}>
                {['Pick a zone', 'Pick a bay', 'Pay', 'Get your ticket'].map((t, i) => (
                  <li key={t} className={cn('flex items-center gap-3 transition-colors', i <= step && 'text-white')}>
                    <span className="h-px w-6" style={{ background: i <= step ? ACCENT : 'rgb(255 255 255 / 0.2)' }} />
                    {t}
                  </li>
                ))}
              </ol>
            </div>
            <div className="ml-auto mr-0 sm:mr-[6vw]">
              <Phone step={step} rate={zoneB?.minRate ? rate(Number(zoneB.minRate) * 2) : '৳140'} />
            </div>
          </Chapter>

          <Chapter on={chapter === 4} className="bottom-16 right-5 text-right sm:right-8">
            <p className={cn(mono, 'text-white/50')}>04 · booked</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(3rem,8vw,8.5rem)]')}>Now just<br /><span style={{ color: ACCENT }}>drive there.</span></h2>
          </Chapter>

          <Chapter on={chapter === 5} className="left-5 top-24 sm:left-8">
            <p className={cn(mono, 'text-white/50')}>05 · SmartPark Central</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(3rem,8vw,8.5rem)]')}>Scan.<br /><span style={{ color: ACCENT }}>{step >= 1 ? 'Barrier’s up.' : 'Beep…'}</span></h2>
            <div className="mt-6 flex items-center gap-4">
              <div className="grid size-20 grid-cols-7 gap-[2px] rounded-xl bg-white p-2">
                {Array.from({ length: 49 }, (_, i) => <span key={i} className={cn('rounded-[1px]', (i * 5 + (i % 4) * 7) % 3 === 0 ? 'bg-[#0A0B0E]' : '')} />)}
              </div>
              <p className={cn(mono, step >= 1 ? 'text-[#7CE05A]' : 'text-white/50')}>{step >= 1 ? '✓ Ticket accepted' : 'Reading ticket…'}</p>
            </div>
          </Chapter>

          <Chapter on={chapter === 6} className="left-5 top-24 sm:left-8">
            <p className={cn(mono, 'text-white/50')}>06 · inside</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(3rem,7vw,7.5rem)]')}>Every light<br />is a bay.</h2>
            <ul className={cn(mono, 'mt-6 grid gap-2 text-white/70')}>
              {byLevel.map((l) => (
                <li key={l.lv} className="flex items-center gap-3">
                  <span className="w-6 text-white/40">L{l.lv}</span>
                  <span className="h-[3px] w-28 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full" style={{ width: `${l.total ? (l.free / l.total) * 100 : 0}%`, background: ACCENT }} /></span>
                  <span className="tabular">{zones ? `${l.free} free` : '—'}</span>
                </li>
              ))}
            </ul>
            <p className={cn(mono, 'mt-4 flex gap-4 text-white/45')}>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: ACCENT }} />free</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-[#3A3F4A]" />taken</span>
              <span>live · next 2h</span>
            </p>
          </Chapter>

          <Chapter on={chapter === 7} className="bottom-16 left-5 sm:left-8">
            <p className={cn(mono, 'text-white/50')}>07 · 6:59 pm</p>
            <h2 className={cn(display, 'mt-3 text-[clamp(4rem,11vw,12rem)]')}>B-04.<br /><span style={{ color: ACCENT }}>Parked.</span></h2>
            <p className="mt-4 text-[18px] text-white/60">Zero laps. Go eat.</p>
          </Chapter>

          <Chapter on={chapter === 8} className="inset-x-5 bottom-16 flex flex-wrap items-end justify-between gap-8 sm:inset-x-8">
            <h2 className={cn(display, 'text-[clamp(4rem,12vw,13rem)]')}>Your turn.</h2>
            <div className="pointer-events-auto flex flex-wrap gap-3">
              <Link to="/book" className={cn(mono, 'flex h-14 items-center gap-2 rounded-full px-7 font-medium text-[#0A0B0E]')} style={{ background: ACCENT }} tabIndex={chapter === 8 ? 0 : -1}>
                Book a bay <ArrowUpRight className="size-4" />
              </Link>
              <Link to="/zones" className={cn(mono, 'flex h-14 items-center rounded-full border border-white/20 px-7 text-white hover:border-white/50')} tabIndex={chapter === 8 ? 0 : -1}>
                See the zones
              </Link>
            </div>
          </Chapter>
        </div>

        {/* progress rail */}
        <div aria-hidden className="absolute right-3 top-1/2 z-10 hidden h-40 w-px -translate-y-1/2 bg-white/10 sm:block">
          <div ref={rail} className="h-full w-px origin-top" style={{ background: ACCENT, transform: 'scaleY(0)' }} />
        </div>

        {/* loader */}
        <div ref={loader} role="status" aria-label="Loading" className="absolute inset-0 z-50 flex flex-col justify-end bg-[#08090B] px-5 py-8 sm:px-8 [clip-path:inset(0%_0%_0%_0%)]">
          <p className={cn(mono, 'text-white/45')}>Finding you a spot in Gulshan</p>
          <div className="mt-2 overflow-hidden">
            <span ref={counter} className="cs-count block font-display text-[clamp(6rem,22vw,22rem)] leading-[0.8] tabular" style={{ color: ACCENT }}>000</span>
          </div>
        </div>
      </div>
    </div>
  );
}
