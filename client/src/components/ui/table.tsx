import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PageMeta } from '@/api/types';
import { Button } from './button';
import { Skeleton } from './states';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}

export const THead = ({ children }: { children: ReactNode }) => (
  <thead className="border-b border-line bg-canvas/70 text-left">
    <tr>{children}</tr>
  </thead>
);

export function Th({ children, className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th scope="col" className={cn('h-10 whitespace-nowrap px-4 text-meta font-medium text-ink-2 first:pl-5 last:pr-5', className)} {...props}>
      {children}
    </th>
  );
}

export function SortableTh<K extends string>({ label, sortKey, sort, dir, onSort, className }: { label: string; sortKey: K; sort: K; dir: 'asc' | 'desc'; onSort: (k: K) => void; className?: string }) {
  const active = sort === sortKey;
  const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <Th className={className} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)} className={cn('-mx-1 inline-flex items-center gap-1 rounded px-1 transition-colors hover:text-ink', active && 'text-ink')}>
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </Th>
  );
}

export const TBody = ({ children }: { children: ReactNode }) => <tbody className="divide-y divide-line">{children}</tbody>;

export function Tr({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <tr
      onClick={onClick}
      className={cn('transition-colors duration-100', onClick && 'cursor-pointer hover:bg-canvas', className)}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cn('h-14 whitespace-nowrap px-4 text-ink first:pl-5 last:pr-5', className)} {...props}>
      {children}
    </td>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-14 items-center gap-6 px-5">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn('h-3.5', c === 0 ? 'w-24' : 'flex-1')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Pagination({ meta, onPage, className }: { meta?: PageMeta; onPage: (p: number) => void; className?: string }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.total, meta.page * meta.pageSize);
  return (
    <nav aria-label="Pagination" className={cn('flex items-center justify-between gap-4 border-t border-line px-5 py-3', className)}>
      <p className="text-support text-ink-2 tabular">
        <span className="font-medium text-ink">{from.toLocaleString()}</span>–<span className="font-medium text-ink">{to.toLocaleString()}</span> of {meta.total.toLocaleString()}
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => onPage(meta.page - 1)} disabled={meta.page <= 1} aria-label="Previous page">
          <ChevronLeft />
          <span className="hidden sm:inline">Previous</span>
        </Button>
        <span className="px-2 text-support tabular text-ink-2">
          {meta.page} / {meta.totalPages}
        </span>
        <Button variant="secondary" size="sm" onClick={() => onPage(meta.page + 1)} disabled={meta.page >= meta.totalPages} aria-label="Next page">
          <span className="hidden sm:inline">Next</span>
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}

/** Mobile-friendly alternative to a table row. */
export function ListRow({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp type={onClick ? 'button' : undefined} onClick={onClick} className={cn('block w-full px-5 py-4 text-left transition-colors', onClick && 'hover:bg-canvas', className)}>
      {children}
    </Comp>
  );
}
