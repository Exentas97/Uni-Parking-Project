import { Link, useNavigate } from 'react-router';
import { CalendarCheck, CalendarPlus, Car, LayoutGrid, Plus, QrCode, UserRound, Wallet, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RequireAuth, isStaff } from './guards';
import { useMe } from '@/api/queries';
import { Shell, ShellSearch, type ShellNavItem } from './Shell';

const NAV: ShellNavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: <LayoutGrid />, end: true },
  { to: '/book', label: 'Book a space', icon: <CalendarPlus /> },
  { to: '/dashboard/bookings', label: 'Bookings', icon: <CalendarCheck /> },
  { to: '/dashboard/tickets', label: 'Tickets', icon: <QrCode /> },
  { to: '/dashboard/vehicles', label: 'Vehicles', icon: <Car /> },
  { to: '/dashboard/payments', label: 'Payments', icon: <Wallet /> },
  { to: '/dashboard/profile', label: 'Profile', icon: <UserRound /> },
];

/** The customer workspace. */
export function AppLayout() {
  const navigate = useNavigate();
  const me = useMe();
  return (
    <RequireAuth>
      <Shell
        home="/dashboard"
        nav={NAV}
        search={<ShellSearch placeholder="Search your bookings, plates, spaces…" onSubmit={(q) => navigate(`/dashboard/bookings?scope=all&q=${encodeURIComponent(q)}`)} />}
        actions={
          <>
            {isStaff(me.data?.role) && (
              <Button asChild size="md" variant="secondary" className="hidden md:inline-flex">
                <Link to="/admin">
                  <ShieldCheck /> Admin panel
                </Link>
              </Button>
            )}
            <Button asChild size="md" className="hidden sm:inline-flex">
              <Link to="/book">
                <Plus /> Book a space
              </Link>
            </Button>
          </>
        }
      />
    </RequireAuth>
  );
}
