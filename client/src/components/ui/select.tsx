import { forwardRef, type ReactNode } from 'react';
import { Select as S } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inputBase } from './input';

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface SelectProps {
  value?: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  leading?: ReactNode;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Accessible custom select (keyboard, typeahead, screen readers) styled like our inputs. */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  { value, onValueChange, options, placeholder = 'Select…', className, size = 'md', leading, disabled, ...aria },
  ref,
) {
  return (
    <S.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <S.Trigger
        ref={ref}
        {...aria}
        className={cn(
          inputBase,
          'flex items-center gap-2 px-4 text-left data-[placeholder]:text-ink-3 [&>span]:truncate',
          size === 'sm' ? 'h-9 text-support' : 'h-11',
          className,
        )}
      >
        {leading && <span className="text-ink-3 [&_svg]:size-4">{leading}</span>}
        <span className="flex-1 truncate">
          <S.Value placeholder={placeholder} />
        </span>
        <S.Icon>
          <ChevronDown className="size-4 text-ink-3" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-[min(var(--radix-select-content-available-height),320px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[var(--radius-xl)] border border-line bg-surface p-1 shadow-pop animate-pop"
        >
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="relative flex h-10 cursor-default select-none items-center rounded-[10px] pl-9 pr-3 text-sm text-ink outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-subtle"
              >
                <S.ItemIndicator className="absolute left-2.5">
                  <Check className="size-4 text-brand-deep" />
                </S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
});
