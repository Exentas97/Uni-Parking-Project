import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Pencil, Plus } from 'lucide-react';
import { useAdminMutation, useAdminQuery, type AdminZone } from '@/api/admin';
import { ApiError, api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/layout';
import { Dialog } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { Card } from '@/components/ui/layout';
import { levelLabel, ZONE_ICON } from '@/pages/public/Book';

const KINDS = [
  { value: 'GENERAL', label: 'General' },
  { value: 'EXPRESS', label: 'Express (short stay)' },
  { value: 'EV', label: 'EV charging' },
  { value: 'MOTORCYCLE', label: 'Motorcycles' },
  { value: 'LARGE', label: 'Large vehicles' },
  { value: 'ROOFTOP', label: 'Rooftop' },
];

function ZoneDialog({ zone, open, onOpenChange }: { zone: AdminZone | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [form, setForm] = useState(() => ({
    code: zone?.code ?? '',
    name: zone?.name ?? '',
    level: String(zone?.level ?? 0),
    kind: zone?.kind ?? 'GENERAL',
    description: zone?.description ?? '',
    sortOrder: String(zone?.sortOrder ?? 0),
    status: zone?.status ?? 'OPEN',
  }));
  const save = useAdminMutation(() => {
    const body = { name: form.name, level: Number(form.level), kind: form.kind, description: form.description || null, sortOrder: Number(form.sortOrder), status: form.status };
    return zone ? api.patch(`/admin/zones/${zone.id}`, body) : api.post('/admin/zones', { ...body, code: form.code });
  });
  const err = save.error instanceof ApiError ? save.error : null;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={zone ? `Edit ${zone.name}` : 'New zone'}
      description={zone ? 'Closing a zone stops new bookings in it. Zones with upcoming bookings can’t be closed.' : 'Add spaces to the zone afterwards.'}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="brand" loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => { toast.success('Zone saved.'); onOpenChange(false); } })}>Save zone</Button>
        </>
      }
    >
      <div className="space-y-5">
        <FormError>{err && !Object.keys(err.fields).length ? err.message : null}</FormError>
        <div className="grid gap-5 sm:grid-cols-[110px_1fr]">
          <Field label="Code" error={err?.fields.code} hint={zone ? 'Fixed' : 'e.g. C'}>
            <Input value={form.code} disabled={!!zone} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} maxLength={8} />
          </Field>
          <Field label="Name" error={err?.fields.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Level 3" />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Level" error={err?.fields.level} hint="0 = ground"><Input type="number" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} /></Field>
          <Field label="Display order"><Input type="number" min={0} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></Field>
          <Field label="Status"><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as 'OPEN' | 'CLOSED' })} options={[{ value: 'OPEN', label: 'Open' }, { value: 'CLOSED', label: 'Closed' }]} /></Field>
        </div>
        <Field label="Kind"><Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as AdminZone['kind'] })} options={KINDS} /></Field>
        <Field label="Description" optional><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={255} /></Field>
      </div>
    </Dialog>
  );
}

export default function Zones() {
  const zones = useAdminQuery<{ lotId: number; items: AdminZone[] }>('/zones');
  const [edit, setEdit] = useState<{ open: boolean; zone: AdminZone | null; key: number }>({ open: false, zone: null, key: 0 });
  const show = (zone: AdminZone | null) => setEdit((e) => ({ open: true, zone, key: e.key + 1 }));

  return (
    <>
      <PageHeader title="Zones" description="Levels and areas inside the facility. Spaces belong to exactly one zone." actions={<Button onClick={() => show(null)}><Plus /> New zone</Button>} />
      <Card className="overflow-hidden">
        {zones.isError ? (
          <ErrorState error={zones.error} onRetry={() => zones.refetch()} />
        ) : zones.isPending ? (
          <TableSkeleton rows={7} />
        ) : zones.data.items.length === 0 ? (
          <EmptyState title="No zones yet" action={<Button onClick={() => show(null)}><Plus /> New zone</Button>} />
        ) : (
          <Table>
            <THead>
              <Th>Zone</Th>
              <Th>Level</Th>
              <Th className="text-right">Active</Th>
              <Th className="text-right">Out of service</Th>
              <Th className="text-right">Upcoming bookings</Th>
              <Th>Status</Th>
              <Th><span className="sr-only">Actions</span></Th>
            </THead>
            <TBody>
              {zones.data.items.map((z) => (
                <Tr key={z.id}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-full bg-subtle text-ink [&_svg]:size-4">{ZONE_ICON[z.kind]}</span>
                      <span>
                        <span className="block font-medium">{z.name}</span>
                        <span className="block text-meta text-ink-2">Code {z.code}</span>
                      </span>
                    </span>
                  </Td>
                  <Td className="text-ink-2">{levelLabel(z.level)}</Td>
                  <Td className="text-right tabular">{z.spaces.ACTIVE ?? 0}</Td>
                  <Td className="text-right tabular">{z.spaces.OUT_OF_SERVICE ?? 0}</Td>
                  <Td className="text-right tabular">{z.upcomingBookings}</Td>
                  <Td><Badge tone={z.status === 'OPEN' ? 'success' : 'neutral'} dot>{z.status === 'OPEN' ? 'Open' : 'Closed'}</Badge></Td>
                  <Td className="text-right">
                    <span className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="sm"><Link to={`/admin/spaces?zone=${z.code}`}>Spaces</Link></Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${z.name}`} onClick={() => show(z)}><Pencil /></Button>
                    </span>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      {edit.open && <ZoneDialog key={edit.key} zone={edit.zone} open={edit.open} onOpenChange={(o) => setEdit((e) => ({ ...e, open: o }))} />}
    </>
  );
}
