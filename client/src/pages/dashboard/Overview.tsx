import { useState } from 'react';
import { Link } from 'react-router';
import { format, parseISO } from 'date-fns';
import { ArrowUpRight, Ellipsis, Plus, Ticket } from 'lucide-react';
import { useBookings, useDashboard, useFacility, useInsights, useMe, useVehicles } from '@/api/queries';
import type { Insights } from '@/api/types';
import { vehicleLabel } from '@/lib/constants';
import { duration, greeting, money, moneyCompact, relativeDay, time } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { CapBars, Delta, DotBars, Gauge, InfoTile, PeriodTabs } from '@/components/viz';
import { CarStage } from '@/components/car/car-visual';
import { StreetStrip } from '@/art/scene';
import { vehicleSpec } from '@/art/vehicle-spec';
import { Reveal } from '@/motion/reveal';
import { MiniGarage } from '@/components/parking/mini-garage';
import { StaysRow } from '@/components/parking/stays-row';

const PERIODS = [
  { value: 'today' as const, label: 'Today' },
  { value: 'week' as const, label: 'This Week' },
  { value: 'month' as const, label: 'This Month' },
];

const ZONE_COLORS = ['#2f62f0', '#9aa0ab', '#1fa35b', '#e3e6eb'];

function StatCard({ title, value, delta, children, to }: { title: string; value: React.ReactNode; delta?: React.ReactNode; children: React.ReactNode; to?: string }) {
  return (
    <div className="group rounded-[var(--radius-2xl)] bg-surface p-5 shadow-[0_1px_2px_rgb(21_23_28/0.04)] sm:p-6">
      <div className="flex items-start justify-between">
        <p className="text-support text-ink-2">{title}</p>
        {to ? (
          <Link to={to} aria-label={`Open ${title}`} className="-mr-1 -mt-1 rounded-full p-1.5 text-ink-3 transition-colors hover:bg-subtle hover:text-ink">
            <Ellipsis className="size-4" />
          </Link>
        ) : null}
      </div>
      <p className="mt-2 text-[2rem] font-medium leading-none tracking-[-0.04em] text-ink tabular">
        {value} {delta && <span className="text-[1.375rem] tracking-normal">{delta}</span>}
      </p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function shortDate(d: string) {
  return format(parseISO(d), 'd MMM');
}

export default function Overview() {
  const me = useMe();
  const [period, setPeriod] = useState<Insights['period']>('month');
  const d = useDashboard();
  const ins = useInsights(period);
  const vehicles = useVehicles();
  const facility = useFacility();
  const past = useBookings({ scope: 'past', pageSize: 12 });
  const next = d.data?.nextBooking;
  const heroVehicle = next?.vehicle ?? vehicles.data?.find((v) => v.isDefault) ?? vehicles.data?.[0];
  const spending = d.data?.spending ?? [];
  const spendingMax = Math.max(100, ...spending.map((s) => Number(s.amount)));
  const niceMax = Math.ceil(spendingMax / 500) * 500;
  const thisMonth = spending.at(-1);
  const lastMonth = spending.at(-2);
  const zoneTotal = (ins.data?.zoneMix ?? []).reduce((s, z) => s + z.bookings, 0);
  const zones = (() => {
    const mix = ins.data?.zoneMix ?? [];
    const top = mix.slice(0, 3);
    const rest = mix.slice(3).reduce((s, z) => s + z.bookings, 0);
    return rest ? [...top, { code: 'other', name: 'Other zones', bookings: rest }] : top;
  })();
  const onTimePct = ins.data && ins.data.onTime.completed ? Math.round((ins.data.onTime.onTime / ins.data.onTime.completed) * 1000) / 10 : null;
  const prev = ins.data?.previous;

  if (d.isError) return <ErrorState error={d.error} onRetry={() => d.refetch()} />;

  return (
    <div className="space-y-5">
      {/* Period tabs + action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodTabs label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        <Button asChild>
          <Link to="/dashboard/vehicles">
            <Plus /> Add vehicle
          </Link>
        </Button>
      </div>

      {/* Hero: next booking details + the car on it */}
      <section aria-labelledby="next-title" className="grid items-center gap-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <div>
          <h1 id="next-title" className="sr-only">
            {greeting()}, {me.data?.firstName}
          </h1>
          <p className="mb-3 text-support text-ink-2">
            {greeting()}, <span className="font-medium text-ink">{me.data?.firstName}</span> — {next ? (next.status === 'CHECKED_IN' ? 'you’re parked right now.' : 'here’s your next booking.') : 'you have no upcoming bookings.'}
          </p>
          {d.isPending ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[98px] rounded-[var(--radius-xl)]" />)}</div>
          ) : next ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <InfoTile label="Zone" value={next.space.zoneName} />
              <InfoTile label="Space" value={next.space.code} />
              <InfoTile label="Duration" value={duration(next.startAt, next.endAt)} />
              <InfoTile label="Vehicle" value={`${next.vehicle.make} ${next.vehicle.model}`} />
              <InfoTile label="Parking code" value={<span className="font-mono text-[1.0625rem]">{next.ticket?.code ?? next.reference}</span>} />
              <InfoTile label="Arrival" value={`${relativeDay(next.startAt).replace('Tomorrow', 'Tmrw')} · ${time(next.startAt)}`} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <InfoTile label="Next booking" value="None yet" />
              <InfoTile label="Vehicles" value={vehicles.data?.length ?? 0} />
              <InfoTile label="Completed stays" value={d.data?.metrics.completedBookings ?? 0} />
              <Link to="/book" className="col-span-2 flex items-center justify-between rounded-[var(--radius-xl)] bg-ink px-5 py-4 text-white transition-colors hover:bg-black sm:col-span-3">
                <span>
                  <span className="block text-support text-white/60">Ready when you are</span>
                  <span className="mt-1 block text-[1.1875rem] font-medium">Book a space at SmartPark Central</span>
                </span>
                <ArrowUpRight className="size-6" />
              </Link>
            </div>
          )}
          {next?.ticket && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="brand" size="sm">
                <Link to={`/tickets/${next.ticket.code}`}>
                  <Ticket /> Open ticket
                </Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to={`/dashboard/bookings/${next.reference}`}>Booking details</Link>
              </Button>
            </div>
          )}
        </div>

        <div className="relative">
          {next ? (
            <figure>
              <MiniGarage
                className="aspect-[8/5] w-full overflow-hidden rounded-[var(--radius-2xl)]"
                level={facility.data?.zones.find((z) => z.code === next.space.zone)?.level ?? 0}
                bayCode={next.space.code}
                spec={vehicleSpec(next.vehicle)}
                parked={next.status === 'CHECKED_IN'}
              />
              <figcaption className="mt-2 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-ink-2">
                {next.status === 'CHECKED_IN' ? 'Parked' : 'Saved for you'} · {next.space.zoneName} · {next.space.code} · lift on the right
              </figcaption>
            </figure>
          ) : heroVehicle ? (
            <>
              <CarStage spec={vehicleSpec(heroVehicle)} className="aspect-[16/9] w-full" label={`Your ${heroVehicle.color ?? ''} ${heroVehicle.make} ${heroVehicle.model}`} cameraYaw={1.12} cameraPitch={0.12} zoom={0.66} />
              <div className="pointer-events-none absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white/85 px-3.5 py-1.5 text-support shadow-[0_1px_2px_rgb(21_23_28/0.06)] backdrop-blur">
                <span className="font-mono font-medium text-ink">{heroVehicle.registration}</span>
                <span className="text-ink-3">·</span>
                <span className="text-ink-2">{vehicleLabel(heroVehicle.vehicleType)}</span>
              </div>
            </>
          ) : vehicles.isPending ? (
            <Skeleton className="aspect-[16/9] w-full rounded-[var(--radius-2xl)]" />
          ) : (
            <Link to="/dashboard/vehicles" className="group relative block aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-2xl)]">
              <StreetStrip traffic={false} />
              <span className="absolute inset-x-0 top-6 mx-auto flex w-fit items-center gap-2 rounded-full bg-[#16181D] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-transform group-hover:scale-105">
                <Plus className="size-4 text-[#C8E35A]" /> Add your car, it'll park here
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* Past stays as little parked cars */}
      <section aria-labelledby="stays-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 id="stays-title" className="font-display text-[1.5rem] uppercase leading-none text-ink">
            Your stays
          </h2>
          {(past.data?.items.length ?? 0) > 0 && (
            <Link to="/dashboard/bookings?scope=past" className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-2 hover:text-ink">
              All past bookings →
            </Link>
          )}
        </div>
        {past.isPending ? <Skeleton className="h-[150px] w-full rounded-[var(--radius-2xl)]" /> : <StaysRow stays={past.data?.items ?? []} />}
      </section>

      {/* Stats + charts panel */}
      <section className="space-y-4 rounded-[var(--radius-3xl)] bg-white/50 p-3 ring-1 ring-white/70 sm:p-4" aria-label="Your parking activity">
        <div className="grid gap-4 lg:grid-cols-3">
          <StatCard
            title={`Bookings · ${PERIODS.find((p) => p.value === period)!.label.toLowerCase()}`}
            value={ins.data?.current.bookings ?? '—'}
            delta={prev ? <Delta value={(ins.data?.current.bookings ?? 0) - prev.bookings} /> : undefined}
            to="/dashboard/bookings?scope=all"
          >
            <DotBars
              values={(ins.data?.activity ?? Array.from({ length: 30 }, () => null)).map((a) => (a ? a.bookings : null))}
              startLabel={ins.data ? shortDate(ins.data.activity[0]!.date) : ''}
              endLabel="Today"
              label="Bookings per day over the last 30 days"
              bucketLabel={(i) => (ins.data ? shortDate(ins.data.activity[i]!.date) : '')}
              format={(v) => `${v} booking${v === 1 ? '' : 's'}`}
            />
          </StatCard>
          <StatCard title="Upcoming bookings" value={d.data?.metrics.upcomingBookings ?? '—'} to="/dashboard/bookings">
            <DotBars
              values={(ins.data?.upcoming ?? Array.from({ length: 14 }, () => null)).map((a) => (a ? a.bookings : null))}
              startLabel="Today"
              endLabel="+14d"
              label="Your bookings for each of the next 14 days"
              bucketLabel={(i) => (ins.data ? shortDate(ins.data.upcoming[i]!.date) : '')}
              format={(v) => `${v} booking${v === 1 ? '' : 's'}`}
            />
          </StatCard>
          <StatCard
            title={`Spent · ${PERIODS.find((p) => p.value === period)!.label.toLowerCase()}`}
            value={ins.data ? money(ins.data.current.spent) : '—'}
            delta={prev && Number(prev.spent) > 0 ? <span className="text-meta text-ink-2">{Number(ins.data!.current.spent) >= Number(prev.spent) ? '▲' : '▼'} vs before</span> : undefined}
            to="/dashboard/payments"
          >
            <DotBars
              values={spending.map((s) => Number(s.amount))}
              startLabel={spending[0] ? format(parseISO(`${spending[0].month}-01`), 'MMM') : ''}
              endLabel={thisMonth ? format(parseISO(`${thisMonth.month}-01`), 'MMM') : ''}
              label="Net spending per month for the last six months"
              bucketLabel={(i) => (spending[i] ? format(parseISO(`${spending[i]!.month}-01`), 'MMMM') : '')}
              format={(v) => money(v)}
            />
          </StatCard>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <Reveal className="rounded-[var(--radius-2xl)] bg-surface p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Spending</h2>
              <span className="rounded-full bg-subtle px-4 py-2 text-support text-ink-2">Last 6 months</span>
            </div>
            <p className="mt-4 flex flex-wrap items-baseline gap-x-3 text-[2.75rem] font-medium leading-none tracking-[-0.045em] text-ink tabular">
              {thisMonth ? money(thisMonth.amount) : '—'}
              {thisMonth && lastMonth && Number(lastMonth.amount) > 0 && (
                <span className="text-support tracking-normal">
                  <span className={cn(Number(thisMonth.amount) >= Number(lastMonth.amount) ? 'text-success-ink' : 'text-danger-ink')}>
                    {Number(thisMonth.amount) >= Number(lastMonth.amount) ? '+' : '−'}
                    {Math.abs(Math.round(((Number(thisMonth.amount) - Number(lastMonth.amount)) / Number(lastMonth.amount)) * 100))}%
                  </span>{' '}
                  <span className="text-ink-2">vs last month</span>
                </span>
              )}
            </p>
            <div className="mt-6">
              {d.isPending ? (
                <Skeleton className="h-56 w-full" />
              ) : (
                <CapBars
                  label="Net spending per month"
                  data={spending.map((s) => ({ label: format(parseISO(`${s.month}-01`), 'MMM'), value: Number(s.amount) }))}
                  max={niceMax}
                  ticks={[0, niceMax / 4, niceMax / 2, (niceMax * 3) / 4, niceMax]}
                  formatTick={(v) => moneyCompact(v)}
                  formatValue={(v) => money(v)}
                  height={280}
                />
              )}
            </div>
          </Reveal>

          <Reveal delay={0.08} className="flex flex-col rounded-[var(--radius-2xl)] bg-surface p-5 sm:p-7">
            <div className="flex items-start justify-between">
              <h2 className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Where you park</h2>
            </div>
            {ins.isPending ? (
              <Skeleton className="mx-auto mt-6 size-56 rounded-full" />
            ) : zoneTotal === 0 ? (
              <p className="mt-6 text-sm text-ink-2">Your zones and on-time record will appear after your first stay.</p>
            ) : (
              <>
                <div className="mt-4">
                  <Gauge
                    label="Share of your bookings by zone"
                    segments={zones.map((z, i) => ({ label: z.name, value: z.bookings, color: ZONE_COLORS[i] ?? '#e3e6eb' }))}
                    minLabel={zoneTotal}
                    maxLabel={ins.data?.onTime.completed ?? 0}
                  >
                    <span className="text-[2.75rem] font-medium leading-none tracking-[-0.045em] text-ink tabular">
                      {onTimePct != null ? <>{String(onTimePct).replace('.', ',')}<span className="text-xl">%</span></> : '—'}
                    </span>
                    <span className="mt-2 text-support text-ink-2">on-time exits</span>
                  </Gauge>
                  <p className="mt-1 text-center text-meta text-ink-3">{zoneTotal} bookings · {ins.data?.onTime.completed ?? 0} completed stays</p>
                </div>
                <ul className="mt-6 space-y-3 border-t border-line pt-5">
                  {zones.map((z, i) => (
                    <li key={z.code} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2.5">
                        <span className="size-4 rounded-[5px]" style={{ background: ZONE_COLORS[i] ?? '#e3e6eb' }} aria-hidden />
                        <span className="font-medium text-ink">{z.name}</span>
                        <span className="text-ink-3">({Math.round((z.bookings / zoneTotal) * 100)}%)</span>
                      </span>
                      <span className="tabular text-ink">{z.bookings} stays</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Reveal>
        </div>
      </section>
    </div>
  );
}
