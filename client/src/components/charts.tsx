import type { ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, parseISO } from 'date-fns';
import { BOOKING_STATUS } from '@/lib/constants';
import { money, moneyCompact } from '@/lib/format';
import type { BookingStatus } from '@/api/types';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { ChartColumn } from 'lucide-react';

// Single-series charts: one brand hue, one axis, recessive grid, tooltip on hover.
const BRAND = '#0D9488';
const GRID = '#E2E8F0';
const AXIS = { fontSize: 12, fill: '#64748B' };

type Point = { date: string; revenue: string | number; bookings: number; occupancy: number };

function TooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-support shadow-pop">
      <p className="text-meta text-ink-2">{title}</p>
      <div className="mt-0.5 font-semibold tabular text-ink">{children}</div>
    </div>
  );
}

const dayLabel = (d: string) => format(parseISO(d), 'd MMM');
const longDay = (d: string) => format(parseISO(d), 'EEE, d MMM yyyy');

export function ChartFrame({ loading, empty, height = 240, children }: { loading?: boolean; empty?: boolean; height?: number; children: ReactNode }) {
  if (loading)
    return (
      <div style={{ height }}>
        <Skeleton className="h-full w-full rounded-lg" />
      </div>
    );
  if (empty) return <EmptyState compact icon={<ChartColumn />} title="No data for this period" description="Try a longer date range." />;
  return <div style={{ height }} className="w-full">{children}</div>;
}

const xAxisProps = (n: number) => ({
  dataKey: 'date',
  tickFormatter: dayLabel,
  tick: AXIS,
  tickLine: false,
  axisLine: { stroke: GRID },
  minTickGap: 24,
  interval: n > 14 ? ('preserveStartEnd' as const) : 0,
});

export function RevenueChart({ data, height = 240 }: { data: Point[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, revenue: Number(d.revenue) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={BRAND} stopOpacity={0.18} />
            <stop offset="100%" stopColor={BRAND} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis {...xAxisProps(rows.length)} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => moneyCompact(v)} />
        <Tooltip cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }} content={({ active, payload }) => (active && payload?.[0] ? <TooltipBox title={longDay(payload[0].payload.date)}>{money(payload[0].value as number)} net revenue</TooltipBox> : null)} />
        <Area type="monotone" dataKey="revenue" stroke={BRAND} strokeWidth={2} fill="url(#rev)" activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BookingsChart({ data, height = 240 }: { data: Point[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis {...xAxisProps(data.length)} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
        <Tooltip cursor={{ fill: '#F1F5F9' }} content={({ active, payload }) => (active && payload?.[0] ? <TooltipBox title={longDay(payload[0].payload.date)}>{payload[0].value as number} bookings created</TooltipBox> : null)} />
        <Bar dataKey="bookings" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function OccupancyChart({ data, height = 240 }: { data: Point[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis {...xAxisProps(data.length)} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} domain={[0, (max: number) => Math.min(100, Math.ceil((max + 5) / 10) * 10)]} tickFormatter={(v) => `${v}%`} />
        <Tooltip cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }} content={({ active, payload }) => (active && payload?.[0] ? <TooltipBox title={longDay(payload[0].payload.date)}>{payload[0].value as number}% of space-hours booked</TooltipBox> : null)} />
        <Line type="monotone" dataKey="occupancy" stroke={BRAND} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Status distribution as labelled horizontal bars: identity is carried by text, not color. */
export function StatusBars({ data }: { data: { status: BookingStatus; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const order: BookingStatus[] = ['COMPLETED', 'CONFIRMED', 'CHECKED_IN', 'PENDING_PAYMENT', 'CANCELLED', 'EXPIRED'];
  const rows = order.map((s) => ({ status: s, count: data.find((d) => d.status === s)?.count ?? 0 }));
  if (!total) return <EmptyState compact icon={<ChartColumn />} title="No bookings in this period" />;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const pct = (r.count / total) * 100;
        return (
          <li key={r.status} title={`${BOOKING_STATUS[r.status].label}: ${r.count} (${pct.toFixed(1)}%)`}>
            <div className="mb-1.5 flex items-baseline justify-between text-support">
              <span className="text-ink">{BOOKING_STATUS[r.status].label}</span>
              <span className="tabular text-ink-2">
                <span className="font-medium text-ink">{r.count.toLocaleString()}</span> · {pct.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-subtle">
              <div className="h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${Math.max(pct, r.count ? 1 : 0)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
