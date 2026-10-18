import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CalendarDays, ChevronRight, Plus } from 'lucide-react';
import { useBookings } from '@/api/queries';
import { BOOKING_STATUS } from '@/lib/constants';
import { dateShort, money, time } from '@/lib/format';
import { BookingStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList } from '@/components/ui/controls';
import { Input, SearchInput } from '@/components/ui/input';
import { Card, PageHeader } from '@/components/ui/layout';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

type Scope = 'upcoming' | 'past' | 'all';

export default function Bookings() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const scope = (sp.get('scope') as Scope) ?? 'upcoming';
  const status = sp.get('status') ?? '';
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  const page = Number(sp.get('page') ?? 1);
  const [q, setQ] = useState(sp.get('q') ?? '');

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };
  useEffect(() => {
    const t = setTimeout(() => (q !== (sp.get('q') ?? '') ? set({ q }) : undefined), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const bookings = useBookings({
    scope,
    q: sp.get('q') || undefined,
    status: status || undefined,
    from: from ? new Date(`${from}T00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
    page,
  });
  const filtered = !!(sp.get('q') || status || from || to);
  const open = (ref: string) => navigate(`/dashboard/bookings/${ref}`);

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Your reservations, past stays and cancellations."
        actions={
          <Button asChild>
            <Link to="/book">
              <Plus /> Book Parking
            </Link>
          </Button>
        }
      />
      <Tabs value={scope} onValueChange={(v) => set({ scope: v })}>
        <TabsList tabs={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }, { value: 'all', label: 'All' }]} />
      </Tabs>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_160px_160px]">
        <SearchInput value={q} onChange={setQ} placeholder="Search reference, location, plate…" />
        <Select
          value={status || 'all'}
          onValueChange={(v) => set({ status: v === 'all' ? '' : v })}
          options={[{ value: 'all', label: 'All statuses' }, ...Object.entries(BOOKING_STATUS).map(([value, s]) => ({ value, label: s.label }))]}
          aria-label="Filter by status"
        />
        <Input type="date" aria-label="From date" value={from} onChange={(e) => set({ from: e.target.value })} />
        <Input type="date" aria-label="To date" value={to} min={from} onChange={(e) => set({ to: e.target.value })} />
      </div>

      <Card className="mt-5 overflow-hidden">
        {bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
        ) : bookings.isPending ? (
          <TableSkeleton />
        ) : bookings.data.items.length === 0 ? (
          <EmptyState
            icon={<CalendarDays />}
            scene={filtered ? 'bay' : 'drive'}
            title={filtered ? 'Nothing parked here' : scope === 'upcoming' ? 'Nowhere to be' : 'Quiet in here'}
            description={filtered ? 'No bookings match these filters. Try clearing the search or widening the dates.' : scope === 'upcoming' ? 'No trips planned. Your car is getting restless — pick a bay, it takes about a minute.' : 'Not a single bay booked yet. Pick one on the floor plan and it shows up here.'}
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => { setQ(''); set({ q: '', status: '', from: '', to: '' }); }}>
                  Clear filters
                </Button>
              ) : (
                <Button asChild>
                  <Link to="/book">Book a space</Link>
                </Button>
              )
            }
          />
        ) : (
          <div className={bookings.isPlaceholderData ? 'opacity-60' : undefined}>
            <Table className="hidden lg:block">
              <THead>
                <Th>Booking</Th>
                <Th>Location</Th>
                <Th>Date</Th>
                <Th>Space</Th>
                <Th className="text-right">Total</Th>
                <Th>Status</Th>
                <Th><span className="sr-only">Open</span></Th>
              </THead>
              <TBody>
                {bookings.data.items.map((b) => (
                  <Tr key={b.reference} onClick={() => open(b.reference)}>
                    <Td className="font-mono text-support font-medium">
                      <Link to={`/dashboard/bookings/${b.reference}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand-deep">
                        {b.reference}
                      </Link>
                    </Td>
                    <Td className="max-w-56 truncate">{b.lot.name}</Td>
                    <Td>
                      <span className="block">{dateShort(b.startAt)}</span>
                      <span className="block text-meta text-ink-2">{time(b.startAt)} – {time(b.endAt)}</span>
                    </Td>
                    <Td>{b.space.code}</Td>
                    <Td className="text-right tabular">{money(b.totalAmount)}</Td>
                    <Td><BookingStatusBadge status={b.status} /></Td>
                    <Td className="w-10 text-ink-3"><ChevronRight className="size-4" /></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line lg:hidden">
              {bookings.data.items.map((b) => (
                <ListRow key={b.reference} onClick={() => open(b.reference)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{b.lot.name}</p>
                      <p className="mt-0.5 text-support text-ink-2">{dateShort(b.startAt)} · {time(b.startAt)} – {time(b.endAt)}</p>
                      <p className="mt-0.5 text-meta text-ink-3"><span className="font-mono">{b.reference}</span> · Space {b.space.code}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <BookingStatusBadge status={b.status} />
                      <span className="text-sm font-medium tabular text-ink">{money(b.totalAmount)}</span>
                    </div>
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={bookings.data.meta} onPage={(p) => set({ page: String(p) })} />
          </div>
        )}
      </Card>
    </>
  );
}
