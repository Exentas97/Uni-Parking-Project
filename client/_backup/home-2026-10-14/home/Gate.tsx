import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, QrCode, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ACCENT, display, label } from './noir';

/**
 * The signature moment: drag your ticket to the scanner and the barrier lifts.
 * Keyboard and touch users get a plain "Scan ticket" button that does the same.
 */
export function Gate() {
  const reduce = useReducedMotion();
  const scanner = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);

  const hit = (x: number, y: number) => {
    const r = scanner.current?.getBoundingClientRect();
    return !!r && x > r.left - 60 && x < r.right + 60 && y > r.top - 60 && y < r.bottom + 60;
  };

  return (
    <section aria-labelledby="gate-title" className="relative overflow-hidden border-t border-white/[0.06] px-5 py-24 sm:px-8 sm:py-32">
      <div className="grid items-center gap-14 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className={label}>/ 04 — Arriving</p>
          <h2 id="gate-title" className={cn('mt-5 text-[clamp(3rem,7vw,7rem)] text-white', display)}>
            Go on,<br />try it.
          </h2>
          <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-white/55">Drag the ticket to the scanner.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => setOpen(true)} disabled={open} className="flex h-11 items-center gap-2 rounded-full border border-white/15 px-5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-white/40 disabled:opacity-40">
              <QrCode className="size-4" />Scan ticket
            </button>
            {open && (
              <button type="button" onClick={() => setOpen(false)} className="flex h-11 items-center gap-2 rounded-full px-4 font-mono text-[11px] uppercase tracking-[0.16em] text-white/50 hover:text-white">
                <RotateCcw className="size-3.5" />Again
              </button>
            )}
          </div>
          <p aria-live="polite" className="sr-only">{open ? 'Ticket accepted. The barrier is open.' : ''}</p>
        </div>

        {/* the gate */}
        <div className="relative h-[420px] overflow-hidden rounded-[28px] border border-white/[0.08] bg-[radial-gradient(80%_70%_at_70%_100%,#1B1E25,#111317)] sm:h-[480px]">
          <div aria-hidden className="absolute inset-x-0 bottom-[22%] h-px bg-white/10" />
          <div aria-hidden className="absolute bottom-[10%] left-[12%] right-[8%] flex justify-between">
            {Array.from({ length: 6 }, (_, i) => <span key={i} className="h-1 w-10 rounded-full bg-white/10" />)}
          </div>
          {/* post + arm */}
          <div aria-hidden className="absolute bottom-[22%] right-[18%] h-[150px] w-[46px] rounded-t-xl bg-[#262931] ring-1 ring-white/10">
            <div ref={scanner} className={cn('absolute left-1/2 top-5 flex size-10 -translate-x-1/2 items-center justify-center rounded-lg transition-colors duration-300', open ? 'bg-[#C8E35A]' : near ? 'bg-white/30' : 'bg-white/10')}>
              {open ? <Check className="size-5 text-[#0E0F12]" /> : <QrCode className="size-5 text-white/60" />}
            </div>
            <motion.div
              className="absolute right-[34px] top-[64px] h-3 origin-right rounded-full"
              style={{ width: 'min(52vw, 380px)', background: 'repeating-linear-gradient(90deg,#E9E6E0 0 36px,#B9504A 36px 72px)' }}
              animate={{ rotate: open ? 78 : 0 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 60, damping: 12, delay: open ? 0.25 : 0 }}
            />
          </div>
          <motion.p
            className={cn('absolute left-8 top-8 text-[3rem] sm:text-[4rem]', display)}
            initial={false}
            animate={{ opacity: open ? 1 : 0, y: open ? 0 : 20 }}
            style={{ color: ACCENT }}
          >
            Welcome in.
          </motion.p>

          {/* the ticket */}
          {!open && (
            <motion.div
              drag
              dragSnapToOrigin
              dragMomentum={false}
              onDrag={(_, i) => setNear(hit(i.point.x - window.scrollX, i.point.y - window.scrollY))}
              onDragEnd={(_, i) => {
                setNear(false);
                if (hit(i.point.x - window.scrollX, i.point.y - window.scrollY)) setOpen(true);
              }}
              whileDrag={{ scale: 1.05, rotate: -4, cursor: 'grabbing' }}
              initial={{ rotate: -6 }}
              animate={{ rotate: -6, y: [0, -6, 0] }}
              transition={{ y: { duration: 3, repeat: Infinity, ease: 'easeInOut' } }}
              className="absolute left-[7%] top-[12%] w-[160px] cursor-grab touch-none select-none rounded-2xl bg-[#F3F1EC] p-4 text-[#0E0F12] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)]"
              aria-hidden
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-black/50">SmartPark ticket</p>
              <p className={cn('mt-1 text-[2.4rem]', display)}>B-04</p>
              <div className="mt-2 grid grid-cols-7 gap-[2px]">
                {Array.from({ length: 49 }, (_, i) => <span key={i} className={cn('aspect-square rounded-[1px]', (i * 5 + (i % 4) * 7) % 3 === 0 ? 'bg-[#0E0F12]' : 'bg-transparent')} />)}
              </div>
              <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-black/50">Drag to scanner →</p>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
