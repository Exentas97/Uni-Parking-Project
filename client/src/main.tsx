import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { ApiError } from '@/lib/api';
import { TooltipProvider } from '@/components/ui/controls';
import { router } from './router';
import './index.css';
import { startSmoothScroll } from '@/motion/smooth-scroll';

startSmoothScroll();

// Development-only hook for automated visual checks: lets a test harness fast-forward
// animations when the browser throttles a background tab. Stripped from production builds.
if (import.meta.env.DEV) {
  void Promise.all([import('motion/react'), import('@/motion/gsap')]).then(([m, g]) => {
    (window as unknown as Record<string, unknown>).__spMotion = {
      finish: () => {
        m.MotionGlobalConfig.skipAnimations = true;
        // Finish one-shot timelines only; scroll-scrubbed tweens stay tied to scroll position.
        g.gsap.globalTimeline.getChildren(false, true, true).forEach((t) => {
          if (!t.scrollTrigger) t.progress(1);
        });
        g.ScrollTrigger.update();
        window.dispatchEvent(new Event('sp:motion-finish'));
      },
    };
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Don't retry client errors (validation, auth, not found) — only transient failures.
      retry: (count, err) => count < 2 && (!(err instanceof ApiError) || err.status === 0 || err.status >= 500),
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: '!rounded-xl !border !border-line !bg-surface !text-ink !shadow-pop !font-sans',
              description: '!text-ink-2',
              success: '[&_[data-icon]]:!text-success-ink',
              error: '[&_[data-icon]]:!text-danger-ink',
            },
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
