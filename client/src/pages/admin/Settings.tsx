import { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Tag } from 'lucide-react';
import { useAdminMutation, useAdminQuery, type AdminLot, type PricingRuleRow } from '@/api/admin';
import { ApiError, api, errorMessage } from '@/lib/api';
import { money } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/controls';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, DescriptionList, PageHeader } from '@/components/ui/layout';
import { Dialog } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

const RULE_TYPES = {
  SERVICE_FEE: { label: 'Booking fee', unit: 'Amount (৳)', describe: (v: string) => `${money(v)} per booking` },
  DAILY_CAP: { label: 'Daily maximum', unit: 'Amount (৳)', describe: (v: string) => `${money(v)} per 24 hours` },
  LONG_STAY_DISCOUNT: { label: 'Long-stay discount', unit: 'Percent', describe: (v: string, h?: number | null) => `${Number(v)}% off from ${h} hours` },
  OVERSTAY_MULTIPLIER: { label: 'Overstay multiplier', unit: 'Multiplier', describe: (v: string) => `${Number(v)}× hourly rate` },
} as const;
type RuleType = keyof typeof RULE_TYPES;

function RuleDialog({ rule, open, onOpenChange, lots }: { rule: PricingRuleRow | null; open: boolean; onOpenChange: (o: boolean) => void; lots: AdminLot[] }) {
  const [form, setForm] = useState(() => ({
    name: rule?.name ?? '',
    ruleType: (rule?.ruleType ?? 'SERVICE_FEE') as RuleType,
    lotId: rule?.lotId ? String(rule.lotId) : 'global',
    value: rule?.value ?? '',
    minHours: rule?.minHours ? String(rule.minHours) : '',
    isActive: rule?.isActive ?? true,
  }));
  const save = useAdminMutation(() => {
    const body = { name: form.name, ruleType: form.ruleType, lotId: form.lotId === 'global' ? null : Number(form.lotId), value: Number(form.value), minHours: form.minHours ? Number(form.minHours) : null, isActive: form.isActive };
    return rule ? api.patch(`/admin/pricing-rules/${rule.id}`, body) : api.post('/admin/pricing-rules', body);
  });
  const err = save.error instanceof ApiError ? save.error : null;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={rule ? 'Edit pricing rule' : 'New pricing rule'}
      description="Changes apply to quotes and bookings made from now on. Existing bookings keep their price."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => { toast.success('Pricing rule saved.'); onOpenChange(false); } })}>Save rule</Button>
        </>
      }
    >
      <div className="space-y-5">
        <FormError>{err && !Object.keys(err.fields).length ? err.message : save.isError && !err ? errorMessage(save.error) : null}</FormError>
        <Field label="Name" error={err?.fields.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Weekend booking fee" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Rule type"><Select value={form.ruleType} onValueChange={(v) => setForm({ ...form, ruleType: v as RuleType })} options={Object.entries(RULE_TYPES).map(([value, r]) => ({ value, label: r.label }))} /></Field>
          <Field label="Applies to" hint="Lot rules replace global rules of the same type."><Select value={form.lotId} onValueChange={(v) => setForm({ ...form, lotId: v })} options={[{ value: 'global', label: 'All lots' }, ...lots.map((l) => ({ value: String(l.id), label: l.name }))]} /></Field>
          <Field label={RULE_TYPES[form.ruleType].unit} error={err?.fields.value}><Input type="number" step="0.01" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
          {form.ruleType === 'LONG_STAY_DISCOUNT' && <Field label="Minimum hours" error={err?.fields.minHours}><Input type="number" min={1} value={form.minHours} onChange={(e) => setForm({ ...form, minHours: e.target.value })} /></Field>}
        </div>
        <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} label="Rule is active" />
      </div>
    </Dialog>
  );
}

export default function Settings() {
  const rules = useAdminQuery<{ items: PricingRuleRow[] }>('/pricing-rules');
  const lots = useAdminQuery<{ items: AdminLot[] }>('/parking-lots');
  const [editing, setEditing] = useState<{ open: boolean; rule: PricingRuleRow | null; key: number }>({ open: false, rule: null, key: 0 });
  const open = (rule: PricingRuleRow | null) => setEditing((e) => ({ open: true, rule, key: e.key + 1 }));

  return (
    <>
      <PageHeader title="Settings" description="Pricing rules and the booking policies enforced by the server." />
      <div className="space-y-6">
        <Card className="overflow-hidden">
          <CardHeader title="Pricing rules" description="Fees, caps and discounts used by the server-side price calculation." action={<Button size="sm" onClick={() => open(null)}><Plus /> New rule</Button>} className="pb-4" />
          {rules.isError ? (
            <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
          ) : rules.isPending ? (
            <TableSkeleton rows={5} />
          ) : rules.data.items.length === 0 ? (
            <EmptyState compact icon={<Tag />} title="No pricing rules" description="Bookings are charged hourly rate × hours only." />
          ) : (
            <Table className="border-t border-line">
              <THead>
                <Th>Rule</Th>
                <Th>Type</Th>
                <Th>Applies to</Th>
                <Th>Value</Th>
                <Th>Status</Th>
                <Th><span className="sr-only">Edit</span></Th>
              </THead>
              <TBody>
                {rules.data.items.map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium">{r.name}</Td>
                    <Td className="text-ink-2">{RULE_TYPES[r.ruleType].label}</Td>
                    <Td className="text-ink-2">{r.lot?.name ?? 'All lots'}</Td>
                    <Td className="tabular">{RULE_TYPES[r.ruleType].describe(r.value, r.minHours)}</Td>
                    <Td><Badge tone={r.isActive ? 'success' : 'neutral'} dot>{r.isActive ? 'Active' : 'Inactive'}</Badge></Td>
                    <Td className="text-right"><Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.name}`} onClick={() => open(r)}><Pencil /></Button></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Booking policies" description="Fixed in the booking service and applied to every request." />
          <div className="px-5 py-5 sm:px-6">
            <DescriptionList
              items={[
                { label: 'Checkout hold', value: '10 minutes per selected space' },
                { label: 'Payment window', value: '15 minutes after confirming' },
                { label: 'Minimum stay', value: '30 minutes, billed per started hour (1 hour minimum)' },
                { label: 'Advance booking', value: 'Up to 90 days ahead' },
                { label: 'Ticket validity', value: 'From 30 minutes before arrival until the booked departure, one entry' },
                { label: 'Overstay grace period', value: '15 minutes' },
                { label: 'Customer cancellation', value: 'Full refund ≥ 2 h before arrival, 50% within 2 h, not after start' },
                { label: 'Payments', value: 'Simulated — no provider connected' },
              ]}
            />
          </div>
        </Card>
      </div>
      {editing.open && <RuleDialog key={editing.key} rule={editing.rule} open={editing.open} onOpenChange={(o) => setEditing((e) => ({ ...e, open: o }))} lots={lots.data?.items ?? []} />}
    </>
  );
}
