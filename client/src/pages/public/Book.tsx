import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Accessibility, ArrowRight, Bike, Car, Clock, Info, Layers, MapPin, Navigation, RefreshCw, Sun, Truck, Zap } from 'lucide-react';
import type { SpaceAvailability, VehicleType, ZoneKind, ZoneSummary } from '@/api/types';
import { useAvailability, useCreateHold, useFacility, useMe, useQuote, useVehicles } from '@/api/queries';
import { ApiError } from '@/lib/api';
import { SPACE_COMPAT, SPACE_TYPES, VEHICLE_TYPES, vehicleLabel } from '@/lib/constants';
import { defaultInterval, fieldsFrom, toDateInput, validateIntervalFields, type IntervalFields } from '@/lib/datetime';
import { hours, interval, money, rate, time } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Notice, PageLoader, Skeleton } from '@/components/ui/states';
import { PriceBreakdown } from '@/components/parking/booking-summary';
import { isSelectable, SpaceLegend, SpaceMap } from '@/components/parking/space-map';
import { CarPicture } from '@/components/car/car-visual';
import { SHOWCASE, vehicleSpec } from '@/art/vehicle-spec';
import { useMyCar } from '@/art/my-car';
import { EASE_OUT_EXPO } from '@/motion/reveal';

export const ZONE_ICON: Record<ZoneKind, React.ReactNode> = {
  GENERAL: <Layers />,
  EXPRESS: <Clock />,
  EV: <Zap />,
  MOTORCYCLE: <Bike />,
  LARGE: <Truck />,
  ROOFTOP: <Sun />,
};

export const levelLabel = (level: number) => (level === 0 ? 'Ground' : level < 0 ? `B${-level}` : `L${level}`);

function ZoneCard({ zone, selected, onSelect, hasInterval }: { zone: ZoneSummary; selected: boolean; onSelect: () => void; hasInterval: boolean }) {
  const disabled = zone.status === 'CLOSED' || zone.suitableSpaces === 0;
  const free = zone.availableSpaces;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'group relative flex w-[228px] shrink-0 snap-start flex-col rounded-[var(--radius-2xl)] p-5 text-left transition-[background-color,box-shadow,transform] duration-[var(--dur-base)] ease-[var(--ease-out-quart)] disabled:cursor-not-allowed disabled:opacity-50',
        selected ? 'bg-ink text-white shadow-[0_18px_40px_-18px_rgb(21_23_28/0.6)]' : 'bg-white/80 text-ink ring-1 ring-white hover:-translate-y-0.5 hover:bg-white hover:shadow-card',
      )}
    >
      <span className="flex items-center justify-between">
        <span className={cn('flex size-9 items-center justify-center rounded-full [&_svg]:size-4', selected ? 'bg-white/15 text-white' : 'bg-subtle text-ink')}>{ZONE_ICON[zone.kind]}</span>
        <span className={cn('rounded-full px-2.5 py-1 text-meta font-medium', selected ? 'bg-white/10 text-white/80' : 'bg-subtle text-ink-2')}>{levelLabel(zone.level)}</span>
      </span>
      <span className="mt-4 text-[1.0625rem] font-medium tracking-[-0.02em]">{zone.name}</span>
      <span className={cn('mt-1 line-clamp-2 min-h-[2.5em] text-meta', selected ? 'text-white/65' : 'text-ink-2')}>{zone.status === 'CLOSED' ? 'Closed right now' : zone.suitableSpaces === 0 ? 'Not for this vehicle' : zone.description}</span>
      <span className="mt-4 flex items-end justify-between gap-2">
        <span>
          <span className="block text-[1.5rem] font-medium leading-none tracking-[-0.03em] tabular">{hasInterval ? (free ?? 0) : zone.suitableSpaces}</span>
          <span className={cn('text-meta', selected ? 'text-white/65' : 'text-ink-2')}>{hasInterval ? 'free for you' : 'spaces'}</span>
        </span>
        {zone.minRate && (
          <span className={cn('text-support tabular', selected ? 'text-white/80' : 'text-ink-2')}>
            from <span className={cn('font-medium', selected ? 'text-white' : 'text-ink')}>{rate(zone.minRate)}</span>/hr
          </span>
        )}
      </span>
    </button>
  );
}

