import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-2 sm:gap-3" aria-label="Booking progress">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 last:flex-none" aria-current={active ? 'step' : undefined}>
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full text-meta font-semibold transition-colors duration-200',
                  done && 'bg-brand text-white',
                  active && 'bg-ink text-white',
                  !done && !active && 'border border-line-strong bg-surface text-ink-2',
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : n}
              </span>
              <span className={cn('hidden truncate text-support font-medium md:inline', active ? 'text-ink' : 'text-ink-2')}>{label}</span>
              <span className="sr-only">{done ? '(completed)' : active ? '(current step)' : ''}</span>
            </span>
            {n < steps.length && <span className={cn('h-px flex-1 transition-colors duration-200', done ? 'bg-brand' : 'bg-line')} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
