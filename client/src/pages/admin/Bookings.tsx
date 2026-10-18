import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CalendarCheck, Ticket } from 'lucide-react';
import { useAdminQuery, type AdminLot, type Paged } from '@/api/admin';
import type { Booking } from '@/api/types';
import { useMe } from '@/api/queries';
import { BOOKING_STATUS, PAYMENT_KIND, SPACE_TYPES } from '@/lib/constants';
import { dateShort, dateTime, duration, interval, money, time } from '@/lib/format';
import { BookingStatusBadge, DemoBadge, PaymentStatusBadge, SimulatedBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/input';
import { Card, DescriptionList, PageHeader } from '@/components/ui/layout';
import { Sheet } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ListRow, Pagination, SortableTh, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { CancelBookingDialog } from '@/components/parking/cancel-dialog';

type SortKey = 'createdAt' | 'startAt' | 'totalAmount' | 'reference';

function BookingSheet({ booking, open, onOpenChange, isAdmin }: { booking: Booking | null; open: boolean; onOpenChange: (o: boolean) => void; isAdmin: boolean }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  if (!booking) return null;
  const b = booking;
  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} title={<span className="font-mono">{b.reference}</span>} className="w-[min(460px,calc(100vw-2rem))]">
        <div className="space-y-6 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={b.status} />
            <PaymentStatusBadge status={b.paymentStatus} />
            {b.isDemo && <DemoBadge />}
          </div>
          <section>
            <h3 className="mb-3 text-support font-semibold text-ink">Reservation</h3>
            <DescriptionList
              items={[
                { label: 'Customer', value: b.customer ? <span>{b.customer.firstName} {b.customer.lastName}<span className="block text-meta font-normal text-ink-2">{b.customer.email}</span></span> : '—' },
                { label: 'Location', value: b.lot.name },
                { label: 'Space', value: `${b.space.code} · ${SPACE_TYPES[b.space.spaceType].label}` },
                { label: 'When', value: interval(b.startAt, b.endAt) },
                { label: 'Duration', value: duration(b.startAt, b.endAt) },
                { label: 'Vehicle', value: <span className="font-mono">{b.vehicle.registration}</span> },
                { label: 'Created', value: dateTime(b.createdAt) },
              ]}
            />
          </section>
          <section>
            <h3 className="mb-3 text-support font-semibold text-ink">Charges</h3>
            <DescriptionList
              items={[
                { label: 'Booking total', value: money(b.totalAmount) },
                ...(Number(b.overstayAmount) ? [{ label: 'Overstay', value: money(b.overstayAmount) }] : []),
                ...(Number(b.refundAmount) ? [{ label: 'Refunded', value: `−${money(b.refundAmount)}` }] : []),
              ]}
            />
          </section>
          {b.session && (
            <section>
              <h3 className="mb-3 text-support font-semibold text-ink">Session</h3>
              <DescriptionList items={[{ label: 'Entry', value: dateTime(b.session.entryAt) }, { label: 'Exit', value: b.session.exitAt ? dateTime(b.session.exitAt) : 'On site' }]} />
            </section>
          )}
          <section>
            <h3 className="mb-3 text-support font-semibold text-ink">Payments</h3>
            {b.payments.length ? (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {b.payments.map((p) => (
                  <li key={p.reference} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-support">
                    <span className="flex items-center gap-2">{PAYMENT_KIND[p.kind]} {p.isSimulated && <SimulatedBadge />}</span>
                    <span className="flex items-center gap-2.5"><span className="tabular">{money(p.amount)}</span><PaymentStatusBadge status={p.status} /></span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-support text-ink-2">No payment attempts.</p>
            )}
          </section>
          {b.cancellationReason && <p className="text-support text-ink-2">Cancellation reason: {b.cancellationReason}</p>}
        </div>
        <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-line bg-surface p-4">
          {b.status === 'CONFIRMED' && (
            <Button asChild size="sm">
              <Link to={`/admin/tickets?ref=${b.reference}`}><Ticket /> Check in</Link>
            </Button>
          )}
          {b.status === 'CHECKED_IN' && (
            <Button asChild size="sm" variant="secondary">
              <Link to={`/admin/sessions?q=${b.reference}`}>Go to session</Link>
            </Button>
          )}
          {isAdmin && (b.status === 'CONFIRMED' || b.status === 'PENDING_PAYMENT') && (
            <Button size="sm" variant="danger-ghost" onClick={() => setCancelOpen(true)}>
              Cancel booking
            </Button>
          )}
        </div>
      </Sheet>
      <CancelBookingDialog booking={b} open={cancelOpen} onOpenChange={setCancelOpen} asAdmin />
    </>
  );
}

export default function Bookings() {
  const me = useMe();
  const isAdmin = me.data?.role === 'ADMIN';
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const status = sp.get('status') ?? '';
  const lotId = sp.get('lotId') ?? '';
  const sort = (sp.get('sort') as SortKey) ?? 'createdAt';
  const dir = (sp.get('dir') as 'asc' | 'desc') ?? 'desc';
  const page = Number(sp.get('page') ?? 1);
  const [selected, setSelected] = useState<string | null>(null);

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
    const t = setTimeout(() => q !== (sp.get('q') ?? '') && set({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const lots = useAdminQuery<{ items: AdminLot[] }>('/parking-lots', undefined, { enabled: isAdmin });
  const bookings = useAdminQuery<Paged<Booking>>('/bookings', { q: sp.get('q') || undefined, status: status || undefined, lotId: lotId || undefined, sort, dir, page, pageSize: 15 });
  const onSort = (k: SortKey) => set({ sort: k, dir: sort === k && dir === 'desc' ? 'asc' : 'desc' });
  const current = bookings.data?.items.find((b) => b.reference === selected) ?? null;

  return (
    <>
      <PageHeader title="Bookings" description="Search and manage every reservation across all locations." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_240px]">
        <SearchInput value={q} onChange={setQ} placeholder="Reference, customer, email or plate…" />
        <Select value={status || 'all'} onValueChange={(v) => set({ status: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'All statuses' }, ...Object.entries(BOOKING_STATUS).map(([value, s]) => ({ value, label: s.label }))]} aria-label="Status" />
        {isAdmin && (
          <Select value={lotId || 'all'} onValueChange={(v) => set({ lotId: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'All locations' }, ...(lots.data?.items ?? []).map((l) => ({ value: String(l.id), label: l.name }))]} aria-label="Location" />
        )}
      </div>

      <Card className="overflow-hidden">
        {bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
        ) : bookings.isPending ? (
          <TableSkeleton rows={10} cols={7} />
        ) : bookings.data.items.length === 0 ? (
          <EmptyState icon={<CalendarCheck />} title="No bookings match" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => { setQ(''); set({ q: '', status: '', lotId: '' }); }}>Clear filters</Button>} />
        ) : (
          <div className={bookings.isPlaceholderData ? 'opacity-60' : undefined}>
            <Table className="hidden lg:block">
              <THead>
                <SortableTh label="Reference" sortKey="reference" sort={sort} dir={dir} onSort={onSort} />
                <Th>Customer</Th>
                <Th>Location</Th>
                <Th>Space</Th>
                <SortableTh label="Start" sortKey="startAt" sort={sort} dir={dir} onSort={onSort} />
                <Th>End</Th>
                <SortableTh label="Amount" sortKey="totalAmount" sort={sort} dir={dir} onSort={onSort} className="text-right" />
                <Th>Status</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </THead>
              <TBody>
                {bookings.data.items.map((b) => (
                  <Tr key={b.reference} onClick={() => setSelected(b.reference)}>
                    <Td className="font-mono text-support font-medium"><span className="flex items-center gap-2">{b.reference}{b.isDemo && <DemoBadge />}</span></Td>
                    <Td>
                      <span className="block max-w-40 truncate">{b.customer?.firstName} {b.customer?.lastName}</span>
                      <span className="block max-w-40 truncate text-meta text-ink-2">{b.vehicle.registration}</span>
                    </Td>
                    <Td className="max-w-48 truncate">{b.lot.name}</Td>
                    <Td>{b.space.code}</Td>
                    <Td className="text-ink-2">{dateShort(b.startAt)}<span className="block text-meta">{time(b.startAt)}</span></Td>
                    <Td className="text-ink-2">{dateShort(b.endAt)}<span className="block text-meta">{time(b.endAt)}</span></Td>
                    <Td className="text-right tabular">{money(b.totalAmount)}</Td>
                    <Td><BookingStatusBadge status={b.status} /></Td>
                    <Td><Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setSelected(b.reference); }}>Details</Button></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line lg:hidden">
              {bookings.data.items.map((b) => (
                <ListRow key={b.reference} onClick={() => setSelected(b.reference)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-mono text-support font-medium text-ink">{b.reference}{b.isDemo && <DemoBadge />}</p>
                      <p className="mt-0.5 truncate text-sm text-ink">{b.customer?.firstName} {b.customer?.lastName} · {b.lot.name}</p>
                      <p className="mt-0.5 text-meta text-ink-2">{dateShort(b.startAt)} {time(b.startAt)} – {time(b.endAt)} · {b.space.code}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <BookingStatusBadge status={b.status} />
                      <span className="text-support tabular">{money(b.totalAmount)}</span>
                    </div>
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={bookings.data.meta} onPage={(p) => set({ page: String(p) })} />
          </div>
        )}
      </Card>
      <BookingSheet booking={current} open={!!current} onOpenChange={(o) => !o && setSelected(null)} isAdmin={isAdmin} />
    </>
  );
}