export default function Book() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const myVehicles = useVehicles(!!me.data);
  const pickedCar = useMyCar();

  const fallback = useMemo(() => defaultInterval(), []);
  const startAt = sp.get('startAt') ?? fallback.start.toISOString();
  const endAt = sp.get('endAt') ?? fallback.end.toISOString();
  const vehicleType = (sp.get('vehicleType') as VehicleType | null) ?? 'CAR';
  const selectedId = sp.get('space') ? Number(sp.get('space')) : undefined;

  const facility = useFacility({ startAt, endAt, vehicleType });
  // Without times (or with invalid ones) the facility and zone totals still render.
  const base = useFacility({ vehicleType });
  const info = facility.data ?? base.data;
  const slug = info?.facility.slug;
  const zones = info?.zones ?? [];
  const firstUsable = zones.find((z) => z.status === 'OPEN' && (z.availableSpaces ?? z.suitableSpaces) > 0) ?? zones[0];
  const zoneCode = sp.get('zone') ?? firstUsable?.code;
  const zone = zones.find((z) => z.code === zoneCode);

  const [fields, setFields] = useState<IntervalFields>(() => fieldsFrom(new Date(startAt), new Date(endAt)));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof IntervalFields, string>>>({});
  useEffect(() => setFields(fieldsFrom(new Date(startAt), new Date(endAt))), [startAt, endAt]);

  const availability = useAvailability(slug, startAt, endAt, vehicleType);
  const zoneSpaces = (availability.data?.spaces ?? []).filter((s) => s.zone === zoneCode);
  const selected = availability.data?.spaces.find((s) => s.id === selectedId);
  const selectable = selected && isSelectable(selected);
  const quote = useQuote(selectable ? selectedId : undefined, startAt, endAt);
  const hold = useCreateHold();

  const patch = (p: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(p)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setSp(next, { replace: true });
  };

  useEffect(() => {
    if (selected && !isSelectable(selected)) {
      toast.info(`Space ${selected.code} is no longer available for these times.`);
      patch({ space: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.state, selected?.compatible]);

  function applyTimes(e: FormEvent) {
    e.preventDefault();
    const r = validateIntervalFields(fields);
    if ('errors' in r) return setFieldErrors(r.errors);
    setFieldErrors({});
    patch({ startAt: r.start.toISOString(), endAt: r.end.toISOString(), space: undefined });
  }

  function onSelect(s: SpaceAvailability) {
    patch({ space: s.id === selectedId ? undefined : String(s.id), startAt, endAt, vehicleType, zone: zoneCode });
  }

  function reserve() {
    if (!selected) return;
    if (!me.data) {
      toast.info('Sign in or create an account to reserve this space.');
      navigate(`/login?next=${encodeURIComponent(`/book?${sp.toString()}`)}`);
      return;
    }
    hold.mutate(
      { spaceId: selected.id, startAt, endAt },
      {
        onSuccess: (h) => navigate(`/checkout/${h.id}`),
        onError: (err) => {
          toast.error(err instanceof ApiError ? err.message : 'Could not reserve this space.');
          if (err instanceof ApiError && err.code === 'SPACE_UNAVAILABLE') {
            patch({ space: undefined });
            availability.refetch();
            facility.refetch();
          }
        },
      },
    );
  }

  // The car shown is the customer's own (matching the chosen type) when available.
  const myCar = myVehicles.data?.find((v) => v.vehicleType === vehicleType && v.isDefault) ?? myVehicles.data?.find((v) => v.vehicleType === vehicleType);
  // no registered car yet: the one you picked on the home page (for ordinary cars)
  const carSpec = myCar ? vehicleSpec(myCar) : vehicleType === 'CAR' ? pickedCar : (SHOWCASE.find((s) => (vehicleType === 'EV' ? s.id === 'ev' : vehicleType === 'VAN' ? s.id === 'van' : vehicleType === 'MOTORCYCLE' ? s.id === 'moto' : s.id === 'sedan'))?.spec ?? SHOWCASE[0]!.spec);

  if (!info && (facility.isPending || base.isPending)) return <PageLoader />;
  if (!info) {
    return (
      <div className="container-app py-20">
        <ErrorState error={base.error ?? facility.error} onRetry={() => base.refetch()} />
      </div>
    );
  }
  const f = info.facility;
  const intervalError = (facility.error ?? availability.error) instanceof ApiError ? ((facility.error ?? availability.error) as ApiError) : null;
  const today = toDateInput(new Date());
  const directions = f.latitude != null && f.longitude != null ? `https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.address)}`;

  return (
    <div className="container-app pb-28 pt-8 lg:pb-16">
      {/* Facility header */}
      <header className="flex flex-col gap-6">
        <div>
          <p className="text-support text-ink-2">Book a space</p>
          <h1 className="mt-2 text-[2.25rem] font-medium leading-[1.02] tracking-[-0.045em] text-ink sm:text-[3.5rem]">{f.name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-support">
            <span className="flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-ink-2"><MapPin className="size-3.5" />{f.address}</span>
            <span className="flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-ink-2"><Clock className="size-3.5" />{hours(f)}</span>
            <a href={directions} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 font-medium text-brand-deep transition-colors hover:bg-white">
              <Navigation className="size-3.5" />Directions
            </a>
          </div>
        </div>
        {/* When + vehicle */}
        <form onSubmit={applyTimes} noValidate className="grid w-full gap-3 rounded-[var(--radius-2xl)] bg-white/70 p-3 ring-1 ring-white sm:grid-cols-2 lg:grid-cols-[auto_auto_minmax(180px,1fr)_auto] lg:items-end xl:w-fit">
          <fieldset>
            <legend className="mb-1.5 px-2 text-meta font-medium text-ink-2">Arrival</legend>
            <div className="flex gap-1.5">
              <Input type="date" aria-label="Arrival date" min={today} value={fields.arrivalDate} onChange={(e) => setFields({ ...fields, arrivalDate: e.target.value })} className="w-[150px]" />
              <Input type="time" aria-label="Arrival time" step={900} value={fields.arrivalTime} onChange={(e) => setFields({ ...fields, arrivalTime: e.target.value })} className="w-[140px]" aria-invalid={!!fieldErrors.arrivalTime || undefined} />
            </div>
            <FieldError>{fieldErrors.arrivalDate ?? fieldErrors.arrivalTime}</FieldError>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 px-2 text-meta font-medium text-ink-2">Departure</legend>
            <div className="flex gap-1.5">
              <Input type="date" aria-label="Departure date" min={fields.arrivalDate || today} value={fields.departureDate} onChange={(e) => setFields({ ...fields, departureDate: e.target.value })} className="w-[150px]" />
              <Input type="time" aria-label="Departure time" step={900} value={fields.departureTime} onChange={(e) => setFields({ ...fields, departureTime: e.target.value })} className="w-[140px]" aria-invalid={!!fieldErrors.departureTime || undefined} />
            </div>
            <FieldError>{fieldErrors.departureDate ?? fieldErrors.departureTime}</FieldError>
          </fieldset>
          <div>
            <p className="mb-1.5 px-2 text-meta font-medium text-ink-2">Vehicle</p>
            <Select value={vehicleType} onValueChange={(v) => patch({ vehicleType: v, space: undefined, zone: undefined })} options={VEHICLE_TYPES.map((v) => ({ value: v.value, label: v.label }))} aria-label="Vehicle type" leading={<Car />} />
          </div>
          <Button type="submit">Update</Button>
        </form>
      </header>

      {intervalError && (
        <Notice tone="warning" icon={<Info />} className="mt-6" title="These times don’t work">
          {intervalError.message}
        </Notice>
      )}

      {/* Zone selector */}
      <section aria-labelledby="zones-title" className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 id="zones-title" className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">Choose a zone</h2>
          <p className="text-support text-ink-2">{interval(startAt, endAt)} · {vehicleLabel(vehicleType)}</p>
        </div>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {zones.map((z) => (
            <ZoneCard key={z.code} zone={z} selected={z.code === zoneCode} hasInterval={!!facility.data?.interval} onSelect={() => patch({ zone: z.code, space: undefined })} />
          ))}
        </div>
      </section>

      {/* Space map + summary */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-labelledby="map-title" className="rounded-[var(--radius-3xl)] bg-white/70 p-4 ring-1 ring-white sm:p-6" id="spaces">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="map-title" className="text-[1.25rem] font-medium tracking-[-0.02em] text-ink">{zone ? `${zone.name} · ${levelLabel(zone.level)}` : 'Spaces'}</h2>
              <p className="mt-0.5 text-support text-ink-2">Pick a bay. Availability is re-checked when you reserve.</p>
            </div>
            {availability.data && (
              <button type="button" onClick={() => availability.refetch()} className="flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1.5 text-support text-ink-2 transition-colors hover:text-ink">
                <RefreshCw className={cn('size-3.5', availability.isFetching && 'animate-spin')} aria-hidden /> {time(availability.data.checkedAt)}
              </button>
            )}
          </div>
          {availability.isPending ? (
            <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
          ) : availability.isError ? (
            intervalError ? null : <ErrorState compact error={availability.error} onRetry={() => availability.refetch()} />
          ) : zoneSpaces.length === 0 ? (
            <EmptyState compact title="No spaces in this zone" />
          ) : (
            <>
              <motion.div key={zoneCode} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}>
                <SpaceMap spaces={zoneSpaces} selectedId={selectedId} onSelect={onSelect} carColor={carSpec.color} />
              </motion.div>
              <div className="mt-6 border-t border-line pt-5">
                <SpaceLegend showIncompatible={zoneSpaces.some((s) => !s.compatible)} />
              </div>
            </>
          )}
        </section>

        <aside className="hidden lg:block" aria-label="Your booking">
          <div className="sticky top-24 overflow-hidden rounded-[var(--radius-3xl)] bg-white/80 ring-1 ring-white">
            <div className="relative bg-[radial-gradient(120%_90%_at_50%_100%,#e7eefe,transparent_70%)] px-4 pt-4">
              <CarPicture spec={carSpec} alt={myCar ? `${myCar.make} ${myCar.model}` : vehicleLabel(vehicleType)} yaw={1.05} pitch={0.14} />
              <p className="absolute left-5 top-5 rounded-full bg-white/90 px-3 py-1 text-meta font-medium text-ink">{myCar ? myCar.registration : vehicleLabel(vehicleType)}</p>
            </div>
            <div className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[var(--radius-xl)] bg-subtle px-4 py-3">
                  <p className="text-meta text-ink-2">Space</p>
                  <p className="mt-1 text-[1.125rem] font-medium text-ink">{selectable ? selected.code : '—'}</p>
                </div>
                <div className="rounded-[var(--radius-xl)] bg-subtle px-4 py-3">
                  <p className="text-meta text-ink-2">Type</p>
                  <p className="mt-1 truncate text-[1.125rem] font-medium text-ink">{selectable ? SPACE_TYPES[selected.spaceType].label : '—'}</p>
                </div>
              </div>
              <p className="text-support text-ink-2">{interval(startAt, endAt)}</p>
              <PriceBreakdown quote={quote.data} loading={quote.isFetching && !quote.data} />
              <Button size="lg" variant="brand" className="w-full" disabled={!selectable || hold.isPending} loading={hold.isPending} onClick={reserve}>
                {selectable ? (
                  <>
                    Reserve {selected.code} <ArrowRight />
                  </>
                ) : (
                  'Select a space'
                )}
              </Button>
              <p className="text-center text-meta text-ink-3">Held for 10 minutes at checkout. You won’t be charged yet.</p>
            </div>
          </div>
          {zone && (
            <div className="mt-4 rounded-[var(--radius-2xl)] bg-white/70 p-5 text-support text-ink-2 ring-1 ring-white">
              <p className="flex items-center gap-2 font-medium text-ink">
                <Accessibility className="size-4" /> Fits in {zone.name}
              </p>
              <p className="mt-1">{[...new Set(zone.spaceTypes.flatMap((t) => SPACE_COMPAT[t]))].map(vehicleLabel).join(', ')}</p>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile summary bar */}
      <div className="no-print fixed inset-x-3 bottom-3 z-30 flex items-center gap-4 rounded-full bg-ink p-2 pl-5 text-white shadow-pop lg:hidden">
        <div className="min-w-0 flex-1">
          {selectable ? (
            <>
              <p className="truncate text-sm font-medium">Space {selected.code}</p>
              <p className="text-meta text-white/65">{quote.data ? `${money(quote.data.totalAmount)} total` : 'Calculating…'}</p>
            </>
          ) : (
            <p className="text-support text-white/75">Select a space on the map</p>
          )}
        </div>
        <Button variant="brand" disabled={!selectable || hold.isPending} loading={hold.isPending} onClick={reserve}>
          Reserve
        </Button>
      </div>

      {!me.data && (
        <p className="mt-6 text-center text-support text-ink-2">
          Have an account? <Link to={`/login?next=${encodeURIComponent(`/book?${sp.toString()}`)}`} className="font-medium text-brand-deep">Sign in</Link> to see your own car here.
        </p>
      )}
    </div>
  );
}
