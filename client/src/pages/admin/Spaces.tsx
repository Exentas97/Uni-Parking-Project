import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Ban, CalendarCheck, CircleCheck, EllipsisVertical, Layers, Pencil, Plus, SquareParking } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAdminMutation, useAdminQuery, type AdminLot, type AdminSpace, type Paged } from '@/api/admin';
import type { Booking, SpaceType } from '@/api/types';
import { ApiError, api, errorMessage } from '@/lib/api';
import { SPACE_TYPES } from '@/lib/constants';
import { interval, rate } from '@/lib/format';
import { Badge, BookingStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Card, PageHeader } from '@/components/ui/layout';
import { Dialog, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Sheet } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Notice, Skeleton } from '@/components/ui/states';
import { Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

const STATUS = {
  ACTIVE: { label: 'Active', tone: 'success' as const },
  OUT_OF_SERVICE: { label: 'Out of service', tone: 'warning' as const },
  ARCHIVED: { label: 'Archived', tone: 'neutral' as const },
};
const typeOptions = Object.entries(SPACE_TYPES).map(([value, t]) => ({ value, label: t.label }));

const spaceSchema = z.object({
  code: z.string().trim().min(1, 'Required.').max(12).regex(/^[A-Za-z0-9-]+$/, 'Letters, numbers, hyphens.'),
  zone: z.string().trim().min(1, 'Required.').max(8).regex(/^[A-Za-z0-9]+$/, 'Letters and numbers.'),
  position: z.coerce.number<string | number>().int().min(1, 'At least 1.').max(999),
  spaceType: z.enum(['STANDARD', 'COMPACT', 'ACCESSIBLE', 'EV_CHARGING', 'LARGE', 'MOTORCYCLE']),
  hourlyRate: z.coerce.number<string | number>().positive('Must be above 0.').max(999),
  notes: z.string().max(255),
});
type SpaceValues = z.input<typeof spaceSchema>;

function SpaceDialog({ lotId, space, open, onOpenChange }: { lotId: number; space: AdminSpace | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const form = useForm<SpaceValues>({
    resolver: zodResolver(spaceSchema),
    values: space
      ? { code: space.code, zone: space.zone, position: space.position, spaceType: space.spaceType, hourlyRate: space.hourlyRate, notes: space.notes ?? '' }
      : { code: '', zone: 'A', position: 1, spaceType: 'STANDARD', hourlyRate: 50, notes: '' },
  });
  const save = useAdminMutation((v: SpaceValues) => {
    const body = { ...v, position: Number(v.position), hourlyRate: Number(v.hourlyRate), notes: v.notes || null };
    return space ? api.patch(`/admin/parking-spaces/${space.id}`, body) : api.post('/admin/parking-spaces', { ...body, lotId });
  });
  const e = form.formState.errors;
  const apiErr = save.error instanceof ApiError ? save.error : null;
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) save.reset(); }} title={space ? `Edit space ${space.code}` : 'Add a space'}>
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: () => { toast.success(space ? 'Space updated.' : 'Space added.'); onOpenChange(false); } }))}
        className="space-y-5"
      >
        <FormError>{apiErr && !Object.keys(apiErr.fields).length ? apiErr.message : null}</FormError>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Code" error={e.code?.message ?? apiErr?.fields.code}><Input className="uppercase" {...form.register('code')} /></Field>
          <Field label="Zone" error={e.zone?.message}><Input className="uppercase" {...form.register('zone')} /></Field>
          <Field label="Position" error={e.position?.message}><Input type="number" min={1} {...form.register('position')} /></Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller control={form.control} name="spaceType" render={({ field }) => (
            <Field label="Space type"><Select value={field.value} onValueChange={field.onChange} options={typeOptions} /></Field>
          )} />
          <Field label="Hourly rate (৳)" error={e.hourlyRate?.message} hint={space ? 'Applies to new bookings only.' : undefined}>
            <Input type="number" step="0.01" min={0} {...form.register('hourlyRate')} />
          </Field>
        </div>
        <Field label="Notes" optional><Input {...form.register('notes')} /></Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{space ? 'Save changes' : 'Add space'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function BulkDialog({ lotId, open, onOpenChange }: { lotId: number; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [zone, setZone] = useState('D');
  const [count, setCount] = useState('6');
  const [spaceType, setSpaceType] = useState<SpaceType>('STANDARD');
  const [hourlyRate, setRate] = useState('50');
  const bulk = useAdminMutation((b: object) => api.post<{ created: number; codes: string[] }>('/admin/parking-spaces/bulk', b));
  const err = bulk.error instanceof ApiError ? bulk.error : null;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { onOpenChange(o); if (!o) bulk.reset(); }}
      title="Add several spaces"
      description="Spaces are numbered after the last existing space in the zone."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            loading={bulk.isPending}
            onClick={() => bulk.mutate({ lotId, zone, count: Number(count), spaceType, hourlyRate: Number(hourlyRate) }, { onSuccess: (r) => { toast.success(`Added ${r.created} spaces (${r.codes[0]} – ${r.codes.at(-1)}).`); onOpenChange(false); } })}
          >
            Add spaces
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Zone" error={err?.fields.zone}><Input value={zone} onChange={(e) => setZone(e.target.value.toUpperCase())} maxLength={4} /></Field>
        <Field label="Number of spaces" error={err?.fields.count} hint="Up to 60 at a time."><Input type="number" min={1} max={60} value={count} onChange={(e) => setCount(e.target.value)} /></Field>
        <Field label="Space type"><Select value={spaceType} onValueChange={(v) => setSpaceType(v as SpaceType)} options={typeOptions} /></Field>
        <Field label="Hourly rate (৳)" error={err?.fields.hourlyRate}><Input type="number" step="0.01" value={hourlyRate} onChange={(e) => setRate(e.target.value)} /></Field>
      </div>
      {err && !Object.keys(err.fields).length && <div className="mt-4"><FormError>{err.message}</FormError></div>}
    </Dialog>
  );
}

