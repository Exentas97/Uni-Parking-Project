import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ShieldAlert } from 'lucide-react';
import type { Role } from '@/api/types';
import { useMe } from '@/api/queries';
import { Button } from '@/components/ui/button';
import { EmptyState, PageLoader } from '@/components/ui/states';

/**
 * Client-side route guard for a smooth experience. It is not a security boundary:
 * every API endpoint enforces authentication and roles on the server.
 */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <PageLoader />;
  if (!me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (roles && !roles.includes(me.data.role)) {
    return (
      <div className="container-narrow py-20">
        <EmptyState
          icon={<ShieldAlert />}
          title="You don’t have access to this page"
          description="This area is limited to SmartPark staff. If you think this is a mistake, contact an administrator."
          action={
            <Button asChild variant="secondary">
              <Link to="/dashboard">Go to your dashboard</Link>
            </Button>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}

export const isStaff = (role?: Role) => role === 'ADMIN' || role === 'STAFF';
/** Where to land after sign-in. */
export const homeFor = (role?: Role) => (isStaff(role) ? '/admin' : '/dashboard');
/** Navbar destinations: everyone has a personal dashboard; staff also get the admin panel. */
export function accountLinks(role?: Role, signedIn = false) {
  if (!signedIn) return [{ to: '/login?next=%2Fdashboard', label: 'Sign in' }];
  return [{ to: '/dashboard', label: 'Dashboard' }, ...(isStaff(role) ? [{ to: '/admin', label: 'Admin' }] : [])];
}
