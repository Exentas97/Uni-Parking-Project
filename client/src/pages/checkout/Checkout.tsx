import { ParkedScene } from '@/art/scene';
import { colorHex } from '@/art/vehicle-spec';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Car, CreditCard, Hourglass, Plus, Printer, ShieldCheck, Smartphone, Ticket, TriangleAlert } from 'lucide-react';
import type { Booking, Hold, Vehicle } from '@/api/types';
import { useBooking, useCreateBooking, useHold, useSimulatePayment, useVehicles } from '@/api/queries';
import { ApiError, errorMessage } from '@/lib/api';
import { SPACE_COMPAT, vehicleLabel } from '@/lib/constants';
import { interval, money, time } from '@/lib/format';
import { idempotencyKey } from '@/lib/utils';
import { useCountdown } from '@/hooks/useCountdown';
import { RequireAuth } from '@/layouts/guards';
import { Button } from '@/components/ui/button';
import { RadioCards, Segmented } from '@/components/ui/controls';
import { FormError } from '@/components/ui/field';
import { Card, DescriptionList } from '@/components/ui/layout';
import { EmptyState, ErrorState, Notice, PageLoader, Skeleton } from '@/components/ui/states';
import { Stepper } from '@/components/ui/stepper';
import { BookingSummary, PriceBreakdown } from '@/components/parking/booking-summary';
import { VehicleForm } from '@/components/parking/vehicle-form';

const STEPS = ['Parking & time', 'Vehicle', 'Review', 'Payment', 'Confirmation'];

function storedKey(holdId: string) {
  const k = `sp.booking-key.${holdId}`;
  try {
    const existing = sessionStorage.getItem(k);
    if (existing) return existing;
    const fresh = idempotencyKey('bk');
    sessionStorage.setItem(k, fresh);
    return fresh;
  } catch {
    return idempotencyKey('bk');
  }
}

