import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  // Tactile by default: a slight press-in on :active and a directional nudge for trailing
  // arrow icons on hover. Transform-only, so it never triggers layout.
  'group/btn relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-[var(--dur-fast)] ease-[var(--ease-out-quart)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:transition-transform [&_svg]:duration-[var(--dur-base)] [&_svg]:ease-[var(--ease-out-expo)] hover:[&_.lucide-arrow-right]:translate-x-0.5 hover:[&_.lucide-arrow-up-right]:-translate-y-0.5 hover:[&_.lucide-arrow-up-right]:translate-x-0.5',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-white shadow-[0_1px_2px_rgb(21_23_28/0.25),inset_0_1px_0_rgb(255_255_255/0.1)] hover:bg-black',
        brand: 'bg-brand-deep text-white shadow-[0_1px_2px_rgb(36_83_214/0.3),inset_0_1px_0_rgb(255_255_255/0.15)] hover:bg-brand-ink',
        accent: 'bg-lime text-navy shadow-[0_1px_2px_rgb(16_35_63/0.15),inset_0_1px_0_rgb(255_255_255/0.4)] hover:bg-[#c7f48a]',
        inverse: 'border border-white/15 bg-white/5 text-white hover:border-white/30 hover:bg-white/10',
        secondary: 'border border-line bg-surface text-ink shadow-xs hover:border-line-strong hover:bg-subtle/70',
        ghost: 'text-ink-2 hover:bg-subtle hover:text-ink',
        danger: 'bg-danger-ink text-white shadow-xs hover:bg-[#a13232]',
        'danger-ghost': 'text-danger-ink hover:bg-danger-subtle',
        link: 'h-auto px-0 text-brand-deep underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-9 px-4 text-support',
        md: 'h-11 px-5 text-sm',
        lg: 'h-12 px-6 text-body',
        xl: 'h-14 px-7 text-[0.975rem]',
        icon: 'size-11',
        'icon-sm': 'size-9',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, loading, disabled, children, type = 'button', ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
});
