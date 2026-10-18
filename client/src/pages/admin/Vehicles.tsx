import { useEffect, useState } from 'react';
import { Car } from 'lucide-react';
import { useAdminQuery, type AdminVehicle, type Paged } from '@/api/admin';
import { VEHICLE_TYPES, vehicleLabel } from '@/lib/constants';
import { dateNumeric } from '@/lib/format';
import { SearchInput } from '@/components/ui/input';
import { Card, PageHeader } from '@/components/ui/layout';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

export default function Vehicles() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const vehicles = useAdminQuery<Paged<AdminVehicle>>('/vehicles', { q: debounced || undefined, vehicleType: type === 'all' ? undefined : type, page, pageSize: 20 });

  return (
    <>
      <PageHeader title="Vehicles" description="Registered vehicles and their owners. Archived vehicles are kept for booking history but hidden here." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchInput value={q} onChange={setQ} placeholder="Plate, make, model or owner email…" />
        <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }} aria-label="Vehicle type" options={[{ value: 'all', label: 'All vehicle types' }, ...VEHICLE_TYPES.map((v) => ({ value: v.value, label: v.label }))]} />
      </div>
      <Card className="overflow-hidden">
        {vehicles.isError ? (
          <ErrorState error={vehicles.error} onRetry={() => vehicles.refetch()} />
        ) : vehicles.isPending ? (
          <TableSkeleton />
        ) : vehicles.data.items.length === 0 ? (
          <EmptyState icon={<Car />} title="No vehicles match" />
        ) : (
          <>
            <Table className="hidden md:block">
              <THead>
                <Th>Registration</Th>
                <Th>Vehicle</Th>
                <Th>Type</Th>
                <Th>Owner</Th>
                <Th className="text-right">Bookings</Th>
                <Th>Added</Th>
              </THead>
              <TBody>
                {vehicles.data.items.map((v) => (
                  <Tr key={v.id}>
                    <Td className="font-mono font-medium">{v.registration}</Td>
                    <Td>{v.make} {v.model} <span className="text-ink-2">· {v.color}</span></Td>
                    <Td className="text-ink-2">{vehicleLabel(v.vehicleType)}</Td>
                    <Td>
                      <span className="block">{v.user.firstName} {v.user.lastName}</span>
                      <span className="block max-w-56 truncate text-meta text-ink-2">{v.user.email}</span>
                    </Td>
                    <Td className="text-right tabular">{v._count.bookings}</Td>
                    <Td className="text-ink-2">{dateNumeric(v.createdAt)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line md:hidden">
              {vehicles.data.items.map((v) => (
                <ListRow key={v.id}>
                  <p className="font-mono text-sm font-medium">{v.registration}</p>
                  <p className="text-support text-ink-2">{v.make} {v.model} · {v.user.firstName} {v.user.lastName}</p>
                </ListRow>
              ))}
            </div>
            <Pagination meta={vehicles.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
