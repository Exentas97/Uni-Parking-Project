import { useAdminQuery, type AdminLot } from '@/api/admin';
import { ErrorState, PageLoader } from '@/components/ui/states';
import { LotDetailView } from './LotDetail';

/** The single facility this deployment operates. */
export default function Facility() {
  const lots = useAdminQuery<{ items: AdminLot[] }>('/parking-lots');
  if (lots.isPending) return <PageLoader />;
  if (lots.isError) return <ErrorState error={lots.error} onRetry={() => lots.refetch()} />;
  const lot = lots.data.items.find((l) => l.status !== 'ARCHIVED') ?? lots.data.items[0];
  if (!lot) return <ErrorState title="No facility configured" />;
  return <LotDetailView id={String(lot.id)} />;
}
