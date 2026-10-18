import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Menu as MenuIcon } from 'lucide-react';
import { useMe } from '@/api/queries';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/overlay';
import { PageTransition } from '@/motion/page-transition';
import { accountLinks } from './guards';
import { UserMenu } from './user-menu';

function useNav() {
  const me = useMe();

  return [
    { to: '/', label: 'Home', match: (p: string) => p === '/' },
    { to: '/book', label: 'Book', match: (p: string) => p.startsWith('/book') },
    ...accountLinks(me.data?.role, !!me.data).map((l) => ({ ...l, match: (p: string) => (l.to === '/admin' ? p.startsWith('/admin') : p.startsWith('/dashboard')) })),
  ];
}

/** Becomes solid once the page scrolls; transparent over the home hero. */
function useScrolled(threshold = 12) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [threshold]);
  return scrolled;
}

export function PublicHeader() {
  const me = useMe();
  const nav = useNav();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const scrolled = useScrolled();
  const overHero = pathname === '/' && !scrolled;

  return (
    <header
      className={cn(
        'no-print sticky top-0 z-[var(--z-header)] transition-[background-color,border-color,box-shadow] duration-[var(--dur-base)]',
        overHero ? 'border-b border-transparent bg-transparent' : 'border-b border-[#16181D]/10 bg-[#F4EFE6]/85 backdrop-blur-xl',
      )}
    >
      <div className="container-app flex h-[68px] items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5" aria-label="SmartPark home">
          <LogoMark className="size-7" />
          <span className="font-display text-[1.35rem] uppercase leading-none text-ink">SmartPark</span>
        </Link>
        <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 lg:flex">
          {nav.map((n) => {
            const active = n.match(pathname);
            const cls = cn('relative rounded-full px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors duration-[var(--dur-fast)]', active ? 'text-ink' : 'text-ink-2 hover:text-ink');
            const inner = (
              <>
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 -z-10 rounded-full bg-[#C8E35A]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                {n.label}
              </>
            );
            return n.to.includes('#') ? (
              <Link key={n.label} to={n.to} className={cls}>
                {inner}
              </Link>
            ) : (
              <NavLink key={n.label} to={n.to} className={cls} aria-current={active ? 'page' : undefined}>
                {inner}
              </NavLink>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          {me.data ? (
            <UserMenu user={me.data} />
          ) : (
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/login">Sign in</Link>
            </Button>
          )}
          <Link to="/book" className="hidden h-10 items-center gap-2 rounded-full bg-[#16181D] pl-4 pr-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-white xs:flex">
            Book a bay
            <span className="flex size-7 items-center justify-center rounded-full bg-[#C8E35A] text-[#16181D] [&_svg]:size-3.5"><ArrowRight /></span>
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <MenuIcon className="size-5" />
          </Button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title={<span className="flex items-center gap-2"><LogoMark className="size-6" /> SmartPark</span>}>
        <nav aria-label="Mobile" className="flex flex-col p-3">
          {nav.map((n, i) => (
            <motion.div key={n.label} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i + 0.08, duration: 0.3 }}>
              <Link to={n.to} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-lg px-3 py-3.5 text-[1.0625rem] font-medium text-ink hover:bg-subtle">
                {n.label}
                <ArrowRight className="size-4 text-ink-3" />
              </Link>
            </motion.div>
          ))}
          <div className="my-3 h-px bg-line" />
          <div className="grid gap-2 px-1">
            <Button asChild size="lg">
              <Link to="/book" onClick={() => setOpen(false)}>
                Book Parking <ArrowRight />
              </Link>
            </Button>
            {!me.data && (
              <Button asChild variant="secondary" size="lg">
                <Link to="/login" onClick={() => setOpen(false)}>Sign in</Link>
              </Button>
            )}
          </div>
        </nav>
      </Sheet>
    </header>
  );
}

export function Footer() {
  const cols = [
    { title: 'Park', links: [['Book a bay', '/book'], ['Zones', '/zones'], ['How it works', '/']] },
    { title: 'Your account', links: [['Sign in', '/login'], ['Create account', '/register'], ['My bookings', '/dashboard/bookings'], ['My tickets', '/dashboard/tickets']] },
    { title: 'The fine print', links: [['Cancellation policy', '/terms'], ['Terms of use', '/terms'], ['Privacy', '/privacy']] },
  ];
  return (
    <footer className="no-print relative overflow-hidden bg-[#16181D] text-white/70">
      <div className="container-app grid gap-12 py-16 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="SmartPark home">
            <LogoMark />
            <span className="font-display text-[1.5rem] uppercase leading-none text-white">SmartPark</span>
          </Link>
          <p className="mt-5 text-support leading-relaxed">One building in Gulshan 2. Pick a time, pick a bay, scan in. No circling.</p>
          <p className="mt-5 rounded-2xl border border-white/10 px-3 py-2.5 text-meta leading-relaxed">
            A university database project. Payments are simulated, no real money is ever charged. SmartPark Central is a fictional demo facility.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C8E35A]">{c.title}</h2>
            <ul className="mt-4 space-y-3">
              {c.links.map(([label, to]) => (
                <li key={label}>
                  <Link to={to!} className="text-support transition-colors duration-[var(--dur-fast)] hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p aria-hidden className="container-app select-none font-display text-[clamp(4rem,17vw,16rem)] uppercase leading-[0.8] text-white/[0.06]">SmartPark</p>
      <div className="border-t border-white/10">
        <div className="container-app flex flex-col gap-2 py-6 font-mono text-[11px] uppercase tracking-[0.14em] sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} SmartPark · Gulshan 2, Dhaka</p>
          <p>Times shown in your local time zone</p>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[var(--z-toast)] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      {/* The home page brings its own HUD navigation over the WebGL hero. */}
      {pathname !== '/' && <PublicHeader />}
      <main id="main" className={cn('flex-1', pathname === '/' && 'bg-[#0E0F12]')}>
        <PageTransition>
          <Outlet />
        </PageTransition>
      </main>
      <Footer />
    </div>
  );
}
