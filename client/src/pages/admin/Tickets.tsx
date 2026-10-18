import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, CameraOff, CircleCheck, CircleX, Clock, ScanQrCode, TriangleAlert } from 'lucide-react';
import { verifyTicket } from '@/api/admin';
import type { Verification, VerificationResult } from '@/api/types';
import { api, errorMessage } from '@/lib/api';
import { dateTime, interval, time } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FormError, Label } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, DescriptionList, PageHeader } from '@/components/ui/layout';
import { EmptyState } from '@/components/ui/states';

const TONE: Record<VerificationResult, { tone: 'success' | 'danger' | 'warning'; icon: React.ReactNode; title: string }> = {
  VALID: { tone: 'success', icon: <CircleCheck />, title: 'Valid ticket' },
  NOT_FOUND: { tone: 'danger', icon: <CircleX />, title: 'Invalid ticket' },
  CANCELLED: { tone: 'danger', icon: <CircleX />, title: 'Cancelled' },
  ALREADY_USED: { tone: 'danger', icon: <CircleX />, title: 'Already used' },
  NOT_YET_VALID: { tone: 'warning', icon: <Clock />, title: 'Not valid yet' },
  EXPIRED: { tone: 'danger', icon: <Clock />, title: 'Expired' },
  UNPAID: { tone: 'warning', icon: <TriangleAlert />, title: 'Not paid' },
  INVALID_STATE: { tone: 'warning', icon: <TriangleAlert />, title: 'Entry not allowed' },
};

const toneClass = {
  success: 'border-success/30 bg-success-subtle text-success-ink',
  danger: 'border-danger/25 bg-danger-subtle text-danger-ink',
  warning: 'border-warning/30 bg-warning-subtle text-warning-ink',
};

declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
  }
}

/** Uses the browser's BarcodeDetector where available (Chrome, Edge, Android). */
function Scanner({ onScan, onClose }: { onScan: (v: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector!({ formats: ['qr_code'] });
        const loop = async () => {
          if (stopped || !video.current) return;
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) return onScan(codes[0].rawValue);
          requestAnimationFrame(loop);
        };
        loop();
      } catch {
        setError('Camera access was blocked or is unavailable. Enter the ticket code instead.');
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onScan]);
  return (
    <div className="space-y-3">
      {error ? <FormError>{error}</FormError> : <video ref={video} className="aspect-video w-full rounded-lg bg-ink object-cover" muted playsInline aria-label="Camera preview" />}
      <Button variant="secondary" size="sm" onClick={onClose}>
        <CameraOff /> Stop camera
      </Button>
    </div>
  );
}

