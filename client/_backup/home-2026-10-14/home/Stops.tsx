import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Check, Clock, MapPin, QrCode, ShieldCheck } from 'lucide-react';
import type { FacilityInfo } from '@/api/types';
import { rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/states';
import { Reveal } from '@/motion/reveal';
import { ZONE_ICON, levelLabel } from '../Book';

/**
 * The four stops the travelling car makes after the hero. Each chapter pairs one short
 * claim with the real piece of product it describes; the car parks on that piece.
 */

function Chapter({ n, kicker, title, body, children, flip, id }: { n: string; kicker: string; title: string; body: ReactNode; children: ReactNode; flip?: boolean; id: string }) {
  return (
    <section aria-labelledby={id} className="container-app py-20 sm:py-28">
      <div className={cn('grid items-center gap-10 lg:grid-cols-2 lg:gap-20', flip && 'lg:[&>*:first-child]:order-2')}>
        <Reveal>
          <p className="flex items-center gap-3 font-mono text-meta uppercase tracking-[0.18em] text-ink-2">
            <span className="text-brand-deep">{n}</span>
            <span className="h-px w-8 bg-ink/25" />
            {kicker}
          </p>
          <h2 id={id} className="mt-4 text-[2.4rem] font-medium leading-[1] tracking-[-0.05em] text-ink text-balance sm:text-[3.4rem]">
            {title}
          </h2>
          <div className="mt-5 max-w-md text-body text-ink-2">{body}</div>
        </Reveal>
        <Reveal delay={0.1}>{children}</Reveal>
      </div>
    </section>
  );
}

/** A soft "parking pad" the car settles onto. */
export function Pad({ className, yaw, size = 0.86, pitch, label }: { className?: string; yaw: number; size?: number; pitch?: number; label?: string }) {
  return (
    <div className={cn('relative', className)}>
      <div aria-hidden className="absolute inset-x-[6%] bottom-[14%] h-[34%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(255_255_255/0.95),rgb(255_255_255/0))]" />
      <div data-car-stop data-yaw={yaw} data-size={size} data-pitch={pitch} className="absolute inset-0" />
      {label && <p className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-white/80 px-3 py-1 text-meta text-ink-2 backdrop-blur">{label}</p>}
    </div>
  );
}

const panel = 'rounded-[var(--radius-3xl)] bg-white/80 p-5 shadow-[0_30px_60px_-34px_rgb(21_23_28/0.28)] ring-1 ring-white backdrop-blur-xl sm:p-6';

// ───────── 01 Find ─────────
export function FindStop({ data, suffix }: { data?: FacilityInfo; suffix: string }) {
  const zones = data?.zones ?? [];
  const pick = zones.find((z) => z.code === 'B') ?? zones[0];
  return (
    <Chapter
      id="stop-find"
      n="01"
      kicker="Find"
      title="Seven zones. One building. All live."
      body={<>Every zone of SmartPark Central shows how many spaces are free for <em>your</em> hours, not a guess. Pick the floor that suits your car.</>}
    >
      <div className={panel}>
        <Pad className="h-44 sm:h-52" yaw={0.55} size={0.62} label={pick ? `Heading to ${pick.name}` : undefined} />
        <ul className="mt-2 divide-y divide-line/70">
          {!data
            ? Array.from({ length: 5 }, (_, i) => <li key={i} className="py-3"><Skeleton className="h-6 w-full" /></li>)
            : zones.map((z) => {
                const on = z.code === pick?.code;
                return (
                  <li key={z.code}>
                    <Link to={`/book${suffix}&zone=${z.code}`} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors', on ? 'bg-ink text-white' : 'hover:bg-subtle')}>
                      <span className={cn('flex size-8 items-center justify-center rounded-full [&_svg]:size-4', on ? 'bg-white/15' : 'bg-subtle')}>{ZONE_ICON[z.kind]}</span>
                      <span className="flex-1 font-medium">{z.name}</span>
                      <span className={cn('text-meta', on ? 'text-white/70' : 'text-ink-3')}>{levelLabel(z.level)}</span>
                      <span className={cn('w-20 text-right text-support tabular', z.status === 'CLOSED' ? 'text-ink-3' : on ? 'text-lime' : 'text-success-ink')}>
                        {z.status === 'CLOSED' ? 'Closed' : z.availableSpaces == null ? `${z.totalSpaces}` : `${z.availableSpaces} free`}
                      </span>
                    </Link>
                  </li>
                );
              })}
        </ul>
      </div>
    </Chapter>
  );
}

// ───────── 02 Pick ─────────
export function PickStop({ data }: { data?: FacilityInfo }) {
  const zone = data?.zones.find((z) => z.code === 'B');
  const hourly = zone?.minRate ? Number(zone.minRate) : null;
  const taken = [1, 2, 6, 9, 10];
  return (
    <Chapter
      id="stop-pick"
      flip
      n="02"
      kicker="Choose"
      title="Not “somewhere inside”. Bay B-04."
      body="Choose the exact space on the floor plan and see the full price before you commit. It’s held for you for ten minutes while you pay."
    >
      <div className={cn(panel, 'grid gap-5 sm:grid-cols-[1.1fr_1fr]')}>
        <div>
          <p className="text-meta font-medium text-ink-2">{zone?.name ?? 'Level 2'} · floor plan</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => {
              const sel = i === 3;
              const busy = taken.includes(i);
              return (
                <div key={i} className={cn('flex h-14 items-end justify-center rounded-xl pb-1.5 text-[11px] font-medium', sel ? 'bg-brand text-white ring-4 ring-brand/20' : busy ? 'bg-[repeating-linear-gradient(135deg,#ECE9F2_0_6px,#F6F4FA_6px_12px)] text-ink-3' : 'bg-subtle text-ink-2')}>
                  B-{String(i + 1).padStart(2, '0')}
                </div>
              );
            })}
          </div>
          <p className="mt-3 flex items-center gap-4 text-meta text-ink-3">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" />Yours</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-subtle ring-1 ring-line" />Free</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#E3DFEA]" />Taken</span>
          </p>
        </div>
        <div className="flex flex-col rounded-[var(--radius-2xl)] bg-subtle/70 p-4">
          <Pad className="h-28" yaw={0.75} size={0.9} />
          <dl className="mt-2 space-y-1.5 text-support">
            <div className="flex justify-between"><dt className="text-ink-2">Bay</dt><dd className="font-medium text-ink">B-04</dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">Stay</dt><dd className="font-medium text-ink">2 hours</dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">Rate</dt><dd className="font-medium text-ink">{hourly != null ? `${rate(hourly)}/hr` : '—'}</dd></div>
            <div className="flex justify-between border-t border-line pt-2"><dt className="font-medium text-ink">Total</dt><dd className="text-heading font-medium tabular text-ink">{hourly != null ? rate(hourly * 2) : '—'}</dd></div>
          </dl>
          <p className="mt-3 flex items-center gap-1.5 text-meta text-ink-2"><Clock className="size-3.5" />Held for 10:00</p>
        </div>
      </div>
    </Chapter>
  );
}

