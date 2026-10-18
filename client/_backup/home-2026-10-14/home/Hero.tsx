import { useMemo } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clock, MapPin } from 'lucide-react';
import { useFacility } from '@/api/queries';
import { defaultInterval } from '@/lib/datetime';
import { hours, rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SearchPanel } from '@/components/parking/search-panel';
import { SHOWCASE } from '@/three/vehicle-spec';
import { EASE_OUT_EXPO, SplitReveal } from '@/motion/reveal';
import { Pad } from './Stops';

/**
 * Hero: a 3D showroom. The car is a live WebGL model the visitor can turn; the chips
 * swap body styles. Figures beside it come from the facility API for the next two hours.
 */
export function Hero({ model, onModel }: { model: string; onModel: (id: string) => void }) {
  const reduce = useReducedMotion();
  const current = SHOWCASE.find((m) => m.id === model)!;
  const when = useMemo(() => defaultInterval(), []);
  const facility = useFacility({ startAt: when.start.toISOString(), endAt: when.end.toISOString(), vehicleType: 'CAR' });
  const f = facility.data?.facility;
  const free = facility.data?.zones.reduce((s, z) => s + (z.availableSpaces ?? 0), 0);
  const rates = (facility.data?.zones ?? []).map((z) => Number(z.minRate)).filter((n) => n > 0);

  return (
    <section className="relative isolate overflow-hidden pt-[68px]" aria-labelledby="hero-title">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute right-[-10%] top-[8%] size-[780px] rounded-full bg-[radial-gradient(circle,rgb(47_98_240/0.14),transparent_62%)]" />
        <div className="absolute bottom-[-20%] left-[-10%] size-[640px] rounded-full bg-[radial-gradient(circle,rgb(166_240_90/0.16),transparent_62%)]" />
      </div>

      <div className="container-app grid items-center gap-8 pb-8 pt-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:pt-14">
        <div className="relative z-10">
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
            className="inline-flex items-center gap-2 rounded-full bg-white/80 py-1.5 pl-1.5 pr-4 text-support text-ink-2 shadow-[0_1px_2px_rgb(21_23_28/0.05)] backdrop-blur"
          >
            <span className="flex h-7 items-center gap-1.5 rounded-full bg-ink px-2.5 text-meta font-medium text-white">
              <span className="relative flex size-1.5"><span className="absolute inset-0 animate-ping rounded-full bg-lime [animation-iteration-count:3]" /><span className="size-1.5 rounded-full bg-lime" /></span>
              Live
            </span>
            {free != null ? <>{free} spaces free for the next 2 hours</> : 'Checking availability…'}
          </motion.p>
          <SplitReveal
            as="h1"
            immediate
            delay={0.1}
            text="Your City. Your Space. Your Time."
            className="mt-6 text-[3rem] font-medium leading-[0.98] tracking-[-0.055em] text-ink text-balance sm:text-[4.25rem] xl:text-[5.25rem]"
          />
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.5, ease: EASE_OUT_EXPO }}
            className="mt-6 max-w-[28rem] text-[1.0625rem] leading-relaxed text-ink-2"
          >
            Discover smarter parking, reserve your spot in seconds, and spend less time searching.
          </motion.p>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.65, ease: EASE_OUT_EXPO }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Button asChild size="xl">
              <Link to="/book">
                Find Parking <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="xl" variant="secondary">
              <Link to="/zones">Explore Zones</Link>
            </Button>
          </motion.div>
          {f && (
            <motion.ul initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.85 }} className="mt-9 flex flex-wrap gap-2 text-support text-ink-2">
              <li className="flex items-center gap-1.5 rounded-full bg-white/70 px-3.5 py-2"><MapPin className="size-3.5" />{f.name}, {f.area}</li>
              <li className="flex items-center gap-1.5 rounded-full bg-white/70 px-3.5 py-2"><Clock className="size-3.5" />{hours(f)}</li>
              {rates.length > 0 && <li className="rounded-full bg-white/70 px-3.5 py-2">from <span className="font-medium text-ink">{rate(Math.min(...rates))}</span>/hr</li>}
            </motion.ul>
          )}
        </div>

        {/* 3D showroom */}
        <motion.div
          initial={reduce ? false : { opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1.1, delay: 0.2, ease: EASE_OUT_EXPO }}
          className="relative"
        >
          <Pad className="aspect-[16/10] w-full" yaw={0.62} size={0.86} pitch={0.3} />
          <div role="radiogroup" aria-label="Vehicle model" className="relative -mt-2 flex flex-wrap justify-center gap-1.5">
            {SHOWCASE.map((m) => {
              const on = m.id === model;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onModel(m.id)}
                  className={cn('relative h-10 rounded-full px-4 text-support font-medium transition-colors duration-[var(--dur-fast)]', on ? 'text-white' : 'bg-white/70 text-ink-2 hover:bg-white hover:text-ink')}
                >
                  {on && <motion.span layoutId="hero-model" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className="relative">{m.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-meta text-ink-3">{current.blurb} at SmartPark Central · pick your car, then scroll</p>
        </motion.div>
      </div>

      {/* Booking bar */}
      <div className="container-app relative z-10 pb-16">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.75, ease: EASE_OUT_EXPO }}
          className="rounded-[var(--radius-3xl)] bg-white/75 p-4 shadow-[0_30px_60px_-30px_rgb(21_23_28/0.25)] ring-1 ring-white backdrop-blur-xl sm:p-5"
        >
          <SearchPanel variant="bar" />
        </motion.div>
      </div>
    </section>
  );
}
