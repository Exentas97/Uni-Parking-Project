import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/** Geometric mark: a parking "P" drawn as a bay outline inside a rounded square. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--color-brand)" />
      <path d="M11.5 23.5V8.5h6a4.75 4.75 0 0 1 0 9.5h-6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20.5 23.5h3" stroke="#fff" strokeOpacity=".55" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', className, suffix }: { to?: string; className?: string; suffix?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 rounded-md', className)} aria-label="SmartPark home">
      <LogoMark />
      <span className="text-[1.0625rem] font-semibold tracking-tight text-ink">
        SmartPark
        {suffix && <span className="ml-2 rounded-md bg-subtle px-1.5 py-0.5 text-meta font-medium text-ink-2">{suffix}</span>}
      </span>
    </Link>
  );
}
