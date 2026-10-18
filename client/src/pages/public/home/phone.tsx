import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Qr } from '@/art/qr';
import { STORY } from './story';

/**
 * The booking, played on a phone. `t` runs 0 → 1 across the phone chapter (scroll-driven):
 * four beats (zone, bay, pay, ticket), each = finger travels, taps, the screen reacts.
 */

export type PhoneZone = { code: string; name: string; free: number };
/** Shown until live data arrives (same names and order as the seed). */
export const FALLBACK_ZONES: PhoneZone[] = [
  { code: 'G', name: 'Ground · Express', free: 8 },
  { code: 'A', name: 'Level 1', free: 10 },
  { code: 'B', name: 'Level 2', free: 12 },
  { code: 'R', name: 'Rooftop', free: 14 },
];
const BUSY = [1, 2, 6, 9, 10, 13];
const mono = 'font-mono text-[10px] uppercase tracking-[0.16em]';
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** beat index (0–3) and progress within it */
export function phoneBeat(t: number) {
  const x = clamp01(t) * 4;
  const beat = Math.min(3, Math.floor(x));
  return { beat, local: beat === 3 && x >= 4 ? 1 : x - beat };
}

/** Where the finger goes on each beat (px inside the 250-wide screen). */
const TARGET = [
  { x: 180, y: 222 }, // Level 2 row
  { x: 196, y: 128 }, // B-04
  { x: 125, y: 300 }, // Pay button
  { x: 210, y: 420 }, // rests at the bottom while the ticket arrives
];