function HoldTimer({ hold }: { hold: Hold }) {
  const c = useCountdown(hold.expiresAt, hold.serverTime);
  if (!c) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-support tabular ${c.secs < 120 ? 'text-warning-ink' : 'text-ink-2'}`} role="timer" aria-live="off">
      <Hourglass className="size-3.5" aria-hidden />
      {c.expired ? 'Hold expired' : <>Space held for <span className="font-semibold">{c.label}</span></>}
    </span>
  );
}

function VehicleStep({ hold, selected, onSelect, onNext }: { hold: Hold; selected?: number; onSelect: (id: number) => void; onNext: () => void }) {
  const vehicles = useVehicles();
  const [adding, setAdding] = useState(false);
  const accepted = SPACE_COMPAT[hold.space.spaceType];

  useEffect(() => {
    if (!vehicles.data || selected) return;
    const preferred = vehicles.data.find((v) => v.isDefault && accepted.includes(v.vehicleType)) ?? vehicles.data.find((v) => accepted.includes(v.vehicleType));
    if (preferred) onSelect(preferred.id);
    if (vehicles.data.length === 0) setAdding(true);
  }, [vehicles.data, selected, accepted, onSelect]);

  if (vehicles.isPending) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (vehicles.isError) return <ErrorState compact error={vehicles.error} onRetry={() => vehicles.refetch()} />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-heading font-semibold text-ink">Which vehicle are you bringing?</h2>
        <p className="mt-1 text-sm text-ink-2">
          Space {hold.space.code} accepts: {accepted.map(vehicleLabel).join(', ').toLowerCase()}.
        </p>
      </div>

      {vehicles.data.length > 0 && (
        <RadioCards
          aria-label="Your vehicles"
          value={selected ? String(selected) : ''}
          onValueChange={(v) => onSelect(Number(v))}
          options={vehicles.data.map((v: Vehicle) => {
            const ok = accepted.includes(v.vehicleType);
            return {
              value: String(v.id),
              disabled: !ok,
              icon: <Car />,
              title: (
                <span className="flex items-center gap-2">
                  <span className="font-mono">{v.registration}</span>
                  {v.isDefault && <span className="rounded bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-2">Default</span>}
                </span>
              ),
              description: ok ? `${v.make} ${v.model} · ${v.color} · ${vehicleLabel(v.vehicleType)}` : `${vehicleLabel(v.vehicleType)} — not suitable for this space`,
            };
          })}
        />
      )}

      {adding ? (
        <Card className="p-5 sm:p-6">
          <h3 className="mb-5 text-card font-semibold text-ink">Add a vehicle</h3>
          <VehicleForm
            defaultType={accepted[0]}
            onCancel={vehicles.data.length ? () => setAdding(false) : undefined}
            onSaved={(v) => {
              toast.success(`${v.registration} added.`);
              setAdding(false);
              if (accepted.includes(v.vehicleType)) onSelect(v.id);
            }}
          />
        </Card>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus /> Add another vehicle
        </Button>
      )}

      <div className="flex justify-end border-t border-line pt-6">
        <Button size="lg" onClick={onNext} disabled={!selected}>
          Continue to review <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

function ReviewStep({ hold, vehicle, onBack, onConfirmed }: { hold: Hold; vehicle?: Vehicle; onBack: () => void; onConfirmed: (b: Booking) => void }) {
  const create = useCreateBooking();
  const key = useMemo(() => storedKey(hold.id), [hold.id]);
  const err = create.error instanceof ApiError ? create.error : null;

  function confirm() {
    if (!vehicle) return;
    create.mutate({ holdId: hold.id, vehicleId: vehicle.id, idempotencyKey: key }, { onSuccess: onConfirmed });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-heading font-semibold text-ink">Review your booking</h2>
        <p className="mt-1 text-sm text-ink-2">Check the details below. The price is calculated by SmartPark and locked when you continue.</p>
      </div>
      <Card className="p-5 sm:p-6">
        <DescriptionList
          items={[
            { label: 'Location', value: hold.lot.name },
            { label: 'When', value: interval(hold.startAt, hold.endAt) },
            { label: 'Space', value: hold.space.code },
            { label: 'Vehicle', value: vehicle ? `${vehicle.registration} · ${vehicle.make} ${vehicle.model}` : '—' },
          ]}
        />
      </Card>
      <Card className="p-5 sm:p-6">
        <h3 className="mb-4 text-card font-semibold text-ink">Price</h3>
        <PriceBreakdown quote={hold.quote} />
      </Card>
      <Notice tone="info" icon={<ShieldCheck />} title="Cancellation policy">
        Free cancellation up to 2 hours before arrival. Cancelling within 2 hours refunds 50%. Leaving more than 15 minutes late is charged at the overstay rate.
      </Notice>
      <FormError>{err ? err.message : create.isError ? errorMessage(create.error) : null}</FormError>
      <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft /> Change vehicle
        </Button>
        <Button size="lg" onClick={confirm} loading={create.isPending} disabled={!vehicle}>
          Confirm and continue to payment
        </Button>
      </div>
    </div>
  );
}

function PaymentStep({ booking }: { booking: Booking }) {
  const pay = useSimulatePayment();
  const [method, setMethod] = useState<'CARD' | 'WALLET'>('CARD');
  const [outcome, setOutcome] = useState<'approve' | 'decline'>('approve');
  const due = useCountdown(booking.paymentDueAt);
  const lastFailed = booking.payments.find((p) => p.kind === 'BOOKING' && p.status === 'FAILED');

  function submit() {
    // A fresh key per attempt: retries of the same click are deduplicated by the server,
    // while a deliberate second attempt after a decline is allowed.
    pay.mutate(
      { bookingReference: booking.reference, method, outcome, idempotencyKey: idempotencyKey('pay') },
      {
        onSuccess: (p) => {
          if (p.status === 'FAILED') toast.error('Payment declined by the simulator. Nothing was charged.');
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-heading font-semibold text-ink">Payment</h2>
          <p className="mt-1 text-sm text-ink-2">Booking {booking.reference} is reserved for you while you pay.</p>
        </div>
        {due && !due.expired && (
          <span className={`text-support tabular ${due.secs < 120 ? 'text-warning-ink' : 'text-ink-2'}`}>
            Complete within <span className="font-semibold">{due.label}</span>
          </span>
        )}
      </div>

      <Notice tone="warning" icon={<TriangleAlert />} title="Simulated payment">
        This is a demonstration payment flow. No card details are collected and no money is charged. Choose the outcome to see how SmartPark handles each case.
      </Notice>

      {(lastFailed || (pay.data && pay.data.status === 'FAILED')) && (
        <FormError>The last payment attempt was declined. Your booking is still reserved — you can try again.</FormError>
      )}
      {pay.isError && <FormError>{errorMessage(pay.error)}</FormError>}

      <section>
        <h3 className="mb-3 text-support font-semibold text-ink">Payment method</h3>
        <RadioCards
          aria-label="Payment method"
          value={method}
          onValueChange={(v) => setMethod(v as 'CARD' | 'WALLET')}
          className="sm:grid-cols-2"
          options={[
            { value: 'CARD', icon: <CreditCard />, title: 'Card', description: 'Simulated card payment' },
            { value: 'WALLET', icon: <Smartphone />, title: 'Mobile wallet', description: 'Simulated wallet payment' },
          ]}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-dashed border-line-strong bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-support font-semibold text-ink">Simulator outcome</h3>
          <p className="text-support text-ink-2">Decide whether this test payment succeeds.</p>
        </div>
        <Segmented
          aria-label="Simulator outcome"
          value={outcome}
          onValueChange={setOutcome}
          options={[
            { value: 'approve', label: 'Approve' },
            { value: 'decline', label: 'Decline' },
          ]}
        />
      </section>

      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-2">
          Amount due <span className="ml-1 text-heading font-semibold tabular text-ink">{money(booking.totalAmount)}</span>
        </p>
        <Button size="lg" onClick={submit} loading={pay.isPending} disabled={due?.expired}>
          Pay {money(booking.totalAmount)}
        </Button>
      </div>
    </div>
  );
}

function Confirmation({ booking }: { booking: Booking }) {
  return (
    <div className="text-center">
      <div className="mx-auto max-w-md">
        <ParkedScene color={colorHex(booking.vehicle.color)} />
      </div>
      <h2 className="mt-6 font-display text-[2.6rem] uppercase leading-[0.92] text-ink">
        {booking.space.code}. <span className="text-[#6B8A12]">Yours.</span>
      </h2>
      <p className="mx-auto mt-2 max-w-md text-body text-ink-2">We’ve issued your digital ticket. Show it at the entry barrier — it opens from 30 minutes before arrival.</p>

      <Card className="mx-auto mt-8 max-w-md p-5 text-left">
        <DescriptionList
          items={[
            { label: 'Booking reference', value: <span className="font-mono">{booking.reference}</span> },
            { label: 'Location', value: booking.lot.name },
            { label: 'When', value: interval(booking.startAt, booking.endAt) },
            { label: 'Space', value: booking.space.code },
            { label: 'Vehicle', value: booking.vehicle.registration },
            { label: 'Paid', value: <span className="tabular">{money(booking.totalAmount)}</span> },
          ]}
        />
      </Card>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {booking.ticket && (
          <>
            <Button asChild size="lg">
              <Link to={`/tickets/${booking.ticket.code}`}>
                <Ticket /> View ticket
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to={`/tickets/${booking.ticket.code}?print=1`}>
                <Printer /> Download or print
              </Link>
            </Button>
          </>
        )}
        <Button asChild size="lg" variant="ghost">
          <Link to="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}

function CheckoutInner() {
  const { holdId } = useParams();
  const hold = useHold(holdId);
  const vehicles = useVehicles();
  const [step, setStep] = useState<2 | 3>(2);
  const [vehicleId, setVehicleId] = useState<number>();
  const [createdRef, setCreatedRef] = useState<string>();
  const reference = hold.data?.booking?.reference ?? createdRef;
  const booking = useBooking(reference);

  if (hold.isPending || (reference && booking.isPending)) return <PageLoader />;
  if (hold.isError) {
    return (
      <EmptyState
        icon={<Hourglass />}
        title="This checkout link is no longer valid"
        description={errorMessage(hold.error)}
        action={<Button asChild><Link to="/book">Book a space</Link></Button>}
      />
    );
  }
  const h = hold.data;
  const b = booking.data;
  const paid = b && ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.status);
  const awaitingPayment = b?.status === 'PENDING_PAYMENT';
  const lapsed = (b && ['EXPIRED', 'CANCELLED'].includes(b.status)) || (!b && h.status !== 'ACTIVE');
  const current = paid ? 5 : awaitingPayment ? 4 : step;
  const vehicle = vehicles.data?.find((v) => v.id === vehicleId);

  if (lapsed) {
    return (
      <EmptyState
        icon={<Hourglass />}
        title={b?.status === 'CANCELLED' ? 'This booking was cancelled' : 'Your reservation expired'}
        description="Spaces are held for a short time so other drivers aren’t blocked. Choose your space again to continue — availability is checked live."
        action={
          <Button asChild>
            <Link to={`/book?startAt=${h.startAt}&endAt=${h.endAt}`}>Choose a space again</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <div className="mb-8 flex flex-col gap-5 sm:mb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to={`/book?startAt=${h.startAt}&endAt=${h.endAt}&space=${h.space.id}`} className="no-print inline-flex items-center gap-1.5 text-support text-ink-2 hover:text-ink">
            <ArrowLeft className="size-3.5" /> Back to {h.lot.name}
          </Link>
          {current < 4 && <HoldTimer hold={h} />}
        </div>
        <Stepper steps={STEPS} current={current} />
      </div>

      {current === 5 && b ? (
        <Confirmation booking={b} />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
          <div className="min-w-0">
            {current === 2 && <VehicleStep hold={h} selected={vehicleId} onSelect={setVehicleId} onNext={() => setStep(3)} />}
            {current === 3 && (
              <ReviewStep
                hold={h}
                vehicle={vehicle}
                onBack={() => setStep(2)}
                onConfirmed={(bk) => {
                  setCreatedRef(bk.reference);
                  hold.refetch();
                }}
              />
            )}
            {current === 4 && b && <PaymentStep booking={b} />}
          </div>
          <div className="order-first lg:order-none">
            <div className="lg:sticky lg:top-24">
              <BookingSummary
                lot={h.lot}
                space={h.space}
                startAt={h.startAt}
                endAt={h.endAt}
                vehicle={b ? b.vehicle : vehicle ?? null}
                quote={b ? { lines: h.quote.lines, totalAmount: b.totalAmount, hourlyRate: b.hourlyRate, billableHours: b.billableHours } : h.quote}
                className="hidden lg:block"
              />
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3 lg:hidden">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{h.lot.name} · {h.space.code}</p>
                  <p className="text-support text-ink-2">{interval(h.startAt, h.endAt)}</p>
                </div>
                <p className="shrink-0 pl-3 text-card font-semibold tabular text-ink">{money(b?.totalAmount ?? h.quote.totalAmount)}</p>
              </div>
              {awaitingPayment && b && <p className="mt-3 hidden text-center text-meta text-ink-3 lg:block">Reserved until {time(b.paymentDueAt)}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function Checkout() {
  return (
    <RequireAuth>
      <div className="container-narrow py-8 sm:py-12">
        <CheckoutInner />
      </div>
    </RequireAuth>
  );
}
