import { differenceInMinutes, format, isSameDay, isToday, isTomorrow } from 'date-fns';

const CURRENCY = 'BDT';
const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: CURRENCY,
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const compactFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: CURRENCY,
  currencyDisplay: 'narrowSymbol',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Formats a DECIMAL string from the API ("210.00") as currency. */
export const money = (v: string | number | null | undefined) => currencyFmt.format(Number(v ?? 0));
export const moneyCompact = (v: string | number) => compactFmt.format(Number(v));
/** Whole-taka form for rates, e.g. "৳80". */
export const rate = (v: string | number) => {
  const n = Number(v);
  return Number.isInteger(n) ? `৳${n.toLocaleString('en-US')}` : money(n);
};
export const number = (v: number) => v.toLocaleString('en-US');

const d = (v: string | Date) => (typeof v === 'string' ? new Date(v) : v);

export const dateShort = (v: string | Date) => format(d(v), 'EEE, d MMM');
export const dateLong = (v: string | Date) => format(d(v), 'EEEE, d MMMM yyyy');
export const dateNumeric = (v: string | Date) => format(d(v), 'd MMM yyyy');
export const time = (v: string | Date) => format(d(v), 'h:mm a');
export const dateTime = (v: string | Date) => format(d(v), "d MMM yyyy, h:mm a");

export function relativeDay(v: string | Date) {
  const x = d(v);
  if (isToday(x)) return 'Today';
  if (isTomorrow(x)) return 'Tomorrow';
  return dateShort(x);
}

/** "Thu, 15 Oct · 9:00 AM – 1:30 PM" or across days "15 Oct, 9:00 AM → 17 Oct, 6:00 AM". */
export function interval(start: string | Date, end: string | Date) {
  const s = d(start);
  const e = d(end);
  if (isSameDay(s, e)) return `${relativeDay(s)} · ${time(s)} – ${time(e)}`;
  return `${format(s, 'd MMM, h:mm a')} → ${format(e, 'd MMM, h:mm a')}`;
}

export function duration(start: string | Date, end: string | Date) {
  const mins = differenceInMinutes(d(end), d(start));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const parts = [days && `${days}d`, hours && `${hours}h`, m && `${m}m`].filter(Boolean);
  return parts.join(' ') || '0m';
}

/** "07:00" → "7:00 AM" */
export function clock(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function hours(lot: { is24Hours: boolean; opensAt: string | null; closesAt: string | null }) {
  if (lot.is24Hours || !lot.opensAt || !lot.closesAt) return 'Open 24 hours';
  return `${clock(lot.opensAt)} – ${clock(lot.closesAt)}`;
}

export const initials = (first?: string, last?: string) => `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || 'SP';

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