export function BookingPhone({ t, total, zones = FALLBACK_ZONES }: { t: number; total: string; zones?: PhoneZone[] }) {
  const mineRow = Math.max(0, zones.findIndex((z) => z.code === STORY.zoneCode));
  const target = [{ x: 180, y: 118 + mineRow * 52 }, ...TARGET.slice(1)];
  const { beat, local } = phoneBeat(t);
  const tapped = local >= 0.55; // the choice registers
  const pressing = local >= 0.45 && local < 0.6;
  const from = target[Math.max(0, beat - 1)]!;
  const to = target[beat]!;
  const travel = ease(local / 0.45);
  const fx = beat === 0 ? 120 + (to.x - 120) * travel : from.x + (to.x - from.x) * travel;
  const fy = beat === 0 ? 470 + (to.y - 470) * travel : from.y + (to.y - from.y) * travel;
  const screen = (i: number) => cn('absolute inset-x-4 top-10 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]', beat === i ? 'translate-x-0 opacity-100' : beat > i ? '-translate-x-10 opacity-0' : 'translate-x-10 opacity-0');

  return (
    <div className="relative w-[min(270px,64vw)] rotate-[-4deg] rounded-[42px] bg-[#16181D] p-2.5 shadow-[18px_24px_0_rgb(22_24_29/0.15)]">
      <div className="relative h-[500px] overflow-hidden rounded-[34px] bg-[#FFFDF8] text-[#16181D]">
        {/* status bar */}
        <div className="flex items-center justify-between px-6 pt-3 text-[10px] font-semibold">
          <span>6:4{Math.min(9, 1 + beat * 2)}</span>
          <span className="h-5 w-20 rounded-full bg-[#16181D]" />
          <span>5G ▮▮▮</span>
        </div>
        {/* progress dots */}
        <div className="mt-2 flex justify-center gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn('h-1.5 rounded-full transition-all duration-500', i < beat || (i === beat && tapped) ? 'w-5 bg-[#6B8A12]' : i === beat ? 'w-5 bg-[#16181D]' : 'w-1.5 bg-[#16181D]/20')} />
          ))}
        </div>

        {/* 0 · zone */}
        <div className={screen(0)}>
          <p className={cn(mono, 'opacity-50')}>SmartPark Central</p>
          <p className="font-display text-[1.9rem] uppercase leading-none">Where to?</p>
          {zones.map((z, k) => {
            const on = k === mineRow && (beat > 0 || tapped);
            return (
              <div
                key={z.code}
                className={cn('mt-2 flex items-center justify-between rounded-2xl px-3 py-3 text-[13px] font-medium transition-all duration-300', on ? 'scale-[1.03] bg-[#C8E35A]' : 'bg-[#16181D]/5')}
                style={{ opacity: beat === 0 ? ease((local - k * 0.06) * 5) : 1, transform: beat === 0 ? `translateY(${(1 - ease((local - k * 0.06) * 5)) * 16}px)` : undefined }}
              >
                {z.name}
                <span className="flex items-center gap-1.5 font-mono text-[10px]">
                  {z.free} free
                  {on && <Check className="size-3.5" />}
                </span>
              </div>
            );
          })}
        </div>

        {/* 1 · bay */}
        <div className={screen(1)}>
          <p className={cn(mono, 'opacity-50')}>{STORY.levelName} · {STORY.start} → {STORY.end} pm</p>
          <p className="font-display text-[1.9rem] uppercase leading-none">Pick a bay</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {Array.from({ length: 16 }, (_, k) => {
              const mine = k === 3;
              const on = mine && (beat > 1 || (beat === 1 && tapped));
              return (
                <div
                  key={k}
                  className={cn(
                    'relative flex h-14 items-end justify-center rounded-xl pb-1 font-mono text-[9px] transition-all duration-300',
                    on ? 'scale-110 bg-[#C8E35A] shadow-[0_6px_14px_-6px_rgb(107_138_18/0.8)]' : BUSY.includes(k) ? 'bg-[repeating-linear-gradient(135deg,#16181D14_0_5px,transparent_5px_10px)] text-[#16181D]/30' : 'bg-[#16181D]/5',
                  )}
                >
                  {on && <Check className="absolute top-1.5 size-4" />}
                  B-{String(k + 1).padStart(2, '0')}
                </div>
              );
            })}
          </div>
          <p className={cn(mono, 'mt-3 flex gap-3 opacity-60')}>
            <span>▢ free</span>
            <span>▨ taken</span>
          </p>
        </div>

        {/* 2 · pay */}
        <div className={screen(2)}>
          <p className={cn(mono, 'opacity-50')}>Checkout · held 10:00</p>
          <p className="font-display text-[1.9rem] uppercase leading-none">Pay</p>
          <div className="mt-4 space-y-2 text-[14px]">
            <div className="flex justify-between"><span className="opacity-50">Bay</span><span>{STORY.levelName} · {STORY.bay}</span></div>
            <div className="flex justify-between"><span className="opacity-50">Stay</span><span>{STORY.hours} hours</span></div>
            <div className="flex items-baseline justify-between border-t-2 border-dashed border-[#16181D]/15 pt-3">
              <span>Total</span>
              <span className="font-display text-[2.4rem]">{total}</span>
            </div>
          </div>
          {(() => {
            const paying = beat === 2 && tapped && local < 0.85;
            const paid = beat > 2 || (beat === 2 && local >= 0.85);
            return (
              <div
                className={cn(
                  'mt-5 flex h-12 items-center justify-center gap-2 rounded-full font-medium text-white transition-all duration-300',
                  paid ? 'bg-[#3E9B5C]' : 'bg-[#16181D]',
                  pressing && beat === 2 && 'scale-95',
                )}
              >
                {paid ? (
                  <>
                    <Check className="size-4" /> Paid
                  </>
                ) : paying ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Paying…
                  </>
                ) : (
                  `Pay ${total}`
                )}
              </div>
            );
          })()}
          <p className={cn(mono, 'mt-3 text-center opacity-50')}>Demo · no real money</p>
        </div>

        {/* 3 · ticket */}
        <div className={screen(3)}>
          <p className={cn(mono, 'opacity-50')}>Booking confirmed</p>
          <p className="font-display text-[1.9rem] uppercase leading-none">You’re in ✓</p>
          <div className="mt-3 rounded-3xl bg-[#C8E35A] p-4" style={{ transform: `translateY(${(1 - ease(local * 2.2)) * 60}px)`, opacity: ease(local * 2.2) }}>
            <div className="flex items-baseline justify-between">
              <p className="font-display text-[2.4rem] leading-none">{STORY.bay}</p>
              <p className={cn(mono, 'opacity-60')}>{STORY.levelName}</p>
            </div>
            <div className="mt-3 rounded-xl bg-white p-2">
              <Qr reveal={local * 1.5} />
            </div>
            <p className={cn(mono, 'mt-2 opacity-60')}>Single use · opens {STORY.opens}</p>
          </div>
          <div className={cn('mt-3 flex h-11 items-center justify-center rounded-full bg-[#16181D] text-[13px] font-medium text-white transition-all duration-500', local > 0.7 ? 'opacity-100' : 'translate-y-3 opacity-0')}>
            You can go →
          </div>
        </div>

        {/* the finger */}
        {beat < 3 && (
          <div className="pointer-events-none absolute z-10" style={{ left: fx, top: fy, transform: `translate(-50%, -50%) scale(${pressing ? 0.85 : 1})`, transition: 'transform 120ms' }}>
            {pressing && <span className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-[#FF6B4A]/40" />}
            <span className="block size-9 rounded-full border-[3px] border-white bg-[#8A5A3B]/85 shadow-[0_6px_14px_rgb(0_0_0/0.25)]" />
          </div>
        )}
      </div>
    </div>
  );
}

/** What the left-hand narration says at each moment of the booking. */
export function phoneNarration(t: number, total: string) {
  const { beat, local } = phoneBeat(t);
  const done = local >= 0.55;
  if (beat === 0) return done ? [`${STORY.levelName}.`, 'Got it ✓'] : ['Selecting', `${STORY.levelName}…`];
  if (beat === 1) return done ? [`${STORY.bay}.`, 'Mine ✓'] : ['Picking', 'a bay…'];
  if (beat === 2) return local >= 0.85 ? ['Paid.', 'Done ✓'] : done ? [`Paying ${total}…`, ''] : ['Checkout.', `${total} total`];
  return local > 0.7 ? ['Ticket’s in.', 'You can go.'] : ['Ticket', 'incoming…'];
}
