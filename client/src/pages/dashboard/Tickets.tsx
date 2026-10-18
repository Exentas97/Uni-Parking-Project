import { Link } from 'react-router';
import { ArrowRight, QrCode, Ticket } from 'lucide-react';
import { useTickets } from '@/api/queries';
import { interval } from '@/lib/format';
import { TicketStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, PageHeader } from '@/components/ui/layout';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';

export default function Tickets() {
  const tickets = useTickets();
  const now = Date.now();
  const items = tickets.data ?? [];
  const current = items.filter((t) => t.status === 'VALID' && new Date(t.validUntil).getTime() > now);
  const past = items.filter((t) => !current.includes(t));

  const List = ({ list }: { list: typeof items }) => (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {list.map((t) => (
        <Link key={t.code} to={`/tickets/${t.code}`} className="group">
          <Card className="h-full p-5 transition-[border-color,box-shadow] duration-150 group-hover:border-line-strong group-hover:shadow-pop">
            <div className="flex items-start justify-between gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-deep">
                <QrCode className="size-5" />
              </span>
              <TicketStatusBadge status={t.status} />
            </div>
            <p className="mt-4 text-card font-semibold text-ink">{t.booking.lot.name}</p>
            <p className="mt-1 text-support text-ink-2">{interval(t.booking.startAt, t.booking.endAt)}</p>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-support">
              <span className="text-ink-2">
                Space <span className="font-medium text-ink">{t.booking.space.code}</span> · <span className="font-mono">{t.code}</span>
              </span>
              <ArrowRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Tickets" description="Digital tickets for your confirmed bookings. Each ticket admits one entry." />
      {tickets.isError ? (
        <Card>
          <ErrorState error={tickets.error} onRetry={() => tickets.refetch()} />
        </Card>
      ) : tickets.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState scene="barrier" icon={<Ticket />} title="No ticket, no entry" description="The barrier stays down until you book. Your pass lands here the second payment goes through." action={<Button asChild><Link to="/book">Book a space</Link></Button>} />
        </Card>
      ) : (
        <div className="space-y-10">
          <section>
            <h2 className="mb-4 text-card font-semibold text-ink">Ready to use <span className="font-normal text-ink-2">· {current.length}</span></h2>
            {current.length ? <List list={current} /> : <p className="text-sm text-ink-2">No active tickets right now.</p>}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="mb-4 text-card font-semibold text-ink">Used, expired or revoked <span className="font-normal text-ink-2">· {past.length}</span></h2>
              <List list={past} />
            </section>
          )}
        </div>
      )}
    </>
  );
}
