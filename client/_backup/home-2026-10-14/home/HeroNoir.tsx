import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { useFacility, useMe } from '@/api/queries';
import { defaultInterval } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/logo';
import { gsap, ScrollTrigger, useGSAP } from '@/motion/gsap';
import { webglAvailable } from '@/three/studio';
import type { HeroWorld } from '@/three/hero-world';
import { homeFor } from '@/layouts/guards';

const LIME = '#C8E35A';
const LINES = ['Park', 'like you', 'own', 'Gulshan.'];

function useDhakaClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now);
}

/**
 * The home opening. A loader counts the bay in, wipes away, and the WebGL scene plays its
 * opening shot (lines draw, lights strike, camera swoops) while the headline rises.
 * After that the car follows the cursor; scrolling drives it out of frame.
 */
export function HeroNoir() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const loader = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const world = useRef<HeroWorld | null>(null);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false);
  const [noGl] = useState(() => !webglAvailable());
  const me = useMe();
  const clock = useDhakaClock();
  const when = useMemo(() => defaultInterval(), []);
  const facility = useFacility({ startAt: when.start.toISOString(), endAt: when.end.toISOString(), vehicleType: 'CAR' });
  const free = facility.data?.zones.reduce((s, z) => s + (z.availableSpaces ?? 0), 0);
  const dashboard = me.data ? homeFor(me.data.role) : '/login?next=%2Fdashboard';

  // build the world
  useEffect(() => {
    if (noGl || !canvas.current) return void setReady(true);
    let alive = true;
    void import('@/three/hero-world').then(async ({ createHeroWorld }) => {
      const w = await createHeroWorld(canvas.current!);
      if (!alive) return w.dispose();
      world.current = w;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) w.setIntro(1);
      const size = () => w.resize(canvas.current!.clientWidth, canvas.current!.clientHeight);
      size();
      const ro = new ResizeObserver(size);
      ro.observe(canvas.current!);
      const io = new IntersectionObserver(([e]) => (e!.isIntersecting ? w.start() : w.stop()));
      io.observe(canvas.current!);
      const move = (e: PointerEvent) => w.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
      window.addEventListener('pointermove', move, { passive: true });
      cleanup = () => {
        ro.disconnect();
        io.disconnect();
        window.removeEventListener('pointermove', move);
        w.dispose();
      };
      setReady(true);
    });
    let cleanup = () => {};
    return () => {
      alive = false;
      cleanup();
      world.current = null;
    };
  }, [noGl]);

  // loader count + opening
  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let seen = false;
      try {
        seen = sessionStorage.getItem('sp-intro') === '1';
      } catch {
        /* storage unavailable */
      }
      const count = { v: 0 };
      const set = () => counter.current && (counter.current.textContent = String(Math.round(count.v)).padStart(3, '0'));
      const tl = gsap.timeline({ paused: true });
      if (reduce) {
        gsap.set(loader.current, { autoAlpha: 0 });
        gsap.set('.hn-line', { yPercent: 0, y: 0 });
        gsap.set('.hn-hud', { autoAlpha: 1 });
        world.current?.setIntro(1);
        setLive(true);
        return;
      }
      gsap.to(count, { v: 92, duration: seen ? 0.5 : 1.6, ease: 'power2.out', onUpdate: set });
      const proxy = { t: 0 };
      tl.to(count, { v: 100, duration: 0.35, ease: 'power1.in', onUpdate: set })
        .to('.hn-count', { yPercent: -110, duration: 0.6, ease: 'power3.in' })
        .to('.hn-bar', { scaleX: 1, duration: 0.6, ease: 'power3.inOut' }, '<')
        .to(loader.current, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1, ease: 'power4.inOut' }, '-=0.1')
        .to(proxy, { t: 1, duration: seen ? 2.2 : 3.4, ease: 'none', onUpdate: () => world.current?.setIntro(proxy.t) }, '<-0.2')
        .fromTo('.hn-line', { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 1.2, ease: 'expo.out', stagger: 0.09 }, seen ? '<0.9' : '<1.6')
        .fromTo('.hn-hud', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.05, ease: 'power2.out' }, '<0.4')
        .call(() => {
          setLive(true);
          try {
            sessionStorage.setItem('sp-intro', '1');
          } catch {
            /* ignore */
          }
        });
      (root.current as HTMLElement & { __play?: () => void }).__play = () => tl.play();
      // finish hook for automated screenshots
      const finish = () => tl.progress(1);
      window.addEventListener('sp:motion-finish', finish);

      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (self) => world.current?.setScroll(self.progress),
      });
      gsap.to('.hn-title', { yPercent: -18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
      return () => window.removeEventListener('sp:motion-finish', finish);
    },
    { scope: root },
  );

  // start the opening once the world is ready
  useEffect(() => {
    if (!ready) return;
    const play = (root.current as (HTMLElement & { __play?: () => void }) | null)?.__play;
    const id = window.setTimeout(() => play?.(), 250);
    return () => window.clearTimeout(id);
  }, [ready]);

  const hud = 'hn-hud invisible font-mono text-[11px] uppercase leading-relaxed tracking-[0.16em] text-white/55';

  return (
    <section ref={root} aria-labelledby="hn-title" className="relative h-[100svh] min-h-[640px] overflow-hidden bg-[#0E0F12] text-white">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      {noGl && <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_50%_at_60%_60%,rgb(210_255_0/0.12),transparent_70%)]" />}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(14_15_18/0.55),transparent_22%,transparent_60%,rgb(14_15_18/0.85))]" />

      {/* nav */}
      <header className="hn-hud invisible absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5" aria-label="SmartPark home">
          <LogoMark className="size-7" />
          <span className="font-display text-[1.35rem] uppercase leading-none tracking-[0.02em]">SmartPark</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-7 font-mono text-[11px] uppercase tracking-[0.18em] text-white/70 md:flex">
          <Link to="/book" className="transition-colors hover:text-white">/ Book</Link>
          <Link to="/zones" className="transition-colors hover:text-white">/ Zones</Link>
          <Link to={dashboard} className="transition-colors hover:text-white">/ {me.data ? 'Dashboard' : 'Sign in'}</Link>
        </nav>
        <Link to="/book" className="group flex h-10 items-center gap-2 rounded-full pl-4 pr-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#0E0F12] transition-transform hover:scale-[1.03]" style={{ background: LIME }}>
          Book a bay
          <span className="flex size-7 items-center justify-center rounded-full bg-[#0E0F12] text-white transition-transform group-hover:rotate-45"><ArrowUpRight className="size-3.5" /></span>
        </Link>
      </header>

      {/* corner readouts */}
      <div className="pointer-events-none absolute left-5 top-24 z-10 sm:left-8">
        <p className={hud}>23.7925° N<br />90.4146° E</p>
      </div>
      <div className="pointer-events-none absolute right-5 top-24 z-10 text-right sm:right-8">
        <p className={hud}>
          Dhaka <span className="text-white tabular">{clock}</span>
          <span className="hidden sm:inline">
            <br />
            SmartPark Central · L2 / B-04
          </span>
        </p>
      </div>

      {/* headline */}
      <div className="hn-title absolute inset-x-0 bottom-0 z-10 px-5 pb-24 sm:px-8 sm:pb-16">
        <h1 id="hn-title" className="font-display uppercase leading-[0.84] tracking-[-0.01em] text-[clamp(4.2rem,13vw,13.5rem)]">
          {LINES.map((l, i) => (
            <span key={l} className="block overflow-hidden">
              <span className="hn-line block" style={{ transform: 'translateY(110%)', color: i === LINES.length - 1 ? LIME : undefined }}>
                {l}
              </span>
            </span>
          ))}
        </h1>
      </div>
      <div className="absolute bottom-6 right-5 z-10 flex max-w-[16rem] flex-col items-end gap-4 text-right sm:bottom-16 sm:right-8">
        <p className={cn(hud, 'hidden normal-case tracking-normal text-[13px] leading-snug text-white/70 sm:block')}>
          One building in Gulshan 2. Seven zones. Every bay bookable to the minute, with a QR ticket that opens the barrier.
        </p>
        <p className={cn(hud, 'flex items-center gap-2')}>
          <span className="relative flex size-1.5"><span className="absolute inset-0 animate-ping rounded-full" style={{ background: LIME }} /><span className="size-1.5 rounded-full" style={{ background: LIME }} /></span>
          Live · {free ?? '—'} free · next 2h
        </p>
        <p className={cn(hud, 'flex items-center gap-2 text-white/40')}>
          Scroll <ArrowDown className={cn('size-3', live && 'animate-bounce')} />
        </p>
      </div>

      {/* loader */}
      <div ref={loader} className="absolute inset-0 z-50 flex flex-col justify-between bg-[#0A0B0D] px-5 py-6 sm:px-8 [clip-path:inset(0%_0%_0%_0%)]" role="status" aria-label="Loading">
        <div className="flex justify-between font-mono text-[11px] uppercase tracking-[0.18em] text-white/45">
          <span>SmartPark Central</span>
          <span>Gulshan 2 · Dhaka</span>
        </div>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">Bay 04 — preparing your space</p>
          <div className="mt-2 overflow-hidden">
            <span ref={counter} className="hn-count block font-display text-[clamp(6rem,22vw,22rem)] leading-[0.8] tabular" style={{ color: LIME }}>
              000
            </span>
          </div>
          <div className="mt-6 h-px bg-white/10">
            <div className="hn-bar h-px origin-left scale-x-0" style={{ background: LIME }} />
          </div>
        </div>
      </div>
    </section>
  );
}
