import { useRef } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import Magnet from '@/components/reactbits/Magnet';
import { gsap, MOTION_OK, useGSAP } from '@/motion/gsap';
import { RULES } from './Closing';
import { ACCENT, display, label } from './noir';

/** Rules as a moving ticker and a numbered grid, then the questions. */
export function Rules() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from('.rl-cell', { opacity: 0, y: 40, stagger: 0.07, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '.rl-grid', start: 'top 80%' } });
        gsap.utils.toArray<HTMLElement>('.rl-num').forEach((el) => {
          const end = Number(el.dataset.v);
          const o = { v: 0 };
          gsap.to(o, { v: end, duration: 1.4, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 85%' }, onUpdate: () => (el.textContent = String(Math.round(o.v))) });
        });
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} id="faq" aria-labelledby="rules-title" className="relative border-t border-white/[0.06] py-24 sm:py-32">
      <div className="grid gap-14 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div>
          <p className={label}>/ 05 — The small print</p>
          <h2 id="rules-title" className={cn('mt-5 text-[clamp(3rem,6.5vw,6.5rem)] text-white', display)}>It’s not<br />that small.</h2>
        </div>
        <div className="rl-grid grid grid-cols-2 gap-px self-start overflow-hidden rounded-[28px] border border-white/[0.08] bg-white/[0.08]">
          {RULES.map((r) => (
            <div key={r.label} className="rl-cell bg-[#111317] p-6 sm:p-8">
              <p className="flex items-baseline gap-2">
                <span className={cn('rl-num text-[4rem] text-white sm:text-[5.5rem]', display)} data-v={r.value}>{r.value}</span>
                <span className="font-mono text-[12px] uppercase tracking-[0.14em]" style={{ color: ACCENT }}>{r.unit}</span>
              </p>
              <p className="mt-3 text-[15px] font-medium text-white">{r.label}</p>
              
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The last word: a giant wordmark that assembles as you arrive, and one button. */
export function Finale() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.fromTo('.fn-char', { yPercent: 105 }, { yPercent: 0, stagger: 0.035, ease: 'expo.out', duration: 1.2, scrollTrigger: { trigger: root.current, start: 'top 75%' } });
      });
    },
    { scope: root },
  );
  const word = 'BOOK BAY 04';
  return (
    <section ref={root} aria-labelledby="finale-title" className="relative overflow-hidden border-t border-white/[0.06] px-5 pb-16 pt-28 sm:px-8 sm:pt-40">
      <p className={label}>/ 06 — Your turn</p>
      <h2 id="finale-title" aria-label={word} className={cn('mt-8 flex flex-wrap text-[clamp(4.5rem,15.5vw,17rem)] leading-[0.82] text-white', display)}>
        {word.split('').map((c, i) => (
          <span key={i} aria-hidden className="inline-block overflow-hidden">
            <span className="fn-char inline-block" style={i >= 9 ? { color: ACCENT } : undefined}>{c === ' ' ? ' ' : c}</span>
          </span>
        ))}
      </h2>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-8">
        <span />
        <Magnet padding={120} magnetStrength={3}>
        <Link to="/book" className="group flex size-40 items-center justify-center rounded-full text-center font-mono text-[12px] font-medium uppercase tracking-[0.16em] text-[#0E0F12] sm:size-48" style={{ background: ACCENT }}>
          <span className="flex flex-col items-center gap-2">
            Let’s park
            <ArrowUpRight className="size-5 transition-transform group-hover:rotate-45" />
          </span>
        </Link>
        </Magnet>
      </div>
    </section>
  );
}
