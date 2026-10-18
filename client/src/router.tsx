import { lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { PageLoader } from '@/components/ui/states';
import { PublicLayout } from '@/layouts/PublicLayout';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { RouteError } from '@/pages/public/RouteError';

// Route-level code splitting keeps the first load small.
const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load);
  return (
    <Suspense fallback={<PageLoader />}>
      <C />
    </Suspense>
  );
};

/** Old multi-location URLs now lead to the single facility, keeping their query string. */
function ToBook() {
  const { search } = useLocation();
  return <Navigate to={`/book${search}`} replace />;
}

function Root() {
  return (
    <>
      <ScrollRestoration getKey={(l) => l.pathname} />
      <Outlet />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: page(() => import('@/pages/public/Home')) },
          { path: 'book', element: page(() => import('@/pages/public/Book')) },
          { path: 'zones', element: page(() => import('@/pages/public/Zones')) },
          { path: 'parking', element: <ToBook /> },
          { path: 'parking/:slug', element: <ToBook /> },
          { path: 'locations', element: <Navigate to="/zones" replace /> },
          { path: 'login', element: page(() => import('@/pages/public/Login')) },
          { path: 'register', element: page(() => import('@/pages/public/Register')) },
          { path: 'checkout/:holdId', element: page(() => import('@/pages/checkout/Checkout')) },
          { path: 'tickets/:code', element: page(() => import('@/pages/public/TicketPage')) },
          { path: 'terms', element: page(() => import('@/pages/public/Policy')) },
          { path: 'privacy', element: page(() => import('@/pages/public/Policy')) },
          { path: '*', element: page(() => import('@/pages/public/NotFound')) },
        ],
      },
      {
        path: 'dashboard',
        element: <AppLayout />,
        children: [
          { index: true, element: page(() => import('@/pages/dashboard/Overview')) },
          { path: 'bookings', element: page(() => import('@/pages/dashboard/Bookings')) },
          { path: 'bookings/:reference', element: page(() => import('@/pages/dashboard/BookingDetail')) },
          { path: 'tickets', element: page(() => import('@/pages/dashboard/Tickets')) },
          { path: 'vehicles', element: page(() => import('@/pages/dashboard/Vehicles')) },
          { path: 'payments', element: page(() => import('@/pages/dashboard/Payments')) },
          { path: 'profile', element: page(() => import('@/pages/dashboard/Profile')) },
        ],
      },
      {
        path: 'admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: page(() => import('@/pages/admin/Overview')) },
          { path: 'analytics', element: page(() => import('@/pages/admin/Analytics')) },
          { path: 'bookings', element: page(() => import('@/pages/admin/Bookings')) },
          { path: 'tickets', element: page(() => import('@/pages/admin/Tickets')) },
          { path: 'sessions', element: page(() => import('@/pages/admin/Sessions')) },
          { path: 'facility', element: page(() => import('@/pages/admin/Facility')) },
          { path: 'zones', element: page(() => import('@/pages/admin/Zones')) },
          { path: 'lots', element: <Navigate to="/admin/facility" replace /> },
          { path: 'lots/:id', element: <Navigate to="/admin/facility" replace /> },
          { path: 'spaces', element: page(() => import('@/pages/admin/Spaces')) },
          { path: 'customers', element: page(() => import('@/pages/admin/Customers')) },
          { path: 'vehicles', element: page(() => import('@/pages/admin/Vehicles')) },
          { path: 'payments', element: page(() => import('@/pages/admin/Payments')) },
          { path: 'audit-logs', element: page(() => import('@/pages/admin/AuditLogs')) },
          { path: 'settings', element: page(() => import('@/pages/admin/Settings')) },
          { path: '*', element: page(() => import('@/pages/public/NotFound')) },
        ],
      },
    ],
  },
]);
