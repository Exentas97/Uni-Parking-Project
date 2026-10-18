import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, Lock, ScrollText } from 'lucide-react';
import { useAdminQuery, type AuditEntry, type Paged } from '@/api/admin';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SearchInput } from '@/components/ui/input';
import { Card, PageHeader } from '@/components/ui/layout';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Notice } from '@/components/ui/states';
import { Pagination, Table, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/table';

const humanize = (action: string) => action.replace(/[._]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function AuditLogs() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const logs = useAdminQuery<Paged<AuditEntry> & { entityTypes: string[] }>('/audit-logs', { q: debounced || undefined, entityType: entityType === 'all' ? undefined : entityType, page });

  return (
    <>
      <PageHeader title="Audit logs" description="A permanent record of important operations across SmartPark." />
      <Notice tone="info" icon={<Lock />} className="mb-5">
        Audit history is append-only. Database triggers reject any attempt to edit or delete records — including by administrators.
      </Notice>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchInput value={q} onChange={setQ} placeholder="Action, record id or actor email…" />
        <Select value={entityType} onValueChange={(v) => { setEntityType(v); setPage(1); }} aria-label="Record type" options={[{ value: 'all', label: 'All record types' }, ...(logs.data?.entityTypes ?? []).map((t) => ({ value: t, label: humanize(t) }))]} />
      </div>
      <Card className="overflow-hidden">
        {logs.isError ? (
          <ErrorState error={logs.error} onRetry={() => logs.refetch()} />
        ) : logs.isPending ? (
          <TableSkeleton rows={10} />
        ) : logs.data.items.length === 0 ? (
          <EmptyState icon={<ScrollText />} title="No audit records match" />
        ) : (
          <>
            <Table>
              <THead>
                <Th>Time</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Record</Th>
                <Th><span className="sr-only">Details</span></Th>
              </THead>
              <TBody>
                {logs.data.items.map((a) => (
                  <Fragment key={a.id}>
                    <Tr onClick={() => a.metadata && setOpen(open === a.id ? null : a.id)}>
                      <Td className="text-ink-2 tabular">{dateTime(a.createdAt)}</Td>
                      <Td>
                        {a.actor ? (
                          <>
                            <span className="block">{a.actor.firstName} {a.actor.lastName}</span>
                            <span className="block text-meta text-ink-2">{a.actorRole?.toLowerCase()}</span>
                          </>
                        ) : (
                          <span className="text-ink-2">{a.actorRole === 'SYSTEM' ? 'System' : 'Anonymous'}</span>
                        )}
                      </Td>
                      <Td><code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-meta text-ink">{a.action}</code></Td>
                      <Td className="text-ink-2">{humanize(a.entityType)}{a.entityId && <span className="ml-1.5 font-mono text-ink">{a.entityId}</span>}</Td>
                      <Td className="w-10">{a.metadata && <ChevronDown className={cn('size-4 text-ink-3 transition-transform', open === a.id && 'rotate-180')} aria-label="Toggle details" />}</Td>
                    </Tr>
                    {open === a.id && a.metadata && (
                      <tr className="bg-canvas">
                        <td colSpan={5} className="px-5 py-3">
                          <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-meta text-ink-2">{JSON.stringify(a.metadata, null, 2)}</pre>
                          {a.ipAddress && <p className="mt-2 text-meta text-ink-3">IP {a.ipAddress}</p>}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </TBody>
            </Table>
            <Pagination meta={logs.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
