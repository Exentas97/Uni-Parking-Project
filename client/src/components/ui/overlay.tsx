import { useState, type ReactNode } from 'react';
import { Dialog as D, DropdownMenu as M } from 'radix-ui';
import { TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

// ───────── Dialog ─────────

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

export function Dialog({ open, onOpenChange, title, description, children, footer, size = 'md' }: DialogProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <D.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line bg-surface shadow-dialog data-[state=open]:animate-pop',
            size === 'sm' && 'max-w-md',
            size === 'md' && 'max-w-lg',
            size === 'lg' && 'max-w-2xl',
          )}
        >
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
            <div>
              <D.Title className="text-heading font-semibold text-ink">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-sm text-ink-2">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</D.Description>
              )}
            </div>
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mr-2 -mt-1">
                <X />
              </Button>
            </D.Close>
          </div>
          {children && <div className="overflow-y-auto px-6 py-4">{children}</div>}
          {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  confirmDisabled?: boolean;
}

export function ConfirmDialog({ open, onOpenChange, title, description, children, confirmLabel, cancelLabel = 'Keep it', tone = 'danger', loading, onConfirm, confirmDisabled }: ConfirmProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={
        <span className="flex items-center gap-2.5">
          {tone === 'danger' && (
            <span className="flex size-8 items-center justify-center rounded-full bg-danger-subtle text-danger-ink">
              <TriangleAlert className="size-4" />
            </span>
          )}
          {title}
        </span>
      }
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

// ───────── Sheet (side drawer) ─────────

export function Sheet({ open, onOpenChange, title, children, footer, side = 'right', className }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; children: ReactNode; footer?: ReactNode; side?: 'left' | 'right'; className?: string }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/40 data-[state=open]:animate-in" />
        <D.Content
          className={cn(
            'fixed inset-y-0 z-50 flex w-[min(400px,calc(100vw-2.5rem))] flex-col border-line bg-surface shadow-dialog',
            side === 'right' ? 'right-0 border-l data-[state=open]:animate-sheet' : 'left-0 border-r data-[state=open]:animate-sheet-left',
            className,
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
            <D.Title className="text-card font-semibold text-ink">{title}</D.Title>
            <D.Description className="sr-only">{typeof title === 'string' ? title : 'Panel'}</D.Description>
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <X />
              </Button>
            </D.Close>
          </div>
          <div className="flex-1 overflow-y-auto">{children}</div>
          {footer && <div className="flex gap-2 border-t border-line p-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

// ───────── Dropdown menu ─────────

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;

export function MenuContent({ children, align = 'end', className }: { children: ReactNode; align?: 'start' | 'end' | 'center'; className?: string }) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={6} className={cn('z-50 min-w-48 rounded-lg border border-line bg-surface p-1 shadow-pop animate-pop', className)}>
        {children}
      </M.Content>
    </M.Portal>
  );
}

export function MenuItem({ children, onSelect, icon, tone, asChild }: { children: ReactNode; onSelect?: () => void; icon?: ReactNode; tone?: 'danger'; asChild?: boolean }) {
  return (
    <M.Item
      onSelect={onSelect}
      asChild={asChild}
      className={cn(
        'flex h-9 cursor-default select-none items-center gap-2.5 rounded-md px-2.5 text-sm outline-none data-[highlighted]:bg-subtle [&_svg]:size-4 [&_svg]:text-ink-3',
        tone === 'danger' ? 'text-danger-ink [&_svg]:text-danger-ink' : 'text-ink',
      )}
    >
      {asChild ? (
        children
      ) : (
        <span className="flex w-full items-center gap-2.5">
          {icon}
          {children}
        </span>
      )}
    </M.Item>
  );
}

export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => <M.Label className="px-2.5 py-2 text-meta text-ink-2">{children}</M.Label>;

/** Small hook for dialogs that carry a record (e.g. "edit this vehicle"). */
export function useDialogState<T>() {
  const [item, setItem] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  return {
    item,
    open,
    show: (value: T) => {
      setItem(value);
      setOpen(true);
    },
    setOpen,
  };
}
