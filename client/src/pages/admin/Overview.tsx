import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { startOfDay, startOfMonth, subDays } from 'date-fns';
import { ArrowUpRight, Ellipsis, FileDown, ScanQrCode } from 'lucide-react';
import { useAdminQuery, type OpsDashboard, type Overview as OverviewData, type Paged } from '@/api/admin';
import type { Booking } from '@/api/types';
import { useMe } from '@/api/queries';
import { vehicleLabel } from '@/lib/constants';
import { dateShort, money, number, time } from '@/lib/format';
import { BookingStatusBadge, DemoBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { ListRow, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { CapBars, Delta, DotBars, Gauge, InfoTile, PeriodTabs } from '@/components/viz';
import { CarStage } from '@/components/car/car-visual';
import { vehicleSpec } from '@/art/vehicle-spec';
import { Reveal } from '@/motion/reveal';

type Period = 'today' | 'week' | 'month';
const PERIODS = [
  { value: 'today' as const, label: 'Today' },
  { value: 'week' as const, label: 'This Week' },
  { value: 'month' as const, label: 'This Month' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

function StatCard({ title, value, delta, to, children }: { title: string; value: React.ReactNode; delta?: React.ReactNode; to?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-2xl)] bg-surface p-5 shadow-[0_1px_2px_rgb(21_23_28/0.04)] sm:p-6">
      <div className="flex items-start justify-between">
        <p className="text-support text-ink-2">{title}</p>
        {to && (
          <Link to={to} aria-label={`Open ${title}`} className="-mr-1 -mt-1 rounded-full p-1.5 text-ink-3 transition-colors hover:bg-subtle hover:text-ink">
            <Ellipsis className="size-4" />
          </Link>
        )}
      </div>
      <p className="mt-2 text-[2rem] font-medium leading-none tracking-[-0.04em] text-ink tabular">
        {value} {delta && <span className="text-[1.375rem] tracking-normal">{delta}</span>}
      </p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

export default function Overview() {
  const me = useMe();
  const isAdmin = me.data?.role === 'ADMIN';
  const navigate = useNavigate();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [period, setPeriod] = useState<Period>('today');
  const range = useMemo(() => {
    const now = new Date();
    const from = period === 'today' ? startOfDay(now) : period === 'week' ? startOfDay(subDays(now, 6)) : startOfMonth(now);
    return { from: from.toISOString(), to: new Date(Math.ceil(now.getTime() / 60000) * 60000).toISOString() };
  }, [period]);

  const ops = useAdminQuery<OpsDashboard>('/dashboard', { year }, { refetchInterval: 60_000 });
  const overview = useAdminQuery<OverviewData>('/overview', range);
  const recent = useAdminQuery<Paged<Booking>>('/bookings', { pageSize: 6, sort: 'createdAt', dir: 'desc' });
  const d = ops.data;
  const latest = d?.latestArrival;
  const s = d?.statusNow;
  const occupiedPct = s && s.total ? Math.round(((s.total - s.available - s.outOfService) / Math.max(1, s.total - s.outOfService)) * 1000) / 10 : null;
  const months = d?.months ?? [];
  const nowMonth = new Date().getMonth();
  const curOcc = year === thisYear ? months[nowMonth]?.occupancy : null;
  const prevOcc = year === thisYear && nowMonth > 0 ? months[nowMonth - 1]?.occupancy : null;
  const gaugeSegs = s
    ? [
        { label: 'Parked now', value: s.parked, color: '#2f62f0' },
        { label: 'Reserved', value: s.reserved, color: '#9aa0ab' },
        { label: 'Held at checkout', value: s.held, color: '#1fa35b' },
        { label: 'Available', value: s.available, color: '#e3e6eb' },
      ]
    : [];

  if (ops.isError) return <ErrorState error={ops.error} onRetry={() => ops.refetch()} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodTabs label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        {isAdmin ? (
          <Button asChild>
            <a href={`/api/v1/admin/reports/bookings.csv?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`} download>
              <FileDown /> Export report
            </a>
          </Button>
        ) : (
          <Button asChild>
            <Link to="/admin/tickets"><ScanQrCode /> Verify ticket</Link>
          </Button>
        )}
      </div>

      {/* Latest arrival + their car */}
      <section aria-labelledby="latest-title" className="grid items-center gap-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <div>
          <h1 id="latest-title" className="mb-3 text-support text-ink-2">
            <span className="font-medium text-ink">{d?.facility?.name ?? 'Facility'}</span> · latest arrival {latest ? `at ${time(latest.entryAt)}` : ''}
          </h1>
          {ops.isPending ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[98px] rounded-[var(--radius-xl)]" />)}</div>
          ) : latest ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <InfoTile label="Zone" value={latest.zone} />
              <InfoTile label="Driver" value={latest.driver} />
              <InfoTile label="Space" value={latest.space} />
              <InfoTile label="Vehicle type" value={vehicleLabel(latest.vehicle.vehicleType)} />
              <InfoTile label="Parking code" value={<span className="font-mono text-[1.0625rem]">{latest.ticketCode ?? latest.reference}</span>} />
              <InfoTile label="Booked until" value={`${dateShort(latest.until)} · ${time(latest.until)}`} />
            </div>
          ) : (
            <div className="rounded-[var(--radius-xl)] bg-white/70 p-6 text-sm text-ink-2 ring-1 ring-white">No vehicles have entered yet.</div>
          )}
        </div>
        <div className="relative">
          {latest ? (
            <>
              <CarStage spec={vehicleSpec(latest.vehicle)} cameraYaw={1.12} cameraPitch={0.12} zoom={0.66} className="aspect-[16/9] w-full" label={`The latest arrival, a ${latest.vehicle.color} ${latest.vehicle.make} ${latest.vehicle.model}`} />
              <div className="pointer-events-none absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white/85 px-3.5 py-1.5 text-support shadow-[0_1px_2px_rgb(21_23_28/0.06)] backdrop-blur">
                <span className="font-mono font-medium text-ink">{latest.vehicle.registration}</span>
                <span className="text-ink-3">·</span>
                <span className="text-ink-2">{latest.vehicle.make} {latest.vehicle.model}</span>
              </div>
            </>
          ) : (
            <Skeleton className="aspect-[16/9] w-full rounded-[var(--radius-2xl)]" />
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-[var(--radius-3xl)] bg-white/50 p-3 ring-1 ring-white/70 sm:p-4" aria-label="Operations">
        <div className="grid gap-4 lg:grid-cols-3">
          <StatCard title="Cars on site" to="/admin/sessions" value={d ? d.today.onSiteNow : '—'} delta={d && d.today.onSiteYesterday != null ? <Delta value={d.today.onSiteNow - d.today.onSiteYesterday} /> : undefined}>
            <DotBars values={d ? d.today.hours.map((h) => h.onSite) : Array(24).fill(null)} startLabel="00:00" endLabel="23:00" label="Vehicles on site per hour today" bucketLabel={hh} format={(v) => `${v} on site`} />
          </StatCard>
          <StatCard title="Bookings today" to="/admin/bookings" value={d ? d.today.bookingsSoFar : '—'} delta={d ? <Delta value={d.today.bookingsSoFar - d.today.bookingsYesterday} /> : undefined}>
            <DotBars values={d ? d.today.hours.map((h) => h.bookings) : Array(24).fill(null)} startLabel="00:00" endLabel="23:00" label="Bookings created per hour today" bucketLabel={hh} format={(v) => `${v} created`} />
          </StatCard>
          <StatCard title="Available spaces" to="/admin/spaces" value={d ? d.today.freeNow : '—'} delta={d ? <Delta value={d.today.freeNow - d.today.freeYesterday} /> : undefined}>
            <DotBars values={d ? d.today.hours.map((h) => h.free) : Array(24).fill(null)} startLabel="00:00" endLabel="23:00" label="Spaces free for booking in each hour today, from current reservations" bucketLabel={hh} format={(v) => `${v} free`} />
          </StatCard>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <Reveal className="rounded-[var(--radius-2xl)] bg-surface p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Occupancy performance</h2>
              <Select size="sm" value={String(year)} onValueChange={(v) => setYear(Number(v))} options={[thisYear, thisYear - 1].map((y) => ({ value: String(y), label: String(y) }))} aria-label="Year" className="w-28" />
            </div>
            <p className="mt-4 flex flex-wrap items-baseline gap-x-3 text-[2.75rem] font-medium leading-none tracking-[-0.045em] text-ink tabular">
              {curOcc != null ? <>{String(curOcc).replace('.', ',')}%</> : year === thisYear ? '—' : `${year}`}
              {curOcc != null && prevOcc != null && prevOcc > 0 && (
                <span className="text-support tracking-normal">
                  <span className={curOcc >= prevOcc ? 'text-success-ink' : 'text-danger-ink'}>
                    {curOcc >= prevOcc ? '+' : '−'}
                    {Math.abs(Math.round((curOcc - prevOcc) * 10) / 10)} pts
                  </span>{' '}
                  <span className="text-ink-2">vs last month</span>
                </span>
              )}
            </p>
            <p className="mt-2 text-meta text-ink-2">Booked space-time as a share of available space-time, per month.</p>
            <div className="mt-6">
              {ops.isPending ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                (() => {
                  const top = Math.max(20, ...months.map((m) => m.occupancy ?? 0));
                  const max = Math.min(100, Math.ceil(top / 20) * 20);
                  return (
                    <CapBars
                      label={`Monthly occupancy in ${year}`}
                      data={months.map((m) => ({ label: MONTHS[m.month - 1]!, value: m.occupancy }))}
                      max={max}
                      ticks={Array.from({ length: 6 }, (_, i) => Math.round((max / 5) * i))}
                      height={300}
                    />
                  );
                })()
              )}
            </div>
          </Reveal>

          <Reveal delay={0.08} className="flex flex-col rounded-[var(--radius-2xl)] bg-surface p-5 sm:p-7">
            <div className="flex items-start justify-between">
              <h2 className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Parking right now</h2>
              <Link to="/admin/zones" aria-label="Zones" className="rounded-full p-1.5 text-ink-3 hover:bg-subtle hover:text-ink"><Ellipsis className="size-4" /></Link>
            </div>
            {s ? (
              <>
                <div className="mt-4">
                  <Gauge label="Spaces by current status" segments={gaugeSegs} minLabel={s.total} maxLabel={s.available}>
                    <span className="text-[2.75rem] font-medium leading-none tracking-[-0.045em] text-ink tabular">
                      {occupiedPct != null ? <>{String(occupiedPct).replace('.', ',')}<span className="text-xl">%</span></> : '—'}
                    </span>
                    <span className="mt-2 text-support text-ink-2">in use now</span>
                  </Gauge>
                </div>
                <ul className="mt-6 space-y-3 border-t border-line pt-5">
                  {gaugeSegs.map((g) => (
                    <li key={g.label} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2.5">
                        <span className="size-4 rounded-[5px]" style={{ background: g.color }} aria-hidden />
                        <span className="font-medium text-ink">{g.label}</span>
                        <span className="text-ink-3">({s.total ? Math.round((g.value / s.total) * 100) : 0}%)</span>
                      </span>
                      <span className="tabular text-ink">{number(g.value)} slots</span>
                    </li>
                  ))}
                  {s.outOfService > 0 && (
                    <li className="flex items-center justify-between gap-3 text-sm text-ink-2">
                      <span className="pl-[26px]">Out of service</span>
                      <span className="tabular">{s.outOfService} slots</span>
                    </li>
                  )}
                </ul>
              </>
            ) : (
              <Skeleton className="mx-auto mt-6 size-56 rounded-full" />
            )}
          </Reveal>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
          <div className="rounded-[var(--radius-2xl)] bg-ink p-6 text-white sm:p-7">
            <p className="text-support text-white/60">Net revenue · {PERIODS.find((p) => p.value === period)!.label.toLowerCase()}</p>
            <p className="mt-3 text-[2.5rem] font-medium leading-none tracking-[-0.045em] tabular">{overview.data ? money(overview.data.metrics.revenue.net) : '—'}</p>
            {overview.data && (
              <dl className="mt-6 grid grid-cols-2 gap-3 text-support">
                <div className="rounded-[var(--radius-xl)] bg-white/8 p-3"><dt className="text-white/60">Collected</dt><dd className="mt-1 font-medium tabular">{money(overview.data.metrics.revenue.gross)}</dd></div>
                <div className="rounded-[var(--radius-xl)] bg-white/8 p-3"><dt className="text-white/60">Refunded</dt><dd className="mt-1 font-medium tabular">{money(overview.data.metrics.revenue.refunds)}</dd></div>
                <div className="rounded-[var(--radius-xl)] bg-white/8 p-3"><dt className="text-white/60">Bookings made</dt><dd className="mt-1 font-medium tabular">{number(overview.data.metrics.bookings)}</dd></div>
                <div className="rounded-[var(--radius-xl)] bg-white/8 p-3"><dt className="text-white/60">Active bookings</dt><dd className="mt-1 font-medium tabular">{number(overview.data.metrics.activeBookings)}</dd></div>
              </dl>
            )}
            <p className="mt-5 text-meta text-white/50">All payments are simulated.</p>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-2xl)] bg-surface">
            <div className="flex items-center justify-between px-5 pb-3 pt-5 sm:px-6">
              <h2 className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Recent bookings</h2>
              <Button asChild variant="ghost" size="sm"><Link to="/admin/bookings">View all <ArrowUpRight /></Link></Button>
            </div>
            {recent.isPending ? (
              <TableSkeleton rows={5} />
            ) : recent.data && recent.data.items.length ? (
              <>
                <Table className="hidden md:block">
                  <THead>
                    <Th>Reference</Th>
                    <Th>Customer</Th>
                    <Th>Space</Th>
                    <Th>Start</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Status</Th>
                  </THead>
                  <TBody>
                    {recent.data.items.map((b) => (
                      <Tr key={b.reference} onClick={() => navigate(`/admin/bookings?q=${b.reference}`)}>
                        <Td className="font-mono text-support font-medium"><span className="flex items-center gap-2">{b.reference}{b.isDemo && <DemoBadge />}</span></Td>
                        <Td>{b.customer ? `${b.customer.firstName} ${b.customer.lastName}` : '—'}</Td>
                        <Td>{b.space.code}</Td>
                        <Td className="text-ink-2">{dateShort(b.startAt)}, {time(b.startAt)}</Td>
                        <Td className="text-right tabular">{money(b.totalAmount)}</Td>
                        <Td><BookingStatusBadge status={b.status} /></Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
                <div className="divide-y divide-line md:hidden">
                  {recent.data.items.map((b) => (
                    <ListRow key={b.reference} onClick={() => navigate(`/admin/bookings?q=${b.reference}`)}>
                      <div className="flex justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{b.space.code} · {b.customer?.firstName}</p>
                          <p className="text-meta text-ink-2"><span className="font-mono">{b.reference}</span> · {dateShort(b.startAt)}</p>
                        </div>
                        <BookingStatusBadge status={b.status} />
                      </div>
                    </ListRow>
                  ))}
                </div>
              </>
            ) : (
              <p className="px-6 pb-6 text-sm text-ink-2">No bookings yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
