import { toast } from 'sonner';
import { Bike, Car, EllipsisVertical, Pencil, Plus, Star, Trash2, Truck, Zap } from 'lucide-react';
import type { Vehicle } from '@/api/types';
import { useDeleteVehicle, useSaveVehicle, useVehicles } from '@/api/queries';
import { errorMessage } from '@/lib/api';
import { vehicleLabel } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Card, PageHeader } from '@/components/ui/layout';
import { ConfirmDialog, Dialog, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, useDialogState } from '@/components/ui/overlay';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { VehicleForm } from '@/components/parking/vehicle-form';

const ICON = { CAR: <Car />, EV: <Zap />, MOTORCYCLE: <Bike />, VAN: <Truck /> };

export default function Vehicles() {
  const vehicles = useVehicles();
  const form = useDialogState<Vehicle | null>();
  const remove = useDialogState<Vehicle>();
  const del = useDeleteVehicle();
  const save = useSaveVehicle();

  const makeDefault = (v: Vehicle) =>
    save.mutate(
      { id: v.id, registration: v.registration, vehicleType: v.vehicleType, make: v.make, model: v.model, color: v.color, isDefault: true },
      { onSuccess: () => toast.success(`${v.registration} is now your default vehicle.`), onError: (e) => toast.error(errorMessage(e)) },
    );

  return (
    <>
      <PageHeader
        title="Vehicles"
        description="Save the vehicles you park so checkout takes seconds."
        actions={
          <Button onClick={() => form.show(null)}>
            <Plus /> Add vehicle
          </Button>
        }
      />

      {vehicles.isError ? (
        <Card>
          <ErrorState error={vehicles.error} onRetry={() => vehicles.refetch()} />
        </Card>
      ) : vehicles.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 2 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : vehicles.data.length === 0 ? (
        <Card>
          <EmptyState scene="bay" icon={<Car />} title="Garage is empty" description="Add your car, EV, van or motorcycle and it stars in your bookings and passes. Each registration can belong to one account." action={<Button onClick={() => form.show(null)}><Plus /> Add vehicle</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {vehicles.data.map((v) => (
            <Card key={v.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-subtle text-ink-2 [&_svg]:size-5">{ICON[v.vehicleType]}</span>
                <Menu>
                  <MenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${v.registration}`}>
                      <EllipsisVertical />
                    </Button>
                  </MenuTrigger>
                  <MenuContent>
                    <MenuItem icon={<Pencil />} onSelect={() => form.show(v)}>Edit details</MenuItem>
                    {!v.isDefault && <MenuItem icon={<Star />} onSelect={() => makeDefault(v)}>Make default</MenuItem>}
                    <MenuSeparator />
                    <MenuItem icon={<Trash2 />} tone="danger" onSelect={() => remove.show(v)}>Remove</MenuItem>
                  </MenuContent>
                </Menu>
              </div>
              <p className="mt-4 flex items-center gap-2 font-mono text-card font-semibold text-ink">
                {v.registration}
                {v.isDefault && <span className="rounded bg-brand-subtle px-1.5 py-0.5 font-sans text-[11px] font-medium text-brand-hover">Default</span>}
              </p>
              <p className="mt-1 text-sm text-ink-2">
                {v.make} {v.model} · {v.color}
              </p>
              <p className="mt-3 text-meta text-ink-3">{vehicleLabel(v.vehicleType)}</p>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={form.open} onOpenChange={form.setOpen} title={form.item ? `Edit ${form.item.registration}` : 'Add a vehicle'} size="lg">
        <VehicleForm
          key={form.item?.id ?? 'new'}
          vehicle={form.item}
          onCancel={() => form.setOpen(false)}
          onSaved={(v) => {
            toast.success(form.item ? 'Vehicle updated.' : `${v.registration} added.`);
            form.setOpen(false);
          }}
        />
      </Dialog>

      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.setOpen}
        title={`Remove ${remove.item?.registration ?? 'vehicle'}?`}
        description="Vehicles with past bookings are archived so your history stays intact. Vehicles with upcoming bookings can’t be removed."
        confirmLabel="Remove vehicle"
        cancelLabel="Cancel"
        loading={del.isPending}
        onConfirm={() =>
          remove.item &&
          del.mutate(remove.item.id, {
            onSuccess: () => {
              toast.success('Vehicle removed.');
              remove.setOpen(false);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </>
  );
}
