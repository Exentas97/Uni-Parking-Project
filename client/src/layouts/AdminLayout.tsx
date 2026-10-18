import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Popover } from 'radix-ui';
import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarCheck, Car, ChartColumn, CreditCard, Layers, LayoutGrid, ScanQrCode, ScrollText, Search, Settings, SquareParking, Timer, Users, UserRound } from 'lucide-react';
import type { Role } from '@/api/types';
import { useMe } from '@/api/queries';
import { api } from '@/lib/api';
import { BookingStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RequireAuth } from './guards';
import { Shell, type ShellNavItem } from './Shell';

const ADMIN: Role[] = ['ADMIN'];
const STAFF: Role[] = ['ADMIN', 'STAFF'];

export const ADMIN_NAV: (ShellNavItem & { roles: Role[] })[] = [
  { to: '/admin', label: 'Overview', icon: <LayoutGrid />, roles: STAFF, end: true },
  { to: '/admin/bookings', label: 'Bookings', icon: <CalendarCheck />, roles: STAFF },
  { to: '/admin/tickets', label: 'Ticket check', icon: <ScanQrCode />, roles: STAFF },
  { to: '/admin/sessions', label: 'Parking sessions', icon: <Timer />, roles: STAFF },
  { to: '/admin/zones', label: 'Zones', icon: <Layers />, roles: ADMIN },
  { to: '/admin/spaces', label: 'Spaces', icon: <SquareParking />, roles: ADMIN },
  { to: '/admin/facility', label: 'Facility', icon: <Building2 />, roles: ADMIN },
  { to: '/admin/customers', label: 'Customers', icon: <Users />, roles: ADMIN },
  { to: '/admin/vehicles', label: 'Vehicles', icon: <Car />, roles: ADMIN },
  { to: '/admin/payments', label: 'Payments', icon: <CreditCard />, roles: ADMIN },
  { to: '/admin/analytics', label: 'Analytics', icon: <ChartColumn />, roles: ADMIN },
  { to: '/admin/audit-logs', label: 'Audit logs', icon: <ScrollText />, roles: ADMIN },
  { to: '/admin/settings', label: 'Settings', icon: <Settings />, roles: ADMIN },
];

interface SearchResults {
  bookings: { reference: string; status: 'CONFIRMED'; lot: { name: string }; vehicle: { registration: string } }[];
  users: { id: number; firstName: string; lastName: string; email: string; role: Role }[];
  lots: { id: number; name: string; area: string }[];
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState('');
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const results = useQuery({
    queryKey: ['admin', 'search', debounced],
    queryFn: () => api.get<SearchResults>('/admin/search', { q: debounced }),
    enabled: debounced.length >= 2,
  });
  const go = (to: string) => {
    setOpen(false);
    setQ('');
    navigate(to);
  };
  const r = results.data;
  const empty = r && !r.bookings.length && !r.users.length && !r.lots.length;

  return (
    <Popover.Root open={open && debounced.length >= 2} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-5 top-1/2 size-[18px] -translate-y-1/2 text-ink" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Search anything here…"
            aria-label="Search the admin console"
            className="h-12 w-full rounded-full border border-transparent bg-white/80 pl-12 pr-16 text-[0.9375rem] text-ink shadow-[0_1px_2px_rgb(21_23_28/0.04)] placeholder:text-ink-2 transition-[border-color,box-shadow,background-color] focus-visible:border-brand/40 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/10"
          />
          <kbd className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 font-sans text-[11px] text-ink-3 sm:block">Ctrl K</kbd>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-50 w-[var(--radix-popover-trigger-width)] min-w-80 overflow-hidden rounded-[var(--radius-xl)] border border-line bg-surface shadow-pop animate-pop"
        >
          {results.isFetching && !r && <p className="px-4 py-3 text-support text-ink-2">Searching…</p>}
          {empty && <p className="px-4 py-3 text-support text-ink-2">No matches for “{debounced}”.</p>}
          {r && r.bookings.length > 0 && (
            <ResultGroup title="Bookings">
              {r.bookings.map((b) => (
                <ResultItem key={b.reference} onClick={() => go(`/admin/bookings?q=${b.reference}`)}>
                  <span className="font-mono text-support font-medium">{b.reference}</span>
                  <span className="truncate text-support text-ink-2">{b.vehicle.registration} · {b.lot.name}</span>
                  <span className="ml-auto"><BookingStatusBadge status={b.status} /></span>
                </ResultItem>
              ))}
            </ResultGroup>
          )}
          {r && r.users.length > 0 && (
            <ResultGroup title="People">
              {r.users.map((u) => (
                <ResultItem key={u.id} onClick={() => go(`/admin/customers?q=${encodeURIComponent(u.email)}`)}>
                  <span className="text-support font-medium">{u.firstName} {u.lastName}</span>
                  <span className="truncate text-support text-ink-2">{u.email}</span>
                </ResultItem>
              ))}
            </ResultGroup>
          )}
          {r && r.lots.length > 0 && (
            <ResultGroup title="Parking lots">
              {r.lots.map((l) => (
                <ResultItem key={l.id} onClick={() => go(`/admin/lots/${l.id}`)}>
                  <span className="text-support font-medium">{l.name}</span>
                  <span className="text-support text-ink-2">{l.area}</span>
                </ResultItem>
              ))}
            </ResultGroup>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const ResultGroup = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="border-b border-line py-1.5 last:border-0">
    <p className="px-4 py-1.5 text-meta font-medium text-ink-3">{title}</p>
    {children}
  </div>
);
const ResultItem = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none">
    {children}
  </button>
);

export function AdminLayout() {
  const me = useMe();
  const role = me.data?.role ?? 'STAFF';
  return (
    <RequireAuth roles={['ADMIN', 'STAFF']}>
      <Shell
        home="/admin"
        nav={ADMIN_NAV.filter((n) => n.roles.includes(role))}
        search={<GlobalSearch />}
        actions={
          <>
            <Button asChild size="md" variant="secondary" className="hidden md:inline-flex">
              <Link to="/dashboard">
                <UserRound /> My dashboard
              </Link>
            </Button>
            <Button asChild size="md" className="hidden sm:inline-flex">
              <Link to="/admin/tickets">
                <ScanQrCode /> Verify ticket
              </Link>
            </Button>
          </>
        }
      />
    </RequireAuth>
  );
}
