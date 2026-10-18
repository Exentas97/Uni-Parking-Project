import type { ReactNode } from 'react';
import { CalendarDays, Car, Clock, MapPin, SquareParking } from 'lucide-react';
import type { Quote, SpaceType } from '@/api/types';
import { SPACE_TYPES } from '@/lib/constants';
import { duration, interval, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/states';

function Row({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 text-ink-3 [&_svg]:size-4">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-meta text-ink-2">{label}</p>
        <div className="text-sm font-medium text-ink">{value}</div>
      </div>
    </div>
  );
}

export interface SummaryProps {
  lot: { name: string; address?: string };
  space?: { code: string; spaceType: SpaceType } | null;
  startAt?: string;
  endAt?: string;
  vehicle?: { registration: string; make: string; model: string } | null;
  quote?: Pick<Quote, 'lines' | 'totalAmount' | 'hourlyRate' | 'billableHours'> | null;
  quoteLoading?: boolean;
  footer?: ReactNode;
  className?: string;
  title?: string;
}

export function PriceBreakdown({ quote, loading }: { quote?: SummaryProps['quote']; loading?: boolean }) {
  if (loading) {
    return (
      <div className="space-y-2.5">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="mt-3 h-5 w-1/2" />
      </div>
    );
  }
  if (!quote) return <p className="text-support text-ink-2">Choose a space to see the price.</p>;
  return (
    <div>
      <dl className="space-y-2 text-sm">
        {quote.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-4">
            <dt className="text-ink-2">
              {l.kind === 'base'
                ? `${quote.billableHours} hour${quote.billableHours === 1 ? '' : 's'} × ${money(quote.hourlyRate)}${l.label.includes('daily cap') ? ' (daily cap applied)' : ''}`
                : l.label}
            </dt>
            <dd className={cn('tabular', l.kind === 'discount' ? 'text-success-ink' : 'text-ink')}>{money(l.amount)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
        <span className="text-sm font-medium text-ink">Total</span>
        <span className="text-heading font-semibold tabular text-ink">{money(quote.totalAmount)}</span>
      </div>
      <p className="mt-1.5 text-meta text-ink-2">Calculated by SmartPark at the current rates. Includes all fees.</p>
    </div>
  );
}

export function BookingSummary({ lot, space, startAt, endAt, vehicle, quote, quoteLoading, footer, className, title = 'Booking summary' }: SummaryProps) {
  return (
    <aside className={cn('rounded-xl border border-line bg-surface', className)} aria-label={title}>
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-card font-semibold text-ink">{title}</h2>
      </div>
      <div className="divide-y divide-line px-5">
        <Row icon={<MapPin />} label="Location" value={<span>{lot.name}{lot.address && <span className="block text-support font-normal text-ink-2">{lot.address}</span>}</span>} />
        {startAt && endAt && (
          <>
            <Row icon={<CalendarDays />} label="When" value={interval(startAt, endAt)} />
            <Row icon={<Clock />} label="Duration" value={duration(startAt, endAt)} />
          </>
        )}
        <Row
          icon={<SquareParking />}
          label="Space"
          value={space ? <span>{space.code} <span className="font-normal text-ink-2">· {SPACE_TYPES[space.spaceType].label}</span></span> : <span className="font-normal text-ink-3">Not selected yet</span>}
        />
        {vehicle !== undefined && (
          <Row icon={<Car />} label="Vehicle" value={vehicle ? <span>{vehicle.registration} <span className="font-normal text-ink-2">· {vehicle.make} {vehicle.model}</span></span> : <span className="font-normal text-ink-3">Not selected yet</span>} />
        )}
      </div>
      <div className="border-t border-line px-5 py-5">
        <PriceBreakdown quote={quote} loading={quoteLoading} />
      </div>
      {footer && <div className="border-t border-line px-5 py-4">{footer}</div>}
    </aside>
  );
}
