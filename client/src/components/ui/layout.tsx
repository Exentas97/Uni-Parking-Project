import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Card({ children, className, as: As = 'div', ...rest }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'article' } & Omit<HTMLAttributes<HTMLElement>, 'className' | 'children'>) {
  return (
    <As className={cn('rounded-xl border border-line bg-surface', className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 pt-5 sm:px-6', className)}>
      <div className="min-w-0">
        <h2 className="text-card font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-support text-ink-2">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export const CardBody = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('px-5 py-5 sm:px-6', className)}>{children}</div>
);

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-support text-ink-2">
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5 text-ink-3" aria-hidden />}
            {c.to && i < items.length - 1 ? (
              <Link to={c.to} className="rounded transition-colors hover:text-ink">
                {c.label}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? 'page' : undefined} className={i === items.length - 1 ? 'text-ink' : undefined}>
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, description, actions, breadcrumbs, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; breadcrumbs?: Crumb[]; className?: string }) {
  return (
    <header className={cn('mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className="mb-3" />}
        <h1 className="font-display text-[2.4rem] uppercase leading-[0.92] text-ink sm:text-[3.2rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-body text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionHeader({ eyebrow, title, description, action, align = 'left', className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; action?: ReactNode; align?: 'left' | 'center'; className?: string }) {
  return (
    <div className={cn('mb-8 flex flex-col gap-3 sm:mb-10', align === 'center' ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className={cn(align === 'center' && 'max-w-2xl')}>
        {eyebrow && <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#6B8A12]">{eyebrow}</p>}
        <h2 className="font-display text-[1.9rem] uppercase leading-[0.95] text-ink sm:text-[2.4rem]">{title}</h2>
        {description && <p className="mt-2.5 text-body text-ink-2">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, loading, className }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; loading?: boolean; className?: string }) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-support font-medium text-ink-2">{label}</p>
        {icon && <span className="flex size-8 items-center justify-center rounded-lg bg-subtle text-ink-2 [&_svg]:size-4">{icon}</span>}
      </div>
      {loading ? (
        <div className="mt-3 h-8 w-24 rounded-md bg-subtle animate-shimmer" />
      ) : (
        <p className="mt-2 text-[1.625rem] font-semibold leading-tight tracking-tight tabular text-ink">{value}</p>
      )}
      {hint && <p className="mt-1.5 text-support text-ink-2">{hint}</p>}
    </Card>
  );
}

/** Label/value rows for detail panels. */
export function DescriptionList({ items, className }: { items: { label: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-line', className)}>
      {items.map((it, i) => (
        <div key={i} className="flex items-start justify-between gap-6 py-3 text-sm first:pt-0 last:pb-0">
          <dt className="shrink-0 text-ink-2">{it.label}</dt>
          <dd className="min-w-0 text-right font-medium text-ink">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
