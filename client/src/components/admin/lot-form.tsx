import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAdminMutation, useAdminQuery, type AdminLot } from '@/api/admin';
import type { Facility } from '@/api/types';
import { ApiError, api, errorMessage } from '@/lib/api';
import { PARKING_TYPES } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/controls';
import { Field, FormError } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM.');
const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter a name.').max(120),
    address: z.string().trim().min(4, 'Enter the address.').max(255),
    area: z.string().trim().min(2, 'Enter the area.').max(80),
    description: z.string().trim().min(10, 'Add a description of at least 10 characters.').max(2000),
    parkingType: z.enum(['SURFACE', 'MULTI_STOREY', 'UNDERGROUND', 'COVERED']),
    is24Hours: z.boolean(),
    opensAt: z.string(),
    closesAt: z.string(),
    maxStayHours: z.coerce.number<string | number>().int('Whole hours only.').min(1, 'At least 1 hour.').max(720, 'At most 720 hours.'),
    heightLimitCm: z.string().regex(/^\d*$/, 'Centimetres, digits only.'),
    rules: z.string().max(2000),
    imageUrl: z.union([z.literal(''), z.url('Enter a valid URL.').startsWith('https://', 'Use an https:// URL.')]),
    status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
    facilities: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (v.is24Hours) return;
    if (!time.safeParse(v.opensAt).success) ctx.addIssue({ code: 'custom', path: ['opensAt'], message: 'Set an opening time.' });
    if (!time.safeParse(v.closesAt).success) ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Set a closing time.' });
    else if (v.opensAt >= v.closesAt) ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Closing must be after opening.' });
  });
type Values = z.input<typeof schema>;

const toValues = (l?: AdminLot | null): Values => ({
  name: l?.name ?? '',
  address: l?.address ?? '',
  area: l?.area ?? '',
  description: l?.description ?? '',
  parkingType: l?.parkingType ?? 'MULTI_STOREY',
  is24Hours: l?.is24Hours ?? true,
  opensAt: l?.opensAt ?? '07:00',
  closesAt: l?.closesAt ?? '22:00',
  maxStayHours: l?.maxStayHours ?? 24,
  heightLimitCm: l?.heightLimitCm ? String(l.heightLimitCm) : '',
  rules: l?.rules ?? '',
  imageUrl: l?.imageUrl ?? '',
  status: l?.status ?? 'ACTIVE',
  facilities: l?.facilities.map((f) => f.code) ?? [],
});

export function LotForm({ lot, onSaved, onCancel }: { lot?: AdminLot | null; onSaved: (lot: AdminLot) => void; onCancel: () => void }) {
  const facilities = useAdminQuery<{ items: (Facility & { id: number })[] }>('/facilities');
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(lot) });
  const save = useAdminMutation((v: Values) => {
    const body = {
      ...v,
      maxStayHours: Number(v.maxStayHours),
      heightLimitCm: v.heightLimitCm ? Number(v.heightLimitCm) : null,
      opensAt: v.is24Hours ? null : v.opensAt,
      closesAt: v.is24Hours ? null : v.closesAt,
      imageUrl: v.imageUrl || null,
      rules: v.rules || null,
    };
    return (lot ? api.patch<{ lot: AdminLot }>(`/admin/parking-lots/${lot.id}`, body) : api.post<{ lot: AdminLot }>('/admin/parking-lots', body)).then((r) => r.lot);
  });
  useEffect(() => {
    if (save.error instanceof ApiError) for (const [k, m] of Object.entries(save.error.fields)) form.setError(k as keyof Values, { message: m });
  }, [save.error, form]);

  const e = form.formState.errors;
  const is24 = form.watch('is24Hours');

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onSaved }))} className="space-y-6">
      <FormError>{save.isError && !(save.error instanceof ApiError && Object.keys(save.error.fields).length) ? errorMessage(save.error) : null}</FormError>
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-support font-semibold text-ink">Location</legend>
        <Field label="Name" error={e.name?.message} className="sm:col-span-2">
          <Input {...form.register('name')} />
        </Field>
        <Field label="Street address" error={e.address?.message} className="sm:col-span-2">
          <Input {...form.register('address')} />
        </Field>
        <Field label="Area" error={e.area?.message} hint="Used for search, e.g. Gulshan">
          <Input {...form.register('area')} />
        </Field>
        <Controller control={form.control} name="parkingType" render={({ field }) => (
          <Field label="Parking type">
            <Select value={field.value} onValueChange={field.onChange} options={Object.entries(PARKING_TYPES).map(([value, label]) => ({ value, label }))} />
          </Field>
        )} />
        <Field label="Description" error={e.description?.message} className="sm:col-span-2">
          <Textarea {...form.register('description')} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
        <legend className="sr-only">Operations</legend>
        <p className="text-support font-semibold text-ink sm:col-span-2">Operations</p>
        <div className="sm:col-span-2">
          <Controller control={form.control} name="is24Hours" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} label="Open 24 hours" />} />
        </div>
        {!is24 && (
          <>
            <Field label="Opens at" error={e.opensAt?.message}>
              <Input type="time" {...form.register('opensAt')} />
            </Field>
            <Field label="Closes at" error={e.closesAt?.message}>
              <Input type="time" {...form.register('closesAt')} />
            </Field>
          </>
        )}
        <Field label="Maximum stay (hours)" error={e.maxStayHours?.message}>
          <Input type="number" min={1} max={720} {...form.register('maxStayHours')} />
        </Field>
        <Field label="Height limit (cm)" optional error={e.heightLimitCm?.message}>
          <Input inputMode="numeric" {...form.register('heightLimitCm')} />
        </Field>
        <Controller control={form.control} name="status" render={({ field }) => (
          <Field label="Status" hint={field.value === 'INACTIVE' ? 'Hidden from search; existing bookings stay valid.' : field.value === 'ARCHIVED' ? 'Only possible once no bookings are upcoming. History is kept.' : 'Visible and bookable.'}>
            <Select value={field.value} onValueChange={field.onChange} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive (no new bookings)' }, { value: 'ARCHIVED', label: 'Archived' }]} />
          </Field>
        )} />
        <Field label="Image URL" optional error={e.imageUrl?.message} hint="Leave blank to use the generated illustration.">
          <Input type="url" placeholder="https://…" {...form.register('imageUrl')} />
        </Field>
        <Field label="Parking rules" optional hint="One rule per line." className="sm:col-span-2">
          <Textarea {...form.register('rules')} />
        </Field>
      </fieldset>

      <fieldset className="border-t border-line pt-6">
        <legend className="sr-only">Facilities</legend>
        <p className="mb-3 text-support font-semibold text-ink">Facilities</p>
        <Controller control={form.control} name="facilities" render={({ field }) => (
          <div className="grid gap-x-6 sm:grid-cols-2">
            {(facilities.data?.items ?? []).map((f) => (
              <Checkbox key={f.code} checked={field.value.includes(f.code)} onCheckedChange={(on) => field.onChange(on ? [...field.value, f.code] : field.value.filter((c) => c !== f.code))} label={f.name} />
            ))}
          </div>
        )} />
      </fieldset>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={save.isPending}>{lot ? 'Save changes' : 'Create parking lot'}</Button>
      </div>
    </form>
  );
}
