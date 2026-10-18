import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CalendarCheck, LayoutDashboard, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import type { User } from '@/api/types';
import { useLogout } from '@/api/queries';
import { initials } from '@/lib/format';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/overlay';

export function Avatar({ user, size = 'md' }: { user: Pick<User, 'firstName' | 'lastName'>; size?: 'sm' | 'md' }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-brand-subtle font-semibold text-brand-hover ring-1 ring-brand/15 ${size === 'sm' ? 'size-7 text-[11px]' : 'size-8 text-meta'}`} aria-hidden>
      {initials(user.firstName, user.lastName)}
    </span>
  );
}

export function UserMenu({ user }: { user: User }) {
  const logout = useLogout();
  const navigate = useNavigate();
  const staff = user.role === 'ADMIN' || user.role === 'STAFF';
  return (
    <Menu>
      <MenuTrigger className="flex items-center gap-2 rounded-full p-0.5 transition-shadow hover:ring-4 hover:ring-subtle" aria-label="Account menu">
        <Avatar user={user} />
      </MenuTrigger>
      <MenuContent className="w-60">
        <MenuLabel>
          <span className="block text-sm font-medium text-ink">
            {user.firstName} {user.lastName}
          </span>
          <span className="block truncate">{user.email}</span>
        </MenuLabel>
        <MenuSeparator />
        <MenuItem asChild>
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <LayoutDashboard /> Dashboard
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/dashboard/bookings" className="flex items-center gap-2.5">
            <CalendarCheck /> My bookings
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/dashboard/profile" className="flex items-center gap-2.5">
            <UserRound /> Profile & security
          </Link>
        </MenuItem>
        {staff && (
          <MenuItem asChild>
            <Link to="/admin" className="flex items-center gap-2.5">
              <ShieldCheck /> Admin console
            </Link>
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem
          icon={<LogOut />}
          onSelect={() =>
            logout.mutate(undefined, {
              onSuccess: () => {
                toast.success('You’ve been signed out.');
                navigate('/');
              },
            })
          }
        >
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
