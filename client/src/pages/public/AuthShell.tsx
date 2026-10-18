import type { ReactNode } from 'react';
import { StreetStrip, VehiclePicture } from '@/art/scene';

/** Shared two-panel frame for sign-in and registration: the form, and a slice of the home-page world. */
export function AuthShell({ title, description, children, footer }: { title: string; description: ReactNode; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="container-app grid min-h-[calc(100dvh-4rem)] items-center gap-12 py-12 lg:grid-cols-[1fr_1.05fr] lg:py-16">
      <div className="mx-auto w-full max-w-[400px]">
        <h1 className="font-display text-[3rem] uppercase leading-[0.9] text-ink">{title}</h1>
        <p className="mt-3 text-body text-ink-2">{description}</p>
        <div className="mt-8">{children}</div>
        <p className="mt-8 text-center text-sm text-ink-2">{footer}</p>
      </div>
      <aside className="relative hidden overflow-hidden rounded-[var(--radius-3xl)] bg-[#F4EFE6] ring-1 ring-[#16181D]/5 lg:block" aria-label="Why SmartPark">
        <div className="p-10 pb-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#6B8A12]">SmartPark Central · Gulshan 2</p>
          <h2 className="mt-3 max-w-sm font-display text-[2.6rem] uppercase leading-[0.92] text-ink">
            Stop circling.
            <br />
            <span className="text-[#6B8A12]">Start parking.</span>
          </h2>
          <ul className="mt-6 grid gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-2">
            <li>✓ Pick the exact bay</li>
            <li>✓ Pay up front, no surprises</li>
            <li>✓ QR ticket opens the barrier</li>
          </ul>
        </div>
        <div className="relative mt-6 h-[280px]">
          <StreetStrip />
          <div className="absolute bottom-[14%] right-[12%] w-[38%] drop-shadow-sm">
            <VehiclePicture spec={{ body: 'sedan', color: '#C8E35A' }} drive driver />
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Only allow same-site relative redirects after sign-in (prevents open redirects). */
export function safeNext(next: string | null, fallback: string) {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return fallback;
  return next;
}
