import type { ReactNode } from 'react';
import { Checkbox as C, RadioGroup as R, Switch as Sw, Tabs as T, Tooltip as Tt } from 'radix-ui';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

// ───────── Checkbox ─────────

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  id,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 py-1 text-sm text-ink', disabled && 'cursor-not-allowed opacity-60')}>
      <C.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border border-line-strong bg-surface shadow-xs transition-colors duration-150 hover:border-brand data-[state=checked]:border-brand data-[state=checked]:bg-brand"
      >
        <C.Indicator>
          <Check className="size-3.5 text-white" strokeWidth={3} />
        </C.Indicator>
      </C.Root>
      <span className="leading-snug">
        {label}
        {description && <span className="block text-support text-ink-2">{description}</span>}
      </span>
    </label>
  );
}

// ───────── Switch ─────────

export function Switch({ checked, onCheckedChange, label, id, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; id?: string; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm text-ink">
      <span>{label}</span>
      <Sw.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className="relative h-5 w-9 shrink-0 rounded-full bg-line-strong transition-colors duration-150 data-[state=checked]:bg-brand disabled:opacity-50"
      >
        <Sw.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-150 data-[state=checked]:translate-x-[18px]" />
      </Sw.Root>
    </label>
  );
}

// ───────── Radio cards ─────────

export interface RadioCardOption {
  value: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
}

export function RadioCards({
  value,
  onValueChange,
  options,
  className,
  'aria-label': ariaLabel,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: RadioCardOption[];
  className?: string;
  'aria-label'?: string;
}) {
  return (
    <R.Root value={value} onValueChange={onValueChange} aria-label={ariaLabel} className={cn('grid gap-2.5', className)}>
      {options.map((o) => (
        <R.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          className="group flex w-full items-center gap-3.5 rounded-xl border border-line bg-surface p-4 text-left transition-[border-color,box-shadow,background-color] duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:border-brand data-[state=checked]:bg-brand-subtle/50 data-[state=checked]:ring-1 data-[state=checked]:ring-brand"
        >
          <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface group-data-[state=checked]:border-brand">
            <R.Indicator className="size-2.5 rounded-full bg-brand" />
          </span>
          {o.icon && <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink-2 [&_svg]:size-4.5">{o.icon}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">{o.title}</span>
            {o.description && <span className="mt-0.5 block text-support text-ink-2">{o.description}</span>}
          </span>
          {o.trailing}
        </R.Item>
      ))}
    </R.Root>
  );
}

// ───────── Segmented control (compact radio) ─────────

export function Segmented<V extends string>({ value, onValueChange, options, 'aria-label': ariaLabel, className }: { value: V; onValueChange: (v: V) => void; options: { value: V; label: ReactNode }[]; 'aria-label': string; className?: string }) {
  return (
    <R.Root value={value} onValueChange={(v) => onValueChange(v as V)} aria-label={ariaLabel} className={cn('inline-flex rounded-lg border border-line bg-subtle p-0.5', className)}>
      {options.map((o) => (
        <R.Item
          key={o.value}
          value={o.value}
          className="h-7 rounded-md px-3 text-support font-medium text-ink-2 transition-colors duration-150 hover:text-ink data-[state=checked]:bg-surface data-[state=checked]:text-ink data-[state=checked]:shadow-xs"
        >
          {o.label}
        </R.Item>
      ))}
    </R.Root>
  );
}

// ───────── Tabs ─────────

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ tabs, className }: { tabs: { value: string; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <T.List className={cn('flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]', className)}>
      {tabs.map((t) => (
        <T.Trigger
          key={t.value}
          value={t.value}
          className="relative -mb-px flex h-10 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-ink-2 transition-colors duration-150 hover:text-ink data-[state=active]:border-brand data-[state=active]:text-ink"
        >
          {t.label}
          {t.count != null && <span className="rounded-full bg-subtle px-1.5 text-meta tabular text-ink-2">{t.count}</span>}
        </T.Trigger>
      ))}
    </T.List>
  );
}

// ───────── Tooltip ─────────

export const TooltipProvider = Tt.Provider;

export function Tooltip({ content, children, side = 'top' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <Tt.Root delayDuration={250}>
      <Tt.Trigger asChild>{children}</Tt.Trigger>
      <Tt.Portal>
        <Tt.Content side={side} sideOffset={6} className="z-50 max-w-64 rounded-md bg-ink px-2.5 py-1.5 text-meta text-white shadow-pop animate-in">
          {content}
          <Tt.Arrow className="fill-ink" />
        </Tt.Content>
      </Tt.Portal>
    </Tt.Root>
  );
}
