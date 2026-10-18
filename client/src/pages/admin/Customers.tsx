import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Users } from 'lucide-react';
import { useAdminMutation, useAdminQuery, type AdminUser, type Paged } from '@/api/admin';
import type { Booking, Role } from '@/api/types';
import { useMe } from '@/api/queries';
import { api, errorMessage } from '@/lib/api';
import { PAYMENT_KIND, vehicleLabel } from '@/lib/constants';
import { dateNumeric, dateTime, interval, money } from '@/lib/format';
import { Badge, BookingStatusBadge, DemoBadge } from '@/components/ui/badge';
import { SearchInput } from '@/components/ui/input';
import { Card, DescriptionList, PageHeader } from '@/components/ui/layout';
import { ConfirmDialog, Sheet } from '@/components/ui/overlay';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Notice, Skeleton } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { Avatar } from '@/layouts/user-menu';

const ROLE_LABEL: Record<Role, string> = { CUSTOMER: 'Customer', STAFF: 'Staff', ADMIN: 'Administrator' };

interface UserDetail {
  user: AdminUser & { vehicles: { id: number; registration: string; make: string; model: string; vehicleType: 'CAR' }[] };
  bookings: Booking[];
  payments: { kind: string; total: string }[];
}

function UserSheet({ userId, onClose }: { userId: number | null; onClose: () => void }) {
  const me = useMe();
  const detail = useQuery({ queryKey: ['admin', 'user', userId], queryFn: () => api.get<UserDetail>(`/admin/users/${userId}`), enabled: !!userId });
  const update = useAdminMutation((body: { role?: Role; status?: 'ACTIVE' | 'SUSPENDED' }) => api.patch(`/admin/users/${userId}`, body));
  const [pending, setPending] = useState<{ role?: Role; status?: 'ACTIVE' | 'SUSPENDED' } | null>(null);
  const u = detail.data?.user;
  const self = u?.id === me.data?.id;

  return (
    <Sheet open={!!userId} onOpenChange={(o) => !o && onClose()} title="Account details" className="w-[min(460px,calc(100vw-2rem))]">
      {detail.isPending ? (
        <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : detail.isError ? (
        <ErrorState compact error={detail.error} />
      ) : u ? (
        <div className="space-y-6 p-5">
          <div className="flex items-center gap-3">
            <Avatar user={u} />
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-semibold text-ink">{u.firstName} {u.lastName}{u.isDemo && <DemoBadge />}</p>
              <p className="truncate text-support text-ink-2">{u.email}</p>
            </div>
          </div>
          <DescriptionList
            items={[
              { label: 'Phone', value: u.phone ?? '—' },
              { label: 'Joined', value: dateNumeric(u.createdAt) },
              { label: 'Last sign-in', value: u.lastLoginAt ? dateTime(u.lastLoginAt) : 'Never' },
              ...detail.data.payments.map((p) => ({ label: `${PAYMENT_KIND[p.kind]} payments`, value: money(p.total) })),
            ]}
          />

          <section className="space-y-3">
            <h3 className="text-support font-semibold text-ink">Access</h3>
            {self && <Notice tone="info">You can’t change your own role or status.</Notice>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-meta text-ink-2">Role</p>
                <Select value={u.role} disabled={self} onValueChange={(v) => setPending({ role: v as Role })} options={Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))} aria-label="Role" />
              </div>
              <div>
                <p className="mb-1.5 text-meta text-ink-2">Status</p>
                <Select value={u.status} disabled={self} onValueChange={(v) => setPending({ status: v as 'ACTIVE' | 'SUSPENDED' })} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'SUSPENDED', label: 'Suspended' }]} aria-label="Status" />
              </div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-support font-semibold text-ink">Vehicles</h3>
            {u.vehicles.length ? (
              <ul className="space-y-1.5 text-sm">{u.vehicles.map((v) => <li key={v.id}><span className="font-mono">{v.registration}</span> <span className="text-ink-2">· {v.make} {v.model} · {vehicleLabel(v.vehicleType)}</span></li>)}</ul>
            ) : <p className="text-support text-ink-2">None saved.</p>}
          </section>

          <section>
            <h3 className="mb-2 text-support font-semibold text-ink">Recent bookings</h3>
            {detail.data.bookings.length ? (
              <ul className="divide-y divide-line">
                {detail.data.bookings.map((b) => (
                  <li key={b.reference} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="font-mono text-support">{b.reference}</p>
                      <p className="truncate text-meta text-ink-2">{b.lot.name} · {interval(b.startAt, b.endAt)}</p>
                    </div>
                    <BookingStatusBadge status={b.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-support text-ink-2">No bookings.</p>}
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.role ? `Change role to ${ROLE_LABEL[pending.role]}?` : pending?.status === 'SUSPENDED' ? 'Suspend this account?' : 'Reactivate this account?'}
        description={pending?.status === 'SUSPENDED' ? 'They will be signed out everywhere and won’t be able to sign in. Their bookings are not cancelled.' : 'They will be signed out so the new permissions apply immediately.'}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        tone={pending?.status === 'SUSPENDED' || pending?.role === 'ADMIN' ? 'danger' : 'primary'}
        loading={update.isPending}
        onConfirm={() => pending && update.mutate(pending, { onSuccess: () => { toast.success('Account updated.'); setPending(null); }, onError: (e) => { toast.error(errorMessage(e)); setPending(null); } })}
      />
    </Sheet>
  );
}

export default function Customers() {
  const [sp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [debounced, setDebounced] = useState(q);
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const users = useAdminQuery<Paged<AdminUser>>('/users', { q: debounced || undefined, role: role === 'all' ? undefined : role, status: status === 'all' ? undefined : status, page, pageSize: 20 });

  return (
    <>
      <PageHeader title="Customers" description="Accounts, roles and access. Password hashes are never exposed." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <SearchInput value={q} onChange={setQ} placeholder="Name, email or phone…" />
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }} aria-label="Role" options={[{ value: 'all', label: 'All roles' }, ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))]} />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }} aria-label="Status" options={[{ value: 'all', label: 'All statuses' }, { value: 'ACTIVE', label: 'Active' }, { value: 'SUSPENDED', label: 'Suspended' }]} />
      </div>
      <Card className="overflow-hidden">
        {users.isError ? (
          <ErrorState error={users.error} onRetry={() => users.refetch()} />
        ) : users.isPending ? (
          <TableSkeleton />
        ) : users.data.items.length === 0 ? (
          <EmptyState icon={<Users />} title="No accounts match" />
        ) : (
          <>
            <Table className="hidden md:block">
              <THead>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th className="text-right">Bookings</Th>
                <Th className="text-right">Vehicles</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
              </THead>
              <TBody>
                {users.data.items.map((u) => (
                  <Tr key={u.id} onClick={() => setSelected(u.id)}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar user={u} size="sm" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 font-medium">{u.firstName} {u.lastName}{u.isDemo && <DemoBadge />}</p>
                          <p className="max-w-64 truncate text-meta text-ink-2">{u.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="text-ink-2">{ROLE_LABEL[u.role]}</Td>
                    <Td className="text-right tabular">{u._count?.bookings}</Td>
                    <Td className="text-right tabular">{u._count?.vehicles}</Td>
                    <Td className="text-ink-2">{dateNumeric(u.createdAt)}</Td>
                    <Td><Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'} dot>{u.status === 'ACTIVE' ? 'Active' : 'Suspended'}</Badge></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line md:hidden">
              {users.data.items.map((u) => (
                <ListRow key={u.id} onClick={() => setSelected(u.id)}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar user={u} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{u.firstName} {u.lastName}</p>
                        <p className="truncate text-meta text-ink-2">{u.email}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-meta text-ink-2">{ROLE_LABEL[u.role]}</span>
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={users.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
      <UserSheet userId={selected} onClose={() => setSelected(null)} />
    </>
  );
}
