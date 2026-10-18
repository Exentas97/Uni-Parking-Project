import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CalendarX, CreditCard, MapPin, Ticket } from 'lucide-react';
import { useBooking } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { PAYMENT_KIND, PAYMENT_METHOD, SPACE_TYPES } from '@/lib/constants';
import { dateTime, duration, interval, money } from '@/lib/format';
import { BookingStatusBadge, PaymentStatusBadge, SimulatedBadge, TicketStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, DescriptionList, PageHeader } from '@/components/ui/layout';
import { EmptyState, ErrorState, Notice, PageLoader } from '@/components/ui/states';
import { CancelBookingDialog } from '@/components/parking/cancel-dialog';

export default function BookingDetail() {
  const { reference } = useParams();
  const booking = useBooking(reference);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (booking.isPending) return <PageLoader />;
  if (booking.isError) {
    return booking.error instanceof ApiError && booking.error.status === 404 ? (
      <EmptyState icon={<CalendarX />} title="Booking not found" description="It may belong to a different account, or the reference is incorrect." action={<Button asChild><Link to="/dashboard/bookings">Back to bookings</Link></Button>} />
    ) : (
      <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
    );
  }
  const b = booking.data;
  const cancellable = b.status === 'CONFIRMED' || b.status === 'PENDING_PAYMENT';

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Bookings', to: '/dashboard/bookings' }, { label: b.reference }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {b.lot.name}
            <BookingStatusBadge status={b.status} />
          </span>
        }
        description={<span className="font-mono text-support">{b.reference}</span>}
        actions={
          <>
            {b.ticket && (
              <Button asChild>
                <Link to={`/tickets/${b.ticket.code}`}>
                  <Ticket /> View ticket
                </Link>
              </Button>
            )}
            {cancellable && (
              <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                Cancel booking
              </Button>
            )}
          </>
        }
      />

      {b.status === 'PENDING_PAYMENT' && (
        <Notice tone="warning" className="mb-6" title="Payment not completed">
          This booking isn’t confirmed yet. Complete payment before {dateTime(b.paymentDueAt)}, or the space will be released.
          {b.checkoutId && (
            <Link to={`/checkout/${b.checkoutId}`} className="ml-1 font-medium text-ink underline underline-offset-2">
              Continue to payment
            </Link>
          )}
        </Notice>
      )}
      {b.status === 'CANCELLED' && (
        <Notice tone="info" className="mb-6" title={`Cancelled ${b.cancelledAt ? dateTime(b.cancelledAt) : ''}`}>
          {b.cancellationReason}
          {Number(b.refundAmount) > 0 && ` · ${money(b.refundAmount)} refunded.`}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Reservation" />
            <div className="px-5 py-5 sm:px-6">
              <DescriptionList
                items={[
                  { label: 'When', value: interval(b.startAt, b.endAt) },
                  { label: 'Duration', value: duration(b.startAt, b.endAt) },
                  { label: 'Space', value: `${b.space.code} · ${SPACE_TYPES[b.space.spaceType].label}` },
                  { label: 'Vehicle', value: <span><span className="font-mono">{b.vehicle.registration}</span> · {b.vehicle.make} {b.vehicle.model}</span> },
                  { label: 'Location', value: <Link to={`/zones`} className="inline-flex items-center gap-1 hover:text-brand-deep"><MapPin className="size-3.5" />{b.lot.address}</Link> },
                  { label: 'Booked', value: dateTime(b.createdAt) },
                ]}
              />
            </div>
          </Card>

          {b.session && (
            <Card>
              <CardHeader title="Parking session" />
              <div className="px-5 py-5 sm:px-6">
                <DescriptionList
                  items={[
                    { label: 'Entered', value: dateTime(b.session.entryAt) },
                    { label: 'Exited', value: b.session.exitAt ? dateTime(b.session.exitAt) : 'Still parked' },
                    ...(b.session.overstayMinutes > 0 ? [{ label: 'Overstay', value: `${b.session.overstayMinutes} min · ${money(b.session.extraCharge)}` }] : []),
                  ]}
                />
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Charges" />
            <div className="px-5 py-5 sm:px-6">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-ink-2">{b.billableHours} h × {money(b.hourlyRate)}</dt><dd className="tabular">{money(b.baseAmount)}</dd></div>
                {Number(b.discountAmount) > 0 && <div className="flex justify-between"><dt className="text-ink-2">Discount</dt><dd className="tabular text-success-ink">−{money(b.discountAmount)}</dd></div>}
                {Number(b.feeAmount) > 0 && <div className="flex justify-between"><dt className="text-ink-2">Fees</dt><dd className="tabular">{money(b.feeAmount)}</dd></div>}
                <div className="flex justify-between border-t border-line pt-3 font-semibold"><dt>Booking total</dt><dd className="tabular">{money(b.totalAmount)}</dd></div>
                {Number(b.overstayAmount) > 0 && <div className="flex justify-between"><dt className="text-ink-2">Overstay charge</dt><dd className="tabular">{money(b.overstayAmount)}</dd></div>}
                {Number(b.refundAmount) > 0 && <div className="flex justify-between"><dt className="text-ink-2">Refunded</dt><dd className="tabular text-success-ink">−{money(b.refundAmount)}</dd></div>}
              </dl>
            </div>
          </Card>

          <Card>
            <CardHeader title="Payments" description="Simulated transactions for this booking" />
            <div className="px-5 pb-3 pt-3 sm:px-6">
              {b.payments.length ? (
                <ul className="divide-y divide-line">
                  {b.payments.map((p) => (
                    <li key={p.reference} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <CreditCard className="size-4 shrink-0 text-ink-3" aria-hidden />
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-sm text-ink">{PAYMENT_KIND[p.kind]} · {PAYMENT_METHOD[p.method]} {p.isSimulated && <SimulatedBadge />}</p>
                          <p className="text-meta text-ink-2">{dateTime(p.createdAt)}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-medium tabular">{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</span>
                        <PaymentStatusBadge status={p.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-sm text-ink-2">No payment attempts yet.</p>
              )}
            </div>
          </Card>

          {b.ticket && (
            <Card className="flex items-center justify-between gap-4 p-5">
              <div>
                <p className="text-meta text-ink-2">Ticket</p>
                <p className="font-mono text-sm font-semibold text-ink">{b.ticket.code}</p>
              </div>
              <TicketStatusBadge status={b.ticket.status} />
            </Card>
          )}
        </div>
      </div>

      <CancelBookingDialog booking={b} open={cancelOpen} onOpenChange={setCancelOpen} />
    </>
  );
}
