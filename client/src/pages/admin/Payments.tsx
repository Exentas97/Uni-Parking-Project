import { useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useAdminQuery, type Paged, type Payment } from '@/api/admin';
import { PAYMENT_KIND, PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/constants';
import { dateTime, money, number } from '@/lib/format';
import { DemoBadge, PaymentStatusBadge, SimulatedBadge } from '@/components/ui/badge';
import { SearchInput } from '@/components/ui/input';
import { Card, PageHeader } from '@/components/ui/layout';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Notice } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

type Result = Paged<Payment> & { summary: { status: string; count: number; amount: string }[] };

export default function Payments() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const payments = useAdminQuery<Result>('/payments', { q: debounced || undefined, status: status === 'all' ? undefined : status, kind: kind === 'all' ? undefined : kind, page, pageSize: 20 });

  return (
    <>
      <PageHeader title="Payments" description="Every booking payment, overstay charge and refund." />
      <Notice tone="warning" className="mb-5" title="Simulated transactions">
        No real payment provider is connected. Every row is marked <SimulatedBadge /> and was processed by the SmartPark payment simulator.
      </Notice>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <SearchInput value={q} onChange={setQ} placeholder="Transaction, booking or email…" />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }} aria-label="Status" options={[{ value: 'all', label: 'All statuses' }, ...['SUCCEEDED', 'FAILED', 'PENDING'].map((s) => ({ value: s, label: PAYMENT_STATUS[s]!.label }))]} />
        <Select value={kind} onValueChange={(v) => { setKind(v); setPage(1); }} aria-label="Type" options={[{ value: 'all', label: 'All types' }, ...Object.entries(PAYMENT_KIND).map(([value, label]) => ({ value, label }))]} />
      </div>
      {payments.data && payments.data.summary.length > 0 && (
        <p className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-support text-ink-2">
          {payments.data.summary.map((s) => (
            <span key={s.status}>
              {PAYMENT_STATUS[s.status]?.label}: <span className="font-medium tabular text-ink">{number(s.count)}</span> · {money(s.amount)}
            </span>
          ))}
        </p>
      )}
      <Card className="overflow-hidden">
        {payments.isError ? (
          <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
        ) : payments.isPending ? (
          <TableSkeleton rows={10} />
        ) : payments.data.items.length === 0 ? (
          <EmptyState icon={<CreditCard />} title="No payments match" />
        ) : (
          <div className={payments.isPlaceholderData ? 'opacity-60' : undefined}>
            <Table className="hidden lg:block">
              <THead>
                <Th>Transaction</Th>
                <Th>Booking</Th>
                <Th>Customer</Th>
                <Th>Type</Th>
                <Th>Method</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
                <Th>Created</Th>
              </THead>
              <TBody>
                {payments.data.items.map((p) => (
                  <Tr key={p.reference}>
                    <Td className="font-mono text-support"><span className="flex items-center gap-2">{p.reference}<SimulatedBadge />{p.isDemo && <DemoBadge />}</span></Td>
                    <Td className="font-mono text-support">{p.booking.reference}</Td>
                    <Td>
                      <span className="block max-w-40 truncate">{p.user?.firstName} {p.user?.lastName}</span>
                      <span className="block max-w-40 truncate text-meta text-ink-2">{p.user?.email}</span>
                    </Td>
                    <Td>{PAYMENT_KIND[p.kind]}</Td>
                    <Td className="text-ink-2">{PAYMENT_METHOD[p.method]}</Td>
                    <Td className="text-right font-medium tabular">{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</Td>
                    <Td><PaymentStatusBadge status={p.status} /></Td>
                    <Td className="text-ink-2">{dateTime(p.createdAt)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line lg:hidden">
              {payments.data.items.map((p) => (
                <ListRow key={p.reference}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-support font-medium">{p.reference}</p>
                      <p className="truncate text-meta text-ink-2">{PAYMENT_KIND[p.kind]} · {p.booking.reference} · {dateTime(p.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm tabular">{money(p.amount)}</span>
                      <PaymentStatusBadge status={p.status} />
                    </div>
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={payments.data.meta} onPage={setPage} />
          </div>
        )}
      </Card>
    </>
  );
}
