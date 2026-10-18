import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Ellipsis, LogOut, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useLogout, useMe } from '@/api/queries';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/logo';
import { Tooltip } from '@/components/ui/controls';
import { Sheet } from '@/components/ui/overlay';
import { PageTransition } from '@/motion/page-transition';
import { UserMenu } from './user-menu';

export interface ShellNavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

function isActive(pathname: string, item: ShellNavItem) {
  return item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function RailButton({ item, active }: { item: ShellNavItem; active: boolean }) {
  return (
    <Tooltip content={item.label} side="right">
      <NavLink
        to={item.to}
        end={item.end}
        aria-label={item.label}
        className={cn(
          'relative flex size-12 items-center justify-center rounded-full transition-[color,box-shadow] duration-[var(--dur-base)] [&_svg]:relative [&_svg]:z-10 [&_svg]:size-[19px]',
          active ? 'text-ink' : 'bg-surface text-ink shadow-[0_1px_2px_rgb(21_23_28/0.06)] hover:shadow-card',
        )}
      >
        {active && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-full bg-[#C8E35A] shadow-[0_8px_20px_-8px_rgb(107_138_18/0.7)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
        {item.icon}
      </NavLink>
    </Tooltip>
  );
}

/**
 * The workspace frame shared by the customer dashboard and the admin console: one large
 * rounded panel on the atmospheric backdrop, an icon rail, and a top bar.
 */
export function Shell({ nav, search, actions, home }: { nav: ShellNavItem[]; search?: ReactNode; actions?: ReactNode; home: string }) {
  const me = useMe();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = useLogout();
  const [more, setMore] = useState(false);
  const signOut = () =>
    logout.mutate(undefined, {
      onSuccess: () => {
        toast.success('You’ve been signed out.');
        navigate('/');
      },
    });
  const mobilePrimary = nav.slice(0, 4);

  return (
    <div className="min-h-dvh p-0 sm:p-3 lg:p-5">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[var(--z-toast)] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <div className="relative mx-auto flex min-h-dvh max-w-[1680px] flex-col overflow-hidden bg-white/55 shadow-[0_30px_80px_-40px_rgb(21_23_28/0.25)] ring-1 ring-white/70 backdrop-blur-2xl sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[var(--radius-3xl)] lg:min-h-[calc(100dvh-2.5rem)]">
        {/* Top bar */}
        <header className="no-print flex h-[76px] shrink-0 items-center gap-4 px-4 sm:px-6 lg:px-7">
          <Link to={home} className="flex items-center gap-2.5 rounded-full" aria-label="SmartPark home">
            <LogoMark className="size-8" />
            <span className="hidden font-display text-[1.4rem] uppercase leading-none text-ink sm:inline">SmartPark</span>
          </Link>
          <Link to="/" className="flex h-9 items-center gap-1.5 rounded-full border-2 border-[#16181D]/15 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-2 transition-colors hover:border-[#16181D] hover:text-ink">
            <ArrowLeft className="size-3.5" /> Home
          </Link>
          <div className="mx-auto hidden w-full max-w-[560px] md:block">{search}</div>
          <div className="ml-auto flex items-center gap-2.5 md:ml-0">
            {actions}
            {me.data && <UserMenu user={me.data} />}
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {/* Icon rail */}
          <nav aria-label="Workspace" className="no-print hidden w-[104px] shrink-0 flex-col items-center gap-3 overflow-y-auto pb-6 pt-3 [scrollbar-width:none] lg:flex">
            <div className="flex flex-col items-center gap-3">
              {nav.map((item) => (
                <RailButton key={item.to} item={item} active={isActive(pathname, item)} />
              ))}
            </div>
            <div className="mt-auto flex flex-col items-center gap-3 pt-6">
              <Tooltip content="Back to the website" side="right">
                <Link to="/" aria-label="Back to the website" className="flex size-12 items-center justify-center rounded-full bg-surface text-ink shadow-[0_1px_2px_rgb(21_23_28/0.06)] transition-shadow hover:shadow-card">
                  <LogoMark className="size-5" />
                </Link>
              </Tooltip>
              <Tooltip content="Sign out" side="right">
                <button type="button" onClick={signOut} aria-label="Sign out" className="flex size-12 items-center justify-center rounded-full bg-surface text-ink shadow-[0_1px_2px_rgb(21_23_28/0.06)] transition-shadow hover:shadow-card [&_svg]:size-[19px]">
                  <LogOut />
                </button>
              </Tooltip>
            </div>
          </nav>

          <main id="main" className="min-w-0 flex-1 px-4 pb-28 sm:px-6 lg:pb-8 lg:pl-0 lg:pr-7">
            <PageTransition>
              <Outlet />
            </PageTransition>
          </main>
        </div>

      </div>

      {/* outside the blurred panel: backdrop-filter would otherwise trap position:fixed */}
      {/* Mobile tab bar */}
      <nav aria-label="Workspace" className="no-print fixed inset-x-3 bottom-3 z-[var(--z-sticky)] flex items-center justify-around rounded-full border border-white/70 bg-white/90 p-1.5 shadow-pop backdrop-blur-xl lg:hidden">
        {mobilePrimary.map((item) => {
          const active = isActive(pathname, item);
          return (
            <NavLink key={item.to} to={item.to} end={item.end} aria-label={item.label} className={cn('flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.625rem] font-medium [&_svg]:size-[18px]', active ? 'bg-[#C8E35A] text-ink' : 'text-ink-2')}>
              {item.icon}
              <span className="sr-only sm:not-sr-only">{item.label}</span>
            </NavLink>
          );
        })}
        <button type="button" onClick={() => setMore(true)} className="flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.625rem] font-medium text-ink-2 [&_svg]:size-[18px]" aria-label="More">
          <Ellipsis />
          <span className="sr-only sm:not-sr-only">More</span>
        </button>
      </nav>
      <Sheet open={more} onOpenChange={setMore} title="Menu">
        <div className="grid gap-1 p-3">
          {nav.map((item) => (
            <Link key={item.to} to={item.to} onClick={() => setMore(false)} className={cn('flex items-center gap-3 rounded-2xl px-3 py-3 text-body font-medium [&_svg]:size-5', isActive(pathname, item) ? 'bg-[#C8E35A]/40 text-ink' : 'text-ink hover:bg-subtle')}>
              {item.icon}
              {item.label}
            </Link>
          ))}
          <div className="my-2 h-px bg-line" />
          <Link to="/" onClick={() => setMore(false)} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-body font-medium text-ink hover:bg-subtle">
            <LogoMark className="size-5" /> Website
          </Link>
          <button type="button" onClick={signOut} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-body font-medium text-ink hover:bg-subtle [&_svg]:size-5">
            <LogOut /> Sign out
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/** Pill-shaped search field for the top bar. */
export function ShellSearch({ placeholder, onSubmit }: { placeholder: string; onSubmit: (q: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) onSubmit(q.trim());
      }}
      className="relative"
    >
      <svg className="pointer-events-none absolute left-5 top-1/2 size-[18px] -translate-y-1/2 text-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-12 w-full rounded-full border border-transparent bg-white/80 pl-12 pr-5 text-[0.9375rem] text-ink shadow-[0_1px_2px_rgb(21_23_28/0.04)] placeholder:text-ink-2 transition-[border-color,box-shadow,background-color] focus-visible:border-brand/40 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/10"
      />
    </form>
  );
}
