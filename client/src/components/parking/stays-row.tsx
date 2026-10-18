import { Link } from 'react-router';
import type { Booking } from '@/api/types';
import { dateShort, duration, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TopCar } from '@/art/topdown';
import { colorHex } from '@/art/vehicle-spec';

/**
 * Your past stays as a row of painted bays, newest on the left. Each completed stay is
 * your car parked in the bay you used; cancelled or expired bookings leave the bay empty.
 */
export function StaysRow({ stays }: { stays: Booking[] }) {
  if (stays.length === 0) return <EmptyRow />;
  return (
    <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
      <ol className="flex w-max rounded-[var(--radius-2xl)] bg-[#2A2D35] px-3 pt-3" aria-label="Your past stays, newest first">
        {stays.map((b, i) => {
          const done = b.status === 'COMPLETED' || b.status === 'CHECKED_IN';
          return (
            <li key={b.reference}>
              <Link
                to={`/dashboard/bookings/${b.reference}`}
                className="group flex w-[76px] flex-col items-center focus-visible:outline-none"
                title={`${b.space.code} · ${dateShort(b.startAt)} · ${duration(b.startAt, b.endAt)}${done ? ` · ${money(b.totalAmount)}` : ''}`}
              >
                <span className={cn('relative flex h-[96px] w-full items-center justify-center border-x-2 border-t-2 border-[#F4EFE6]/60 transition-colors group-hover:bg-[#C8E35A]/20 group-focus-visible:bg-[#C8E35A]/30', i > 0 && 'border-l-0')}>
                  {done ? (
                    <TopCar color={colorHex(b.vehicle.color)} className="h-[62px] transition-transform duration-300 group-hover:-translate-y-1.5" />
                  ) : (
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#F4EFE6]/45">{b.status === 'CANCELLED' ? 'Called off' : 'No-show'}</span>
                  )}
                  <span className="absolute bottom-1 font-mono text-[10px] font-semibold text-[#F4EFE6]/70">{b.space.code}</span>
                </span>
                <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F4EFE6]/80">{dateShort(b.startAt).replace(/^\w+, /, '')}</span>
                <span className="mb-2.5 text-[11px] text-[#F4EFE6]/50">{duration(b.startAt, b.endAt)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** No stays yet: a row of empty bays, one traffic cone, and a pigeon that has the place to itself. */
function EmptyRow() {
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-[#2A2D35] px-3 pb-10 pt-3">
      <div className="flex" aria-hidden>
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className={cn('relative flex h-[96px] w-[76px] shrink-0 items-center justify-center border-x-2 border-t-2 border-[#F4EFE6]/40', i > 0 && 'border-l-0')}>
            {i === 2 && (
              <svg viewBox="0 0 30 34" className="w-7">
                <path d="M11 2 L19 2 L26 28 L4 28 Z" fill="#FF6B4A" />
                <path d="M9 11 L21 11 L22.5 17 L7.5 17 Z" fill="#F4EFE6" />
                <rect x="1" y="27" width="28" height="5" rx="2" fill="#FF6B4A" />
              </svg>
            )}
            {i === 5 && (
              <svg viewBox="0 0 30 24" className="sp-honk w-7">
                <ellipse cx="14" cy="14" rx="10" ry="7" fill="#B9BCC6" />
                <circle cx="22" cy="8" r="5" fill="#8C8F98" />
                <path d="M26 8 L30 9 L26 10 Z" fill="#E9B949" />
                <circle cx="23" cy="7" r="1" fill="#16181D" />
                <path d="M12 21 L12 24 M16 21 L16 24" stroke="#E9B949" strokeWidth="1.5" />
              </svg>
            )}
          </span>
        ))}
      </div>
      <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center font-mono text-[11px] uppercase tracking-[0.16em] text-[#F4EFE6]/70">Your first stay parks here</p>
    </div>
  );
}