function SpaceBookings({ space, onClose }: { space: AdminSpace | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['admin', 'space-bookings', space?.id],
    queryFn: () => api.get<{ items: Booking[] }>(`/admin/parking-spaces/${space!.id}/bookings`),
    enabled: !!space,
  });
  return (
    <Sheet open={!!space} onOpenChange={(o) => !o && onClose()} title={space ? `Bookings for ${space.code}` : ''}>
      <div className="p-5">
        {q.isPending ? (
          <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : q.isError ? (
          <ErrorState compact error={q.error} />
        ) : q.data.items.length === 0 ? (
          <EmptyState compact icon={<CalendarCheck />} title="No bookings for this space" />
        ) : (
          <ul className="divide-y divide-line">
            {q.data.items.map((b) => (
              <li key={b.reference} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-support font-medium">{b.reference}</p>
                  <p className="text-meta text-ink-2">{interval(b.startAt, b.endAt)}</p>
                  <p className="truncate text-meta text-ink-3">{b.customer?.firstName} {b.customer?.lastName} · {b.vehicle.registration}</p>
                </div>
                <BookingStatusBadge status={b.status} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-meta text-ink-3">Showing the 50 most recent bookings.</p>
      </div>
    </Sheet>
  );
}

export default function Spaces() {
  const [sp, setSp] = useSearchParams();
  const lots = useAdminQuery<{ items: AdminLot[] }>('/parking-lots');
  const lotId = Number(sp.get('lotId') ?? lots.data?.items[0]?.id ?? 0) || undefined;
  const status = sp.get('status') ?? '';
  const spaceType = sp.get('spaceType') ?? '';
  const zoneFilter = sp.get('zone') ?? '';
  const zonesQ = useAdminQuery<{ items: { code: string; name: string }[] }>('/zones');
  const page = Number(sp.get('page') ?? 1);
  const spaces = useAdminQuery<Paged<AdminSpace>>('/parking-spaces', { lotId, status: status || undefined, spaceType: spaceType || undefined, zone: zoneFilter || undefined, page, pageSize: 50 }, { enabled: !!lotId });
  const [editing, setEditing] = useState<{ open: boolean; space: AdminSpace | null }>({ open: false, space: null });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [viewing, setViewing] = useState<AdminSpace | null>(null);
  const toggle = useAdminMutation((s: AdminSpace) => api.patch(`/admin/parking-spaces/${s.id}`, { status: s.status === 'ACTIVE' ? 'OUT_OF_SERVICE' : 'ACTIVE' }));

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Parking spaces"
        description="Bays, types and hourly rates in every zone."
        actions={
          lotId && (
            <>
              <Button variant="secondary" onClick={() => setBulkOpen(true)}><Layers /> Add several</Button>
              <Button onClick={() => setEditing({ open: true, space: null })}><Plus /> Add space</Button>
            </>
          )
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
        <Select value={zoneFilter || 'all'} onValueChange={(v) => set({ zone: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'All zones' }, ...(zonesQ.data?.items ?? []).map((z) => ({ value: z.code, label: `${z.name} (${z.code})` }))]} aria-label="Zone" />
        <Select value={status || 'all'} onValueChange={(v) => set({ status: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'Active & out of service' }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]} aria-label="Status" />
        <Select value={spaceType || 'all'} onValueChange={(v) => set({ spaceType: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'All types' }, ...typeOptions]} aria-label="Space type" />
      </div>
      <Notice tone="info" className="mb-4">Spaces with upcoming bookings can’t be taken out of service or changed to a type their booked vehicles don’t fit. Rate changes apply to new bookings only.</Notice>

      <Card className="overflow-hidden">
        {!lotId ? (
          lots.isPending ? <TableSkeleton /> : <EmptyState icon={<SquareParking />} title="Create a parking lot first" />
        ) : spaces.isError ? (
          <ErrorState error={spaces.error} onRetry={() => spaces.refetch()} />
        ) : spaces.isPending ? (
          <TableSkeleton rows={10} />
        ) : spaces.data.items.length === 0 ? (
          <EmptyState icon={<SquareParking />} title="No spaces match" action={<Button onClick={() => setEditing({ open: true, space: null })}><Plus /> Add space</Button>} />
        ) : (
          <>
            <Table>
              <THead>
                <Th>Space</Th>
                <Th>Zone</Th>
                <Th>Type</Th>
                <Th className="text-right">Rate / hr</Th>
                <Th className="text-right">Upcoming</Th>
                <Th>Status</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </THead>
              <TBody>
                {spaces.data.items.map((s) => (
                  <Tr key={s.id}>
                    <Td className="font-mono font-medium">{s.code}{s.notes && <span className="block max-w-48 truncate font-sans text-meta font-normal text-ink-2">{s.notes}</span>}</Td>
                    <Td className="text-ink-2">{s.zone}</Td>
                    <Td>{SPACE_TYPES[s.spaceType].label}</Td>
                    <Td className="text-right tabular">{rate(s.hourlyRate)}</Td>
                    <Td className="text-right tabular">{s.upcomingBookings}</Td>
                    <Td><Badge tone={STATUS[s.status].tone} dot>{STATUS[s.status].label}</Badge></Td>
                    <Td className="text-right">
                      <Menu>
                        <MenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.code}`}><EllipsisVertical /></Button></MenuTrigger>
                        <MenuContent>
                          <MenuItem icon={<Pencil />} onSelect={() => setEditing({ open: true, space: s })}>Edit</MenuItem>
                          <MenuItem icon={<CalendarCheck />} onSelect={() => setViewing(s)}>View bookings</MenuItem>
                          <MenuSeparator />
                          {s.status !== 'ARCHIVED' && (
                            <MenuItem
                              icon={s.status === 'ACTIVE' ? <Ban /> : <CircleCheck />}
                              onSelect={() => toggle.mutate(s, { onSuccess: () => toast.success(s.status === 'ACTIVE' ? `${s.code} marked out of service.` : `${s.code} is back in service.`), onError: (e) => toast.error(errorMessage(e)) })}
                            >
                              {s.status === 'ACTIVE' ? 'Mark out of service' : 'Return to service'}
                            </MenuItem>
                          )}
                        </MenuContent>
                      </Menu>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Pagination meta={spaces.data.meta} onPage={(p) => set({ page: String(p) })} />
          </>
        )}
      </Card>

      {lotId && <SpaceDialog lotId={lotId} space={editing.space} open={editing.open} onOpenChange={(o) => setEditing((e) => ({ ...e, open: o }))} />}
      {lotId && <BulkDialog lotId={lotId} open={bulkOpen} onOpenChange={setBulkOpen} />}
      <SpaceBookings space={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
