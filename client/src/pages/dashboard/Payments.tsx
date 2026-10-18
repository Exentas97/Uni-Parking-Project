import { useState } from 'react';
import { Link } from 'react-router';
import { Receipt } from 'lucide-react';
import { usePayments } from '@/api/queries';
import { PAYMENT_KIND, PAYMENT_METHOD } from '@/lib/constants';
import { dateTime, money } from '@/lib/format';
import { PaymentStatusBadge, SimulatedBadge } from '@/components/ui/badge';
import { Card, PageHeader } from '@/components/ui/layout';
import { EmptyState, ErrorState, Notice } from '@/components/ui/states';
import { ListRow, Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

export default function Payments() {
  const [page, setPage] = useState(1);
  const payments = usePayments(page);

  return (
    <>
      <PageHeader title="Payments" description="Every payment, overstay charge and refund on your account." />
      <Notice tone="warning" className="mb-5" title="All payments are simulated">
        SmartPark is a demonstration system. No real money has been charged or refunded.
      </Notice>
      <Card className="overflow-hidden">
        {payments.isError ? (
          <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
        ) : payments.isPending ? (
          <TableSkeleton />
        ) : payments.data.items.length === 0 ? (
          <EmptyState scene="receipt" icon={<Receipt />} title="Wallet untouched" description="Not a single taka spent yet. Payments show up here after you check out a booking." />
        ) : (
          <>
            <Table className="hidden lg:block">
              <THead>
                <Th>Reference</Th>
                <Th>Booking</Th>
                <Th>Type</Th>
                <Th>Method</Th>
                <Th>Date</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
              </THead>
              <TBody>
                {payments.data.items.map((p) => (
                  <Tr key={p.reference}>
                    <Td className="font-mono text-support">
                      <span className="flex items-center gap-2">{p.reference} {p.isSimulated && <SimulatedBadge />}</span>
                    </Td>
                    <Td>
                      <Link to={`/dashboard/bookings/${p.booking.reference}`} className="font-mono text-support hover:text-brand-deep">
                        {p.booking.reference}
                      </Link>
                      <span className="block max-w-48 truncate text-meta text-ink-2">{p.booking.lot.name}</span>
                    </Td>
                    <Td>{PAYMENT_KIND[p.kind]}</Td>
                    <Td>{PAYMENT_METHOD[p.method]}</Td>
                    <Td className="text-ink-2">{dateTime(p.createdAt)}</Td>
                    <Td className="text-right font-medium tabular">{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</Td>
                    <Td><PaymentStatusBadge status={p.status} /></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <div className="divide-y divide-line lg:hidden">
              {payments.data.items.map((p) => (
                <ListRow key={p.reference}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{PAYMENT_KIND[p.kind]} · {p.booking.lot.name}</p>
                      <p className="mt-0.5 text-meta text-ink-2">{dateTime(p.createdAt)} · <span className="font-mono">{p.booking.reference}</span></p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-sm font-medium tabular">{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</span>
                      <PaymentStatusBadge status={p.status} />
                    </div>
                  </div>
                </ListRow>
              ))}
            </div>
            <Pagination meta={payments.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
