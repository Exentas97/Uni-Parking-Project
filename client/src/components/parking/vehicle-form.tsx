import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Vehicle, VehicleType } from '@/api/types';
import { useSaveVehicle } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { VEHICLE_TYPES } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const schema = z.object({
  registration: z
    .string()
    .trim()
    .min(2, 'Enter the registration number.')
    .max(16, 'Use at most 16 characters.')
    .regex(/^[A-Za-z0-9 -]+$/, 'Use letters, numbers, spaces and hyphens only.'),
  vehicleType: z.enum(['CAR', 'EV', 'MOTORCYCLE', 'VAN']),
  make: z.string().trim().min(1, 'Enter the make.').max(60),
  model: z.string().trim().min(1, 'Enter the model.').max(60),
  color: z.string().trim().min(1, 'Enter the color.').max(30),
  isDefault: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function VehicleForm({ vehicle, defaultType, onSaved, onCancel, submitLabel }: { vehicle?: Vehicle | null; defaultType?: VehicleType; onSaved: (v: Vehicle) => void; onCancel?: () => void; submitLabel?: string }) {
  const save = useSaveVehicle();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: vehicle
      ? { registration: vehicle.registration, vehicleType: vehicle.vehicleType, make: vehicle.make, model: vehicle.model, color: vehicle.color, isDefault: vehicle.isDefault }
      : { registration: '', vehicleType: defaultType ?? 'CAR', make: '', model: '', color: '', isDefault: false },
  });

  useEffect(() => {
    if (save.error instanceof ApiError) for (const [k, m] of Object.entries(save.error.fields)) form.setError(k as keyof Values, { message: m });
  }, [save.error, form]);

  const submit = form.handleSubmit((v) => save.mutate({ ...v, id: vehicle?.id }, { onSuccess: onSaved }));
  const e = form.formState.errors;
  const serverError = save.error instanceof ApiError && !Object.keys(save.error.fields).length ? save.error.message : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <FormError>{serverError}</FormError>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Registration number" error={e.registration?.message} hint="As shown on the number plate.">
          <Input placeholder="DM-GA 12-3456" autoCapitalize="characters" className="uppercase placeholder:normal-case" {...form.register('registration')} />
        </Field>
        <Controller
          control={form.control}
          name="vehicleType"
          render={({ field }) => (
            <Field label="Vehicle type" error={e.vehicleType?.message}>
              <Select value={field.value} onValueChange={field.onChange} options={VEHICLE_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
            </Field>
          )}
        />
        <Field label="Make" error={e.make?.message}>
          <Input placeholder="Toyota" {...form.register('make')} />
        </Field>
        <Field label="Model" error={e.model?.message}>
          <Input placeholder="Axio" {...form.register('model')} />
        </Field>
        <Field label="Color" error={e.color?.message}>
          <Input placeholder="White" {...form.register('color')} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="isDefault"
        render={({ field }) => <Checkbox checked={field.value} onCheckedChange={field.onChange} label="Use as my default vehicle" description="It will be pre-selected when you book." />}
      />
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={save.isPending}>
          {submitLabel ?? (vehicle ? 'Save changes' : 'Add vehicle')}
        </Button>
      </div>
    </form>
  );
}
