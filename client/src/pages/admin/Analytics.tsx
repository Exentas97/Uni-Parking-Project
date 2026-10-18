import { RefreshCw } from 'lucide-react';
import { useAdminQuery, type Analytics as AnalyticsData } from '@/api/admin';
import { money, number } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, PageHeader } from '@/components/ui/layout';
import { ErrorState } from '@/components/ui/states';
import { Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { BookingsChart, ChartFrame, OccupancyChart, RevenueChart, StatusBars } from '@/components/charts';
import { RangeSelect, useRange } from '@/components/admin/range';

export default function Analytics() {
  const { range, setRange, from, to, label } = useRange();
  const a = useAdminQuery<AnalyticsData>('/analytics', { from, to });
  const series = a.data?.series ?? [];
  const totals = series.reduce((s, d) => ({ revenue: s.revenue + Number(d.revenue), bookings: s.bookings + d.bookings, occ: s.occ + d.occupancy }), { revenue: 0, bookings: 0, occ: 0 });
  const avgOcc = series.length ? totals.occ / series.length : 0;

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Aggregated from bookings, payments and parking sessions in the database."
        actions={
          <>
            <RangeSelect value={range} onChange={setRange} />
            <Button variant="secondary" size="sm" onClick={() => a.refetch()}>
              <RefreshCw className={a.isFetching ? 'animate-spin' : undefined} /> Refresh
            </Button>
          </>
        }
      />
      {a.isError ? (
        <Card>
          <ErrorState error={a.error} onRetry={() => a.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Revenue over time" description={a.data ? `${money(totals.revenue)} net · ${label.toLowerCase()}` : label} />
              <div className="px-3 pb-4 pt-4 sm:px-4">
                <ChartFrame loading={a.isPending} empty={a.data && totals.revenue === 0} height={260}>
                  <RevenueChart data={series} height={260} />
                </ChartFrame>
              </div>
            </Card>
            <Card>
              <CardHeader title="Booking volume" description={a.data ? `${number(totals.bookings)} bookings created` : label} />
              <div className="px-3 pb-4 pt-4 sm:px-4">
                <ChartFrame loading={a.isPending} empty={a.data && totals.bookings === 0} height={260}>
                  <BookingsChart data={series} height={260} />
                </ChartFrame>
              </div>
            </Card>
            <Card>
              <CardHeader title="Occupancy" description={a.data ? `Share of space-hours booked each day · average ${avgOcc.toFixed(1)}%` : label} />
              <div className="px-3 pb-4 pt-4 sm:px-4">
                <ChartFrame loading={a.isPending} empty={a.data && avgOcc === 0} height={260}>
                  <OccupancyChart data={series} height={260} />
                </ChartFrame>
              </div>
            </Card>
            <Card>
              <CardHeader title="Booking status" description="Bookings starting in this period" />
              <div className="px-5 py-5 sm:px-6">{a.isPending ? <TableSkeleton rows={6} cols={2} /> : <StatusBars data={a.data!.statusDistribution} />}</div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Parking-lot performance" description="Bookings starting in the period, net revenue processed and occupancy per lot" className="pb-4" />
            {a.isPending ? (
              <TableSkeleton rows={6} />
            ) : (
              <Table className="border-t border-line">
                <THead>
                  <Th>Parking lot</Th>
                  <Th className="text-right">Spaces</Th>
                  <Th className="text-right">Bookings</Th>
                  <Th className="text-right">Net revenue</Th>
                  <Th className="w-[28%]">Occupancy</Th>
                </THead>
                <TBody>
                  {[...a.data!.lots].sort((x, y) => Number(y.revenue) - Number(x.revenue)).map((l) => (
                    <Tr key={l.id}>
                      <Td className="font-medium">{l.name}</Td>
                      <Td className="text-right tabular text-ink-2">{l.spaces}</Td>
                      <Td className="text-right tabular">{number(l.bookings)}</Td>
                      <Td className="text-right tabular">{money(l.revenue)}</Td>
                      <Td>
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden>
                            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, l.occupancy)}%` }} />
                          </div>
                          <span className="w-12 text-right text-support tabular">{l.occupancy.toFixed(1)}%</span>
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
