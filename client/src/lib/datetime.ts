import { addHours, format, isValid, parse, startOfHour } from 'date-fns';

/** Values for <input type="date"> and <input type="time"> (browser local time). */
export const toDateInput = (d: Date) => format(d, 'yyyy-MM-dd');
export const toTimeInput = (d: Date) => format(d, 'HH:mm');

export function combine(date: string, time: string): Date | null {
  if (!date || !time) return null;
  const v = parse(`${date} ${time}`, 'yyyy-MM-dd HH:mm', new Date());
  return isValid(v) ? v : null;
}

/** Sensible default: the next full hour, for two hours. */
export function defaultInterval(now = new Date()) {
  const start = addHours(startOfHour(now), 1);
  return { start, end: addHours(start, 2) };
}

export interface IntervalFields {
  arrivalDate: string;
  arrivalTime: string;
  departureDate: string;
  departureTime: string;
}

export function fieldsFrom(start: Date, end: Date): IntervalFields {
  return { arrivalDate: toDateInput(start), arrivalTime: toTimeInput(start), departureDate: toDateInput(end), departureTime: toTimeInput(end) };
}

/** Client-side pre-check mirroring the server's rules; the server remains authoritative. */
export function validateIntervalFields(f: IntervalFields): { start: Date; end: Date } | { errors: Partial<Record<keyof IntervalFields, string>> } {
  const start = combine(f.arrivalDate, f.arrivalTime);
  const end = combine(f.departureDate, f.departureTime);
  const errors: Partial<Record<keyof IntervalFields, string>> = {};
  if (!start) errors.arrivalDate = 'Choose an arrival date and time.';
  if (!end) errors.departureDate = 'Choose a departure date and time.';
  if (start && start.getTime() < Date.now() - 5 * 60_000) errors.arrivalTime = 'Arrival can’t be in the past.';
  if (start && end && end <= start) errors.departureTime = 'Departure must be after arrival.';
  else if (start && end && end.getTime() - start.getTime() < 30 * 60_000) errors.departureTime = 'Minimum stay is 30 minutes.';
  if (Object.keys(errors).length || !start || !end) return { errors };
  return { start, end };
}