export default function Tickets() {
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const [token, setToken] = useState('');
  const [reference, setReference] = useState(sp.get('ref') ?? '');
  const [scanning, setScanning] = useState(false);
  const [history, setHistory] = useState<Verification[]>([]);
  const canScan = typeof window !== 'undefined' && !!window.BarcodeDetector && !!navigator.mediaDevices;

  const record = (v: Verification) => {
    setHistory((h) => [v, ...h].slice(0, 8));
    if (v.admitted) qc.invalidateQueries({ queryKey: ['admin'] });
  };
  const verify = useMutation({ mutationFn: verifyTicket, onSuccess: record });
  const checkIn = useMutation({
    mutationFn: (bookingReference: string) => api.post<Verification>('/parking-sessions/check-in', { bookingReference }),
    onSuccess: record,
  });
  const result = (checkIn.data && (!verify.data || (checkIn.submittedAt ?? 0) > (verify.submittedAt ?? 0)) ? checkIn.data : verify.data) ?? null;

  const submit = (admit: boolean) => (e?: FormEvent) => {
    e?.preventDefault();
    if (token.trim().length >= 6) verify.mutate({ token: token.trim(), admit });
  };

  const r = result ? TONE[result.result] : null;
  const t = result?.ticket;

  return (
    <>
      <PageHeader title="Ticket verification" description="Scan or enter a ticket to verify it. Admitting records the entry — each ticket can be admitted only once." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Scan or enter a ticket" description="Accepts the QR code or the printed code (TK-XXXX-XXXX)." />
            <form onSubmit={submit(false)} className="space-y-4 px-5 pb-6 pt-5 sm:px-6">
              {scanning ? (
                <Scanner
                  onScan={(v) => {
                    setScanning(false);
                    setToken(v);
                    verify.mutate({ token: v, admit: false });
                  }}
                  onClose={() => setScanning(false)}
                />
              ) : (
                <div>
                  <Label htmlFor="ticket-token">Ticket code or QR payload</Label>
                  <Input id="ticket-token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="TK-7KQ2-M9XA" autoComplete="off" spellCheck={false} className="font-mono" autoFocus />
                </div>
              )}
              <FormError>{verify.isError ? errorMessage(verify.error) : null}</FormError>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="secondary" loading={verify.isPending && !verify.variables?.admit} disabled={token.trim().length < 6}>
                  Check validity
                </Button>
                <Button onClick={() => submit(true)()} loading={verify.isPending && verify.variables?.admit} disabled={token.trim().length < 6}>
                  Admit entry
                </Button>
                {canScan && !scanning && (
                  <Button variant="ghost" onClick={() => setScanning(true)}>
                    <Camera /> Use camera
                  </Button>
                )}
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Check in by booking reference" description="For drivers without their ticket. Identity should be confirmed first." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (reference.trim()) checkIn.mutate(reference.trim().toUpperCase());
              }}
              className="flex flex-col gap-3 px-5 pb-6 pt-5 sm:flex-row sm:px-6"
            >
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SP-XXXXXX" aria-label="Booking reference" className="font-mono uppercase" />
              <Button type="submit" variant="secondary" loading={checkIn.isPending} disabled={!reference.trim()}>
                Check in
              </Button>
            </form>
            {checkIn.isError && <div className="px-5 pb-5 sm:px-6"><FormError>{errorMessage(checkIn.error)}</FormError></div>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card aria-live="polite">
            {!result || !r ? (
              <EmptyState icon={<ScanQrCode />} title="Waiting for a ticket" description="Results appear here with the booking details." />
            ) : (
              <div className="p-5 sm:p-6">
                <div className={cn('flex items-start gap-3 rounded-xl border p-4 [&_svg]:size-6', toneClass[r.tone])}>
                  {r.icon}
                  <div>
                    <p className="text-card font-semibold">{result.admitted ? 'Entry recorded' : r.title}</p>
                    <p className="mt-0.5 text-sm text-ink-2">{result.message}</p>
                  </div>
                </div>
                {t && (
                  <DescriptionList
                    className="mt-5"
                    items={[
                      { label: 'Ticket', value: <span className="font-mono">{t.code}</span> },
                      { label: 'Booking', value: <span className="font-mono">{t.booking.reference}</span> },
                      { label: 'Location', value: t.booking.lot.name },
                      { label: 'Space', value: t.booking.space.code },
                      { label: 'Vehicle', value: <span className="font-mono">{t.booking.vehicle.registration}</span> },
                      { label: 'Booked', value: interval(t.booking.startAt, t.booking.endAt) },
                      { label: 'Holder', value: `${t.holder.firstName} ${t.holder.lastInitial}.` },
                      ...(t.usedAt ? [{ label: 'Used at', value: dateTime(t.usedAt) }] : []),
                    ]}
                  />
                )}
                {result.result === 'VALID' && !result.admitted && (
                  <Button className="mt-5 w-full" onClick={() => t && verify.mutate({ token: t.code, admit: true })} loading={verify.isPending}>
                    Admit entry
                  </Button>
                )}
              </div>
            )}
          </Card>

          {history.length > 0 && (
            <Card>
              <CardHeader title="This session" description="Verifications from this browser tab" />
              <ul className="divide-y divide-line px-5 py-2 sm:px-6">
                {history.map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-support">
                    <span className="font-mono text-ink">{h.ticket?.code ?? 'Unknown code'}</span>
                    <span className={cn('font-medium', TONE[h.result].tone === 'success' ? 'text-success-ink' : TONE[h.result].tone === 'danger' ? 'text-danger-ink' : 'text-warning-ink')}>
                      {h.admitted ? 'Admitted' : TONE[h.result].title}
                    </span>
                    <span className="text-ink-3 tabular">{time(h.checkedAt)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
