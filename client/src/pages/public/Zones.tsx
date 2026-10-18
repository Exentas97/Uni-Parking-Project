import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useFacility } from '@/api/queries';
import { SPACE_COMPAT, vehicleLabel } from '@/lib/constants';
import { hours, rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ErrorState, PageLoader } from '@/components/ui/states';
import { StreetStrip } from '@/art/scene';
import { Reveal, SplitReveal, Stagger, StaggerItem } from '@/motion/reveal';
import { levelLabel, ZONE_ICON } from './Book';

/** The facility at a glance: every zone, what it's for, and how many spaces it has. */
export default function Zones() {
  const facility = useFacility();
  if (facility.isPending) return <PageLoader />;
  if (facility.isError) return <div className="container-app py-20"><ErrorState error={facility.error} onRetry={() => facility.refetch()} /></div>;
  const { facility: f, zones } = facility.data;
  const total = zones.reduce((s, z) => s + z.totalSpaces, 0);
  const levels = [...new Set(zones.map((z) => z.level))].sort((a, b) => b - a);

  return (
    <div className="container-app pb-24 pt-10">
      <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <p className="text-support text-ink-2">{f.name}</p>
          <SplitReveal as="h1" immediate text="One facility. Every kind of space." className="mt-3 text-[2.5rem] font-medium leading-[1.02] tracking-[-0.045em] text-ink sm:text-[3.5rem]" />
          <Reveal delay={0.2}>
            <p className="mt-5 max-w-md text-body text-ink-2">{f.description}</p>
            <dl className="mt-8 grid max-w-md grid-cols-3 gap-2.5">
              {[
                { k: 'Zones', v: zones.length },
                { k: 'Spaces', v: total },
                { k: 'Open', v: f.is24Hours ? '24/7' : hours(f) },
              ].map((x) => (
                <div key={x.k} className="rounded-[var(--radius-xl)] bg-white/75 px-4 py-3 ring-1 ring-white">
                  <dt className="text-meta text-ink-2">{x.k}</dt>
                  <dd className="mt-1 text-[1.375rem] font-medium tracking-[-0.03em] text-ink tabular">{x.v}</dd>
                </div>
              ))}
            </dl>
            <Button asChild size="lg" className="mt-8">
              <Link to="/book">
                Book a space <ArrowRight />
              </Link>
            </Button>
          </Reveal>
        </div>
        <Reveal delay={0.1}>
          <div className="aspect-[16/9] overflow-hidden rounded-[var(--radius-3xl)]" role="img" aria-label={`Gulshan Avenue outside ${f.name}`}>
            <StreetStrip parked />
          </div>
        </Reveal>
      </section>

      {levels.map((level) => (
        <section key={level} className="mt-16" aria-labelledby={`level-${level}`}>
          <h2 id={`level-${level}`} className="mb-4 flex items-center gap-3 text-[1.25rem] font-medium tracking-[-0.02em] text-ink">
            <span className="flex h-8 min-w-12 items-center justify-center rounded-full bg-ink px-3 text-support text-white">{levelLabel(level)}</span>
            {level === 0 ? 'Ground floor' : level < 0 ? `Basement ${-level}` : `Level ${level}`}
          </h2>
          <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {zones
              .filter((z) => z.level === level)
              .map((z) => (
                <StaggerItem key={z.code}>
                  <Link
                    to={`/book?zone=${z.code}`}
                    className={cn('group flex h-full flex-col rounded-[var(--radius-2xl)] bg-white/80 p-6 ring-1 ring-white transition-[box-shadow,transform] duration-[var(--dur-base)] hover:-translate-y-0.5 hover:shadow-card', z.status === 'CLOSED' && 'opacity-60')}
                  >
                    <span className="flex items-center justify-between">
                      <span className="flex size-11 items-center justify-center rounded-full bg-subtle text-ink [&_svg]:size-5">{ZONE_ICON[z.kind]}</span>
                      <span className="text-support text-ink-2">Zone {z.code}</span>
                    </span>
                    <span className="mt-6 text-[1.375rem] font-medium tracking-[-0.03em] text-ink">{z.name}</span>
                    <span className="mt-1.5 text-sm text-ink-2">{z.status === 'CLOSED' ? 'Temporarily closed.' : z.description}</span>
                    <span className="mt-2 text-meta text-ink-3">Fits: {[...new Set(z.spaceTypes.flatMap((t) => SPACE_COMPAT[t]))].map(vehicleLabel).join(', ')}</span>
                    <span className="mt-auto flex items-end justify-between pt-6">
                      <span>
                        <span className="block text-[2rem] font-medium leading-none tracking-[-0.04em] text-ink tabular">{z.totalSpaces}</span>
                        <span className="text-meta text-ink-2">spaces</span>
                      </span>
                      <span className="flex items-center gap-2 text-support">
                        {z.minRate && (
                          <span className="text-ink-2">
                            from <span className="font-medium text-ink">{rate(z.minRate)}</span>/hr
                          </span>
                        )}
                        <span className="flex size-9 items-center justify-center rounded-full bg-ink text-white transition-transform duration-[var(--dur-base)] group-hover:translate-x-0.5">
                          <ArrowRight className="size-4" />
                        </span>
                      </span>
                    </span>
                  </Link>
                </StaggerItem>
              ))}
          </Stagger>
        </section>
      ))}
    </div>
  );
}
