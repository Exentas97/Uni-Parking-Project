import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Archive, Building2, ExternalLink, Pause, Pencil, Play, SquareParking } from 'lucide-react';
import { useAdminMutation, useAdminQuery, type AdminLot } from '@/api/admin';
import { ApiError, api, errorMessage } from '@/lib/api';
import { PARKING_TYPES } from '@/lib/constants';
import { dateNumeric, hours } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, DescriptionList, PageHeader, StatCard } from '@/components/ui/layout';
import { ConfirmDialog, Dialog } from '@/components/ui/overlay';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/states';
import { LotForm } from '@/components/admin/lot-form';
import { StreetStrip } from '@/art/scene';
import type { Tone } from '@/lib/constants';

const LOT_STATUS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  INACTIVE: { label: 'Inactive', tone: 'warning' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

interface Detail {
  lot: AdminLot;
  spaceStats: Partial<Record<'ACTIVE' | 'OUT_OF_SERVICE' | 'ARCHIVED', number>>;
  upcomingBookings: number;
}

export default function LotDetail() {
  const { id } = useParams();
  return <LotDetailView id={id!} />;
}

/** Facility details and controls (the deployment manages a single facility). */
export function LotDetailView({ id }: { id: string }) {
  const detail = useAdminQuery<Detail>(`/parking-lots/${id}`);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'INACTIVE' | 'ARCHIVED' | 'ACTIVE' | null>(null);
  const setStatus = useAdminMutation((status: string) => {
    const l = detail.data!.lot;
    return api.patch(`/admin/parking-lots/${l.id}`, {
      ...l,
      status,
      facilities: l.facilities.map((f) => f.code),
    });
  });

  if (detail.isPending) return <PageLoader />;
  if (detail.isError) {
    return detail.error instanceof ApiError && detail.error.status === 404 ? (
      <EmptyState icon={<Building2 />} title="Parking lot not found" action={<Button asChild><Link to="/admin/lots">All lots</Link></Button>} />
    ) : (
      <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
    );
  }
  const { lot: l, spaceStats, upcomingBookings } = detail.data;
  const s = LOT_STATUS[l.status] ?? { label: l.status, tone: 'neutral' as Tone };
  const confirmCopy = {
    INACTIVE: { title: `Deactivate ${l.name}?`, body: 'The lot disappears from search and stops taking new bookings. Existing bookings remain valid and tickets keep working.', label: 'Deactivate' },
    ARCHIVED: { title: `Archive ${l.name}?`, body: upcomingBookings ? `This lot still has ${upcomingBookings} upcoming booking(s), so it can’t be archived yet. Deactivate it instead, then archive it once they finish.` : 'Archived lots are hidden everywhere except reports. All historical bookings and payments are kept.', label: 'Archive lot' },
    ACTIVE: { title: `Reactivate ${l.name}?`, body: 'The lot becomes visible in search and accepts new bookings again.', label: 'Reactivate' },
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Facility' }]}
        title={<span className="flex flex-wrap items-center gap-3">{l.name}<Badge tone={s.tone} dot>{s.label}</Badge></span>}
        description={l.address}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
            <Button asChild variant="secondary" size="sm"><Link to="/admin/zones"><SquareParking /> Zones & spaces</Link></Button>
            {l.status === 'ACTIVE' && <Button variant="secondary" size="sm" onClick={() => setConfirm('INACTIVE')}><Pause /> Deactivate</Button>}
            {l.status !== 'ACTIVE' && <Button variant="secondary" size="sm" onClick={() => setConfirm('ACTIVE')}><Play /> Reactivate</Button>}
            {l.status !== 'ARCHIVED' && <Button variant="danger-ghost" size="sm" onClick={() => setConfirm('ARCHIVED')}><Archive /> Archive</Button>}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active spaces" value={spaceStats.ACTIVE ?? 0} />
        <StatCard label="Out of service" value={spaceStats.OUT_OF_SERVICE ?? 0} />
        <StatCard label="Upcoming or active bookings" value={upcomingBookings} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Details" />
          <div className="px-5 py-5 sm:px-6">
            <DescriptionList
              items={[
                { label: 'Area', value: l.area },
                { label: 'Type', value: PARKING_TYPES[l.parkingType] },
                { label: 'Hours', value: hours(l) },
                { label: 'Maximum stay', value: `${l.maxStayHours} hours` },
                { label: 'Height limit', value: l.heightLimitCm ? `${l.heightLimitCm} cm` : 'None' },
                { label: 'Facilities', value: l.facilities.map((f) => f.name).join(', ') || 'None' },
                { label: 'Created', value: dateNumeric(l.createdAt) },
                { label: 'Last updated', value: dateNumeric(l.updatedAt) },
              ]}
            />
            <p className="mt-5 border-t border-line pt-5 text-sm text-ink-2">{l.description}</p>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="aspect-[16/9] bg-subtle">
            <StreetStrip parked />
          </div>
          <div className="space-y-3 p-5">
            {l.rules && (
              <div>
                <p className="text-support font-semibold text-ink">Rules</p>
                <p className="mt-1 whitespace-pre-line text-support text-ink-2">{l.rules}</p>
              </div>
            )}
            {l.status === 'ACTIVE' && (
              <Button asChild variant="ghost" size="sm" className="-ml-3">
                <Link to={`/book`} target="_blank">View public page <ExternalLink /></Link>
              </Button>
            )}
          </div>
        </Card>
      </div>

      <Dialog open={editing} onOpenChange={setEditing} title={`Edit ${l.name}`} size="lg">
        <LotForm lot={l} onCancel={() => setEditing(false)} onSaved={() => { toast.success('Parking lot updated.'); setEditing(false); }} />
      </Dialog>

      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={confirmCopy[confirm].title}
          description={confirmCopy[confirm].body}
          confirmLabel={confirmCopy[confirm].label}
          cancelLabel="Cancel"
          tone={confirm === 'ACTIVE' ? 'primary' : 'danger'}
          confirmDisabled={confirm === 'ARCHIVED' && upcomingBookings > 0}
          loading={setStatus.isPending}
          onConfirm={() =>
            setStatus.mutate(confirm, {
              onSuccess: () => { toast.success('Status updated.'); setConfirm(null); },
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        />
      )}
    </>
  );
}