// ───────── 03 Ticket ─────────
function QrMark() {
  const n = 11;
  const cells: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const finder = (i < 3 && j < 3) || (i < 3 && j > 7) || (i > 7 && j < 3);
    if (!finder && (i * 7 + j * 11 + i * j) % 3 === 0) cells.push([i, j]);
  }
  return (
    <svg viewBox="0 0 110 110" className="size-full" aria-hidden>
      {cells.map(([i, j]) => <rect key={`${i}-${j}`} x={j * 10 + 1} y={i * 10 + 1} width="8" height="8" rx="2" fill="#15171C" />)}
      {[[0, 0], [0, 80], [80, 0]].map(([y, x]) => (
        <g key={`${x}${y}`}>
          <rect x={x! + 1} y={y! + 1} width="28" height="28" rx="7" fill="#15171C" />
          <rect x={x! + 6} y={y! + 6} width="18" height="18" rx="4" fill="#fff" />
          <rect x={x! + 10} y={y! + 10} width="10" height="10" rx="2" fill="#15171C" />
        </g>
      ))}
    </svg>
  );
}

export function TicketStop() {
  return (
    <Chapter
      id="stop-ticket"
      n="03"
      kicker="Arrive"
      title="Your ticket opens the barrier."
      body="The moment payment goes through, a single-use QR ticket lands on your phone. Scan it at the entrance from 30 minutes before arrival. Nobody asks for anything."
    >
      <div className="relative mx-auto max-w-md">
        <div className={cn(panel, 'relative overflow-hidden p-0 sm:p-0')}>
          <div className="flex items-center justify-between bg-ink px-6 py-4 text-white">
            <p className="font-mono text-meta uppercase tracking-[0.16em] text-white/70">SmartPark ticket</p>
            <span className="flex items-center gap-1.5 rounded-full bg-lime/20 px-2.5 py-1 text-meta text-lime"><Check className="size-3.5" />Paid</span>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-5 p-6">
            <div>
              <p className="text-meta text-ink-3">Bay</p>
              <p className="text-[2.6rem] font-medium leading-none tracking-[-0.05em] text-ink">B-04</p>
              <p className="mt-4 text-meta text-ink-3">Level 2 · SmartPark Central</p>
              <p className="mt-1 text-support text-ink">Today · 18:50 → 20:50</p>
              <p className="mt-4 flex items-center gap-1.5 text-meta text-ink-2"><ShieldCheck className="size-3.5" />Single use · opens from 18:20</p>
            </div>
            <div className="size-28 rounded-2xl bg-white p-2 ring-1 ring-line sm:size-32"><QrMark /></div>
          </div>
          <div className="relative border-t border-dashed border-line px-6 py-4">
            <span aria-hidden className="absolute -left-3 -top-3 size-6 rounded-full bg-canvas" />
            <span aria-hidden className="absolute -right-3 -top-3 size-6 rounded-full bg-canvas" />
            <p className="flex items-center gap-2 text-support text-ink-2"><QrCode className="size-4" />Scan at the entrance barrier</p>
          </div>
        </div>
        <Pad className="pointer-events-none absolute -bottom-20 -right-10 h-40 w-[70%] sm:-right-24" yaw={2.4} size={0.95} pitch={0.32} />
      </div>
    </Chapter>
  );
}

