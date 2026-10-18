import { useState } from 'react';
import { toast } from 'sonner';
import type { Booking } from '@/api/types';
import { useCancelBooking, useCancellationPreview } from '@/api/queries';
import { errorMessage } from '@/lib/api';
import { money } from '@/lib/format';
import { FormError, Label } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/states';

/** Shows the server's cancellation terms (policy and refund) before the user confirms. */
export function CancelBookingDialog({ booking, open, onOpenChange, asAdmin }: { booking: Booking; open: boolean; onOpenChange: (o: boolean) => void; asAdmin?: boolean }) {
  const preview = useCancellationPreview(booking.reference, open);
  const cancel = useCancelBooking();
  const [reason, setReason] = useState('');

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) cancel.reset();
      }}
      title={`Cancel booking ${booking.reference}?`}
      description={`${booking.lot.name} · Space ${booking.space.code}`}
      confirmLabel="Cancel booking"
      loading={cancel.isPending}
      confirmDisabled={!preview.data?.allowed}
      onConfirm={() =>
        cancel.mutate(
          { reference: booking.reference, reason: reason || undefined },
          {
            onSuccess: (r) => {
              toast.success(Number(r.refundAmount) > 0 ? `Booking cancelled. ${money(r.refundAmount)} will be refunded.` : 'Booking cancelled.');
              onOpenChange(false);
            },
          },
        )
      }
    >
      <div className="space-y-4">
        {preview.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : preview.data ? (
          <div className="rounded-lg border border-line bg-canvas p-4">
            <p className="text-sm text-ink-2">{preview.data.policy}</p>
            {preview.data.allowed && (
              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-sm text-ink">Refund</span>
                <span className="text-card font-semibold tabular text-ink">{money(preview.data.refundAmount)}</span>
              </div>
            )}
          </div>
        ) : (
          <FormError>{errorMessage(preview.error)}</FormError>
        )}
        {preview.data?.allowed && (
          <div>
            <Label htmlFor="cancel-reason" optional>
              {asAdmin ? 'Reason (shown to the customer)' : 'Reason'}
            </Label>
            <Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} className="min-h-20" placeholder={asAdmin ? 'e.g. Space closed for maintenance' : 'e.g. Plans changed'} />
          </div>
        )}
        <FormError>{cancel.isError ? errorMessage(cancel.error) : null}</FormError>
      </div>
    </ConfirmDialog>
  );
}
