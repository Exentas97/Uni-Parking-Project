import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Timer } from 'lucide-react';
import { useAdminMutation, type Paged, type ParkingSessionRow } from '@/api/admin';
import { api, errorMessage } from '@/lib/api';
import { PAYMENT_METHOD } from '@/lib/constants';
import { dateShort, dateTime, duration, money, time } from '@/lib/format';
import { Badge, DemoBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented, Tabs, TabsList } from '@/components/ui/controls';
import { FormError } from '@/components/ui/field';
import { SearchInput } from '@/components/ui/input';
import { Card, DescriptionList, PageHeader } from '@/components/ui/layout';
import { Dialog } from '@/components/ui/overlay';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

function CheckoutDialog({ session, onClose }: { session: ParkingSessionRow | null; onClose: () => void }) {
  const [method, setMethod] = useState<'CARD' | 'CASH' | 'WALLET'>('CARD');
  const preview = useQuery({
    queryKey: ['admin', 'checkout-preview', session?.id],
    queryFn: () => api.get<{ overstayMinutes: number; charge: string; multiplier: number; graceMinutes: number }>(`/parking-sessions/${session!.id}/checkout-preview`),
    enabled: !!session,
    staleTime: 0,
  });
  const checkout = useAdminMutation((body: { sessionId: number; method: string }) => api.post<{ session: ParkingSessionRow }>('/parking-sessions/check-out', body));
  const charge = Number(preview.data?.charge ?? 0);

  return (
    <Dialog
      open={!!session}
      onOpenChange={(o) => !o && onClose()}
      title="Record check-out"
      description={session ? `${session.booking.vehicle.registration} · ${session.booking.lot.name}, space ${session.booking.space.code}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            loading={checkout.isPending}
            disabled={preview.isPending}
            onClick={() =>
              session &&
              checkout.mutate(
                { sessionId: session.id, method },
                {
                  onSuccess: (r) => {
                    toast.success(Number(r.session.extraCharge) > 0 ? `Checked out. Overstay of ${money(r.session.extraCharge)} recorded.` : 'Checked out. No extra charge.');
                    onClose();
                  },
                },
              )
            }
          >
            Confirm check-out
          </Button>
        </>
      }
    >
      {session && (
        <div className="space-y-5">
          <DescriptionList
            items={[
              { label: 'Booked until', value: dateTime(session.booking.endAt) },
              { label: 'Entered', value: dateTime(session.entryAt) },
              { label: 'Time on site', value: duration(session.entryAt, new Date()) },
            ]}
          />
          {preview.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : preview.data ? (
            <div className="rounded-lg border border-line bg-canvas p-4">
              {charge > 0 ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-ink">Overstay charge</span>
                    <span className="text-heading font-semibold tabular">{money(preview.data.charge)}</span>
                  </div>
                  <p className="mt-1 text-support text-ink-2">
                    {preview.data.overstayMinutes} minutes past the booked end (after a {preview.data.graceMinutes}-minute grace period), charged per started hour at {preview.data.multiplier}× the hourly rate.
                  </p>
                </>
              ) : (
                <p className="text-sm text-ink-2">Leaving on time — no additional charge.</p>
              )}
            </div>
          ) : (
            <FormError>{errorMessage(preview.error)}</FormError>
          )}
          {charge > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-support font-medium text-ink">Collected by (simulated)</span>
              <Segmented aria-label="Payment method" value={method} onValueChange={setMethod} options={(['CARD', 'CASH', 'WALLET'] as const).map((m) => ({ value: m, label: PAYMENT_METHOD[m] }))} />
            </div>
          )}
          <FormError>{checkout.isError ? errorMessage(checkout.error) : null}</FormError>
        </div>
      )}
    </Dialog>
  );
}

export default function Sessions() {
  const [sp, setSp] = useSearchParams();
  const status = (sp.get('status') as 'ACTIVE' | 'COMPLETED') ?? 'ACTIVE';
  const page = Number(sp.get('page') ?? 1);
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [debounced, setDebounced] = useState(q);
  const [checkingOut, setCheckingOut] = useState<ParkingSessionRow | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const sessions = useQuery({
    queryKey: ['admin', 'sessions', status, debounced, page],
    queryFn: () => api.get<Paged<ParkingSessionRow>>('/parking-sessions', { status, q: debounced || undefined, page, pageSize: 15 }),
    refetchInterval: 30_000,
  });
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };
  const now = Date.now();

  return (
    <>
      <PageHeader title="Parking sessions" description="Vehicles currently on site and completed stays. Check-in happens through ticket verification." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Tabs value={status} onValueChange={(v) => set({ status: v })}>
          <TabsList tabs={[{ value: 'ACTIVE', label: 'On site' }, { value: 'COMPLETED', label: 'Completed' }]} className="border-0" />
        </Tabs>
        <SearchInput value={q} onChange={setQ} placeholder="Reference, plate or space…" className="sm:w-72" />
      </div>
      <Card className="overflow-hidden">
        {sessions.isError ? (
          <ErrorState error={sessions.error} onRetry={() => sessions.refetch()} />
        ) : sessions.isPending ? (
          <TableSkeleton />
        ) : sessions.data.items.length === 0 ? (
          <EmptyState icon={<Timer />} title={status === 'ACTIVE' ? 'No vehicles on site' : 'No completed sessions'} description={debounced ? 'Nothing matches that search.' : status === 'ACTIVE' ? 'Admit a ticket to start a session.' : undefined} />
        ) : (
          <>
            <Table className="hidden md:block">
              <THead>
                <Th>Vehicle</Th>
                <Th>Location</Th>
                <Th>Booking</Th>
                <Th>Entered</Th>
                <Th>{status === 'ACTIVE' ? 'Booked until' : 'Exited'}</Th>
                {status === 'COMPLETED' && <Th className="text-right">Extra charge</Th>}
                <Th><span className="sr-only">Actions</span></Th>
              </THead>
              <TBody>
                {sessions.data.items.map((s) => {
                  const overdue = s.status === 'ACTIVE' && new Date(s.booking.endAt).getTime() < now;
                  return (
                    <Tr key={s.id}>
                      <Td>
                        <span className="block font-mono text-support font-medium">{s.booking.vehicle.registration}</span>
                        <span className="block text-meta text-ink-2">{s.booking.user.firstName} {s.booking.user.lastName}</span>
                      </Td>
                      <Td>
                        <span className="block max-w-48 truncate">{s.booking.lot.name}</span>
                        <span className="block text-meta text-ink-2">Space {s.booking.space.code}</span>
                      </Td>
                      <Td className="font-mono text-support"><span className="flex items-center gap-2">{s.booking.reference}{s.booking.isDemo && <DemoBadge />}</span></Td>
                      <Td className="text-ink-2">{dateShort(s.entryAt)}, {time(s.entryAt)}</Td>
                      <Td>
                        {s.status === 'ACTIVE' ? (
                          <span className="flex items-center gap-2">
                            {time(s.booking.endAt)}
                            {overdue && <Badge tone="warning" dot>Overstaying</Badge>}
                          </span>
                        ) : (
                          <span className="text-ink-2">{s.exitAt && `${dateShort(s.exitAt)}, ${time(s.exitAt)}`}</span>
                        )}
                      </Td>
                      {status === 'COMPLETED' && <Td className="text-right tabular">{Number(s.extraCharge) ? money(s.extraCharge) : '—'}</Td>}
                      <Td className="text-right">{s.status === 'ACTIVE' && <Button size="sm" variant="secondary" onClick={() => setCheckingOut(s)}>Check out</Button>}</Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <div className="divide-y divide-line md:hidden">
              {sessions.data.items.map((s) => (
                <ListRow key={s.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-ink">{s.booking.vehicle.registration}</p>
                      <p className="truncate text-support text-ink-2">{s.booking.lot.name} · {s.booking.space.code}</p>
                      <p className="text-meta text-ink-3">In {time(s.entryAt)} · until {time(s.booking.endAt)}</p>
                    </div>
                    {s.status === 'ACTIVE' && <Button size="sm" variant="secondary" onClick={() => setCheckingOut(s)}>Check out</Button>}
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={sessions.data.meta} onPage={(p) => set({ page: String(p) })} />
          </>
        )}
      </Card>
      <CheckoutDialog session={checkingOut} onClose={() => setCheckingOut(null)} />
    </>
  );
}
