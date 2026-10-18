import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Maximize2 } from 'lucide-react';
import type { Ticket } from '@/api/types';
import { BOOKING_STATUS, PAYMENT_STATUS, SPACE_TYPES, TICKET_STATUS } from '@/lib/constants';
import { dateShort, duration, money, time } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Dialog } from '@/components/ui/overlay';
import { VehiclePicture } from '@/art/scene';
import { vehicleSpec } from '@/art/vehicle-spec';

/** Wallet-pass field: tiny mono caps label over a value. */
function Field({ label, value, big, right, className }: { label: string; value: React.ReactNode; big?: boolean; right?: boolean; className?: string }) {
  return (
    <div className={cn('min-w-0', right && 'text-right', className)}>
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#16181D]/55">{label}</p>
      <p className={cn('mt-0.5 truncate text-[#16181D]', big ? 'font-display text-[1.6rem] uppercase leading-none' : 'text-sm font-semibold')}>{value}</p>
    </div>
  );
}

/** Notches + dashed tear line between the pass and its stub. */
function Perforation() {
  return (
    <div className="relative h-6" aria-hidden>
      <span className="absolute -left-3.5 top-0 size-6 rounded-full bg-canvas ring-2 ring-[#16181D] print:hidden" />
      <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-[#16181D]/25" />
      <span className="absolute -right-3.5 top-0 size-6 rounded-full bg-canvas ring-2 ring-[#16181D] print:hidden" />
    </div>
  );
}

/**
 * The parking pass: a boarding-pass style ticket with a tear-off stub carrying the
 * scannable QR. Reads well on a phone at the barrier and prints cleanly.
 */
export function TicketView({ ticket }: { ticket: Ticket }) {
  const [big, setBig] = useState(false);
  const b = ticket.booking;
  const status = TICKET_STATUS[ticket.status]!;
  const usable = ticket.status === 'VALID';
  const spec = vehicleSpec(b.vehicle);
  const stamp = ticket.status === 'USED' ? 'Used' : ticket.status === 'REVOKED' ? 'Void' : null;

  return (
    <article className="print-plain mx-auto w-full max-w-md" aria-label="Parking pass">
      {/* ── the pass ── */}
      <div className="overflow-hidden rounded-[28px] bg-[#FBF8F1] shadow-pop ring-2 ring-[#16181D]">
        <header className="flex items-center justify-between bg-[#16181D] px-5 py-3.5 text-[#F4EFE6]">
          <span className="font-display text-[1.15rem] uppercase leading-none tracking-wide">
            Smart<span className="text-[#C8E35A]">Park</span>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4EFE6]/70">Parking pass</span>
          <span className={cn('rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]', usable ? 'bg-[#C8E35A] text-[#16181D]' : 'bg-[#F4EFE6]/15 text-[#F4EFE6]')}>{status.label}</span>
        </header>

        {/* primary fields: where you go */}
        <div className="flex items-end justify-between gap-4 px-5 pt-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#16181D]/55">Your bay</p>
            <p className="font-display text-[4.25rem] uppercase leading-[0.85] text-[#16181D]">{b.space.code}</p>
          </div>
          <div className="pb-1 text-right">
            <Field label="Zone" value={b.space.zone} big right />
          </div>
        </div>
        <p className="px-5 pt-2 text-support text-[#16181D]/70">
          {b.lot.name} · {b.lot.address}
        </p>

        {/* entry → depart, like a flight route */}
        <div className="mx-5 mt-5 grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl bg-[#F1EBDD] px-4 py-3.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#16181D]/55">Entry</p>
            <p className="font-display text-[1.6rem] leading-none text-[#16181D]">{time(b.startAt)}</p>
            <p className="mt-1 text-meta text-[#16181D]/60">{dateShort(b.startAt)}</p>
          </div>
          <div className="relative flex h-10 items-center" aria-hidden>
            <span className="absolute inset-x-0 top-1/2 border-t-2 border-dotted border-[#16181D]/30" />
            <span className="relative mx-auto rounded-full bg-[#16181D] px-2 py-0.5 font-mono text-[10px] text-[#C8E35A]">{duration(b.startAt, b.endAt)}</span>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#16181D]/55">Depart by</p>
            <p className="font-display text-[1.6rem] leading-none text-[#16181D]">{time(b.endAt)}</p>
            <p className="mt-1 text-meta text-[#16181D]/60">{dateShort(b.endAt)}</p>
          </div>
        </div>

        {/* your car + plate */}
        <div className="mt-4 flex items-center gap-4 px-5">
          <div className="-my-2 w-36 shrink-0">
            <VehiclePicture spec={spec} alt={`${b.vehicle.color} ${b.vehicle.make} ${b.vehicle.model}`} />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-md border-2 border-[#16181D] bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-wider text-[#16181D]">{b.vehicle.registration}</span>
            <p className="mt-1 truncate text-meta text-[#16181D]/60">
              {b.vehicle.color} {b.vehicle.make} {b.vehicle.model}
            </p>
          </div>
        </div>

        {/* secondary fields */}
        <div className="grid grid-cols-3 gap-3 px-5 pb-5 pt-4">
          <Field label="Holder" value={`${ticket.holder.firstName} ${ticket.holder.lastInitial}.`} />
          <Field label="Bay type" value={SPACE_TYPES[b.space.spaceType].label} />
          <Field label="Paid" value={b.paymentStatus === 'PAID' ? money(b.totalAmount) : (PAYMENT_STATUS[b.paymentStatus]?.label ?? b.paymentStatus)} right />
        </div>

        {/* ── tear-off stub ── */}
        <Perforation />
        <div className="px-5 pb-5 pt-1">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => ticket.qrPayload && setBig(true)}
            disabled={!ticket.qrPayload}
            className="group relative shrink-0 rounded-2xl bg-white p-2.5 ring-2 ring-[#16181D] focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label="Show QR code full screen"
          >
            {ticket.qrPayload ? (
              <QRCodeSVG value={ticket.qrPayload} size={128} level="M" marginSize={0} fgColor="#16181D" className={cn(!usable && 'opacity-25')} title="Ticket QR code — scan at the entry barrier" />
            ) : (
              <span className="flex size-32 items-center justify-center text-meta text-ink-3">QR unavailable</span>
            )}
            {stamp && (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="-rotate-12 rounded-md border-[3px] border-[#FF6B4A] px-2 font-display text-[1.8rem] uppercase leading-tight text-[#FF6B4A]">{stamp}</span>
              </span>
            )}
            {usable && ticket.qrPayload && (
              <span className="no-print absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-[#C8E35A] text-[#16181D] ring-2 ring-[#16181D] transition-transform group-hover:scale-110 [&_svg]:size-3">
                <Maximize2 />
              </span>
            )}
          </button>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#16181D]/55">Scan at the barrier</p>
            <p className="mt-1 font-mono text-sm font-bold tracking-wider text-[#16181D]">{ticket.code}</p>
            <p className="mt-2 text-meta text-[#16181D]/70">
              {usable
                ? 'Opens 30 min before entry. Works once. Tap the code to make it big.'
                : ticket.status === 'USED'
                  ? `Used for entry${ticket.usedAt ? ` at ${time(ticket.usedAt)}` : ''}. It can’t be used again.`
                  : 'This pass was revoked and no longer opens the barrier.'}
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between border-t-2 border-dotted border-[#16181D]/20 pt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#16181D]/55">
          <span>Ref {b.reference}</span>
          <span>{BOOKING_STATUS[b.status].label}</span>
        </div>
        </div>
      </div>

      {/* barrier mode: big, bright, nothing else */}
      <Dialog open={big} onOpenChange={setBig} title={`Pass for ${b.space.code}`} description="Hold your phone up to the scanner.">
        {ticket.qrPayload && (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="rounded-2xl bg-white p-4 ring-2 ring-[#16181D]">
              <QRCodeSVG value={ticket.qrPayload} size={260} level="M" marginSize={0} fgColor="#16181D" title="Ticket QR code" />
            </div>
            <p className="font-mono text-base font-bold tracking-wider text-ink">{ticket.code}</p>
          </div>
        )}
      </Dialog>
    </article>
  );
}
