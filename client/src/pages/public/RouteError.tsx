import { isRouteErrorResponse, useRouteError } from 'react-router';
import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { Logo } from '@/components/brand/logo';

/** Last-resort boundary for unexpected rendering errors or failed code-split chunks. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="container-app flex h-16 items-center">
          <Logo />
        </div>
      </header>
      <div className="container-narrow flex-1 py-24">
        <EmptyState
          icon={<CircleAlert className="text-danger-ink" />}
          title={notFound ? 'Page not found' : 'Something went wrong'}
          description={notFound ? 'This page doesn’t exist.' : 'An unexpected error occurred while showing this page. Reloading usually fixes it.'}
          action={
            <>
              <Button onClick={() => window.location.reload()}>Reload page</Button>
              <Button variant="secondary" onClick={() => (window.location.href = '/')}>
                Go home
              </Button>
            </>
          }
        />
      </div>
    </div>
  );
}
