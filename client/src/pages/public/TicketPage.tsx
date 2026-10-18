import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, CalendarCheck, CalendarPlus, Printer, Ticket as TicketIcon } from 'lucide-react';
import type { Ticket } from '@/api/types';
import { useTicket } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { RequireAuth } from '@/layouts/guards';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/states';
import { TicketView } from '@/components/parking/ticket-view';

const icsDate = (v: string) => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** A calendar event for the stay, with the bay and ticket code in it — the "add to wallet" of the web. */
function addToCalendar(t: Ticket) {
  const b = t.booking;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SmartPark//Pass//EN',
    'BEGIN:VEVENT',
    `UID:${t.code}@smartpark`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(b.startAt)}`,
    `DTEND:${icsDate(b.endAt)}`,
    `SUMMARY:Parking · bay ${b.space.code}`,
    `LOCATION:${b.lot.name}\\, ${b.lot.address.replace(/,/g, '\\,')}`,
    `DESCRIPTION:Ticket ${t.code} · ${b.vehicle.registration}. Show the QR at the entry barrier.`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Your SmartPark bay opens now',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `smartpark-${b.space.code}.ics` });
  a.click();
  URL.revokeObjectURL(url);
}

function TicketInner() {
  const { code } = useParams();
  const [sp, setSp] = useSearchParams();
  const ticket = useTicket(code);

  // "Download or print" opens the browser print dialog, where the ticket can be saved as PDF.
  useEffect(() => {
    if (ticket.data && sp.get('print') === '1') {
      const t = setTimeout(() => {
        window.print();
        setSp({}, { replace: true });
      }, 300);
      return () => clearTimeout(t);
    }
  }, [ticket.data, sp, setSp]);

  if (ticket.isPending) return <PageLoader />;
  if (ticket.isError) {
    return ticket.error instanceof ApiError && ticket.error.status === 404 ? (
      <EmptyState icon={<TicketIcon />} title="Ticket not found" description="Check the link, or find your tickets in your dashboard." action={<Button asChild><Link to="/dashboard/tickets">My tickets</Link></Button>} />
    ) : (
      <ErrorState error={ticket.error} onRetry={() => ticket.refetch()} />
    );
  }

  return (
    <>
      <div className="no-print mx-auto mb-6 flex max-w-md items-center justify-between">
        <Link to="/dashboard/tickets" className="inline-flex items-center gap-1.5 text-support text-ink-2 hover:text-ink">
          <ArrowLeft className="size-3.5" /> All tickets
        </Link>
      </div>
      <TicketView ticket={ticket.data} />
      <div className="no-print mx-auto mt-6 grid max-w-md grid-cols-2 gap-2">
        {ticket.data.status === 'VALID' && (
          <Button className="col-span-2" onClick={() => addToCalendar(ticket.data)}>
            <CalendarPlus /> Add to calendar
          </Button>
        )}
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer /> Print / PDF
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/dashboard/bookings/${ticket.data.booking.reference}`}>
            <CalendarCheck /> View booking
          </Link>
        </Button>
      </div>
    </>
  );
}

export default function TicketPage() {
  return (
    <RequireAuth>
      <div className="container-narrow py-8 sm:py-12 print:p-0">
        <TicketInner />
      </div>
    </RequireAuth>
  );
}