// ───────── 04 Parked ─────────
export function ParkStop() {
  return (
    <section aria-labelledby="stop-park" className="container-app py-20 sm:py-28">
      <div className="rounded-[2.5rem] bg-ink p-6 text-white sm:p-12">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="flex items-center gap-3 font-mono text-meta uppercase tracking-[0.18em] text-white/60">
              <span className="text-lime">04</span>
              <span className="h-px w-8 bg-white/30" />
              Park
            </p>
            <h2 id="stop-park" className="mt-4 text-[2.4rem] font-medium leading-[1] tracking-[-0.05em] text-balance sm:text-[3.6rem]">
              Parked. Zero minutes circling.
            </h2>
            <p className="mt-5 max-w-md text-white/70">That’s the whole story. Yours starts with a time and a vehicle.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="xl" variant="brand"><Link to="/book">Start yours <ArrowRight /></Link></Button>
              <Button asChild size="xl" variant="inverse"><Link to="/zones">See the zones</Link></Button>
            </div>
            <p className="mt-8 flex items-center gap-1.5 text-meta text-white/50"><MapPin className="size-3.5" />Plot 42, Gulshan Avenue, Gulshan 2, Dhaka</p>
          </div>
          {/* top-down bay */}
          <div className="relative mx-auto grid aspect-[5/4] w-full max-w-lg grid-cols-3 gap-0 rounded-[var(--radius-3xl)] bg-[#24262D] p-6">
            {['B-03', 'B-04', 'B-05'].map((b, i) => (
              <div key={b} className={cn('relative border-x-2 border-white/70', i > 0 && 'border-l-0')}>
                <p className={cn('absolute bottom-3 left-1/2 -translate-x-1/2 font-mono text-meta', i === 1 ? 'text-lime' : 'text-white/40')}>{b}</p>
                {i === 1 ? (
                  <>
                    <div aria-hidden className="absolute inset-2 rounded-2xl bg-brand/25 ring-2 ring-brand" />
                    <div data-car-stop data-yaw={Math.PI / 2} data-size={1.25} data-pitch={1.3} className="absolute inset-x-0 top-[12%] h-[62%]" />
                  </>
                ) : (
                  <div aria-hidden className="absolute inset-x-3 top-[14%] h-[58%] rounded-[1.2rem] bg-white/8" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

