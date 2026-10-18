import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const inputBase =
  'w-full rounded-full border border-line bg-surface text-sm text-ink shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-ink-3 hover:border-line-strong focus-visible:border-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand/15 disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-70 aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/15';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leading?: ReactNode;
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, leading, trailing, ...props }, ref) {
  if (!leading && !trailing) return <input ref={ref} className={cn(inputBase, 'h-11 px-4', className)} {...props} />;
  return (
    <div className="relative">
      {leading && <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-ink-3 [&_svg]:size-4">{leading}</span>}
      <input ref={ref} className={cn(inputBase, 'h-11 px-4', leading && 'pl-10', trailing && 'pr-11', className)} {...props} />
      {trailing && <span className="absolute inset-y-0 right-2 flex items-center">{trailing}</span>}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(inputBase, 'min-h-24 rounded-[var(--radius-xl)] px-4 py-3 leading-relaxed', className)} {...props} />;
});

interface SearchInputProps extends Omit<InputProps, 'onChange' | 'value'> {
  value: string;
  onChange: (value: string) => void;
}

export function SearchInput({ value, onChange, placeholder = 'Search', className, ...props }: SearchInputProps) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      leading={<Search />}
      aria-label={props['aria-label'] ?? placeholder}
      className={cn('[&::-webkit-search-cancel-button]:hidden', className)}
      trailing={
        value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="rounded-md p-1 text-ink-3 transition-colors hover:bg-subtle hover:text-ink"
            aria-label="Clear search"
          >
            <X className="size-3.5" />
          </button>
        ) : undefined
      }
      {...props}
    />
  );
}
