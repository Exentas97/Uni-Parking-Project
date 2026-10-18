import type { ReactNode } from 'react';
import { CircleAlert, RotateCw, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyArt, type EmptyScene } from '@/art/empty-scenes';
import { ApiError } from '@/lib/api';
import { Button } from './button';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-md bg-subtle animate-shimmer', className)} />;
}

export function EmptyState({ icon, title, description, action, className, compact, scene }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string; compact?: boolean; scene?: EmptyScene }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-6 py-10' : 'px-6 py-16', className)}>
      {!compact && (
        <div aria-hidden className="mb-5 w-[min(240px,70%)]">
          <EmptyArt scene={scene} />
        </div>
      )}
      {icon && compact && <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-[#C8E35A]/40 text-ink [&_svg]:size-5">{icon}</div>}
      <h3 className="font-display text-[1.6rem] uppercase leading-none text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title, className, compact }: { error?: unknown; onRetry?: () => void; title?: string; className?: string; compact?: boolean }) {
  const offline = error instanceof ApiError && error.code === 'NETWORK';
  const message = error instanceof ApiError ? error.message : 'An unexpected problem stopped this from loading.';
  return (
    <EmptyState
      compact={compact}
      className={className}
      icon={offline ? <WifiOff className="text-danger-ink" /> : <CircleAlert className="text-danger-ink" />}
      title={title ?? (offline ? 'You appear to be offline' : 'We couldn’t load this')}
      description={message}
      action={
        onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCw /> Try again
          </Button>
        )
      }
    />
  );
}

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-ink-2', className)}>
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner label="Loading page" />
    </div>
  );
}

/** Inline banner for information that must not be missed (simulated payments, demo data, warnings). */
export function Notice({ tone = 'info', icon, title, children, className }: { tone?: 'info' | 'warning' | 'success' | 'danger' | 'brand'; icon?: ReactNode; title?: ReactNode; children?: ReactNode; className?: string }) {
  const tones = {
    info: 'border-info/20 bg-info-subtle text-info',
    warning: 'border-warning/25 bg-warning-subtle text-warning-ink',
    success: 'border-success/20 bg-success-subtle text-success-ink',
    danger: 'border-danger/20 bg-danger-subtle text-danger-ink',
    brand: 'border-brand/20 bg-brand-subtle text-brand-hover',
  };
  return (
    <div role="note" className={cn('flex items-start gap-3 rounded-lg border px-4 py-3 text-support', tones[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn('text-ink-2', title && 'mt-0.5')}>{children}</div>}
      </div>
    </div>
  );
}
