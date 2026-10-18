import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import type { FacilityInfo } from '@/api/types';
import { rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import SpotlightCard from '@/components/reactbits/SpotlightCard';
import CountUp from '@/components/reactbits/CountUp';
import { ZONE_ICON, levelLabel } from '../Book';
import { ACCENT, display, label } from './noir';

/** A line of personality per zone (by code). */
const VIBE: Record<string, string> = {
  G: 'In and out, pit-stop style.',
  A: 'The reliable one. Always a spot.',
  B: 'Covered, calm, a few wide bays.',
  E: 'Charge up while you grab a coffee.',
  R: 'Sunset views at no extra charge.',
  M: 'Two wheels, zero drama.',
  L: 'Room for the family van. And the cousins.',
};

/** "Pick your spot": every zone as a card with a live free count. */
export function Building({ data, suffix }: { data?: FacilityInfo; suffix: string }) {
  const zones = data?.zones ?? [];
  return (
    <section id="building" aria-labelledby="building-title" className="relative border-t border-white/[0.06] px-5 py-24 sm:px-8 sm:py-32">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className={label}>/ 02 — Pick your spot</p>
          <h2 id="building-title" className={cn('mt-5 text-[clamp(3rem,8vw,8rem)] text-white', display)}>
            One building.<br />
            <span style={{ color: ACCENT }}>Seven moods.</span>
          </h2>
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/50">Live · next 2 hours</p>
      </div>

      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {!data
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="h-60 animate-pulse rounded-[28px] bg-white/5" />)
          : zones.map((z, i) => {
              const closed = z.status === 'CLOSED';
              const notForCars = z.suitableSpaces === 0;
              return (
                <Link key={z.code} to={`/book${suffix}&zone=${z.code}`} className={cn('group block', i === 0 && 'lg:col-span-2')}>
                  <SpotlightCard theme="dark" spotlightColor="rgba(200, 227, 90, 0.22)" className="h-full !rounded-[28px] !border-white/[0.08] !bg-[#14161B] !p-7">
                    <div className="flex h-full min-h-[13rem] flex-col justify-between gap-8">
                      <div className="flex items-start justify-between">
                        <span className="flex size-11 items-center justify-center rounded-full bg-white/[0.06] text-white [&_svg]:size-5">{ZONE_ICON[z.kind]}</span>
                        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/45">{levelLabel(z.level)} · {z.code}</span>
                      </div>
                      <div>
                        <p className="text-[1.7rem] font-medium tracking-[-0.03em] text-white">{z.name}</p>
                        <p className="mt-1 text-[15px] text-white/55">{VIBE[z.code] ?? z.description}</p>
                      </div>
                      <div className="flex items-end justify-between">
                        <p className="flex items-baseline gap-2">
                          {closed ? (
                            <span className={cn('text-[3.4rem] text-white/25', display)}>Closed</span>
                          ) : (
                            <>
                              <CountUp to={notForCars ? z.totalSpaces : z.availableSpaces ?? z.totalSpaces} duration={1.4} className={cn('text-[3.6rem] text-white', display)} />
                              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">{notForCars ? (z.kind === 'EV' ? 'EV bays' : z.kind === 'MOTORCYCLE' ? 'bike bays' : 'bays') : z.availableSpaces == null ? 'bays' : 'free now'}</span>
                            </>
                          )}
                        </p>
                        <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/60">
                          {z.minRate && `${rate(z.minRate)}/hr`}
                          <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" style={{ color: ACCENT }} />
                        </span>
                      </div>
                    </div>
                  </SpotlightCard>
                </Link>
              );
            })}
      </div>
    </section>
  );
}
