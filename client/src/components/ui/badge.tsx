import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BOOKING_STATUS, PAYMENT_STATUS, TICKET_STATUS, type Tone } from '@/lib/constants';
import type { BookingStatus } from '@/api/types';

const tones: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2 ring-line',
  brand: 'bg-brand-subtle text-brand-hover ring-brand/20',
  success: 'bg-success-subtle text-success-ink ring-success/20',
  warning: 'bg-warning-subtle text-warning-ink ring-warning/20',
  danger: 'bg-danger-subtle text-danger-ink ring-danger/20',
  info: 'bg-info-subtle text-info ring-info/20',
};
const dots: Record<Tone, string> = {
  neutral: 'bg-ink-3',
  brand: 'bg-brand',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

export function Badge({ tone = 'neutral', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-meta font-medium ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const s = BOOKING_STATUS[status];
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const s = PAYMENT_STATUS[status] ?? { label: status, tone: 'neutral' as Tone };
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function TicketStatusBadge({ status }: { status: string }) {
  const s = TICKET_STATUS[status] ?? { label: status, tone: 'neutral' as Tone };
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

/** Marks seeded development records so they are never mistaken for live data. */
export function DemoBadge() {
  return (
    <span title="Seeded demo record" className="inline-flex h-5 items-center rounded px-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-3 ring-1 ring-inset ring-line">
      Demo
    </span>
  );
}

export function SimulatedBadge() {
  return (
    <span title="No real money was moved" className="inline-flex h-5 items-center rounded px-1.5 text-[11px] font-medium uppercase tracking-wide text-warning-ink ring-1 ring-inset ring-warning/30">
      Simulated
    </span>
  );
}
