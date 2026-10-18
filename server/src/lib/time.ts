import { env } from '../config/env.js';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** Returns the wall-clock date (YYYY-MM-DD) and time (HH:MM) of an instant in the app timezone. */
export function localParts(date: Date, timeZone = env.APP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** Offset (ms) of a timezone from UTC at a given instant. */
function tzOffsetMs(instant: number, timeZone: string) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(instant));
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(instant / 1000) * 1000;
}

/** Converts a wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in the app timezone to an instant. */
export function zonedDateTime(date: string, time: string, timeZone = env.APP_TIMEZONE) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - tzOffsetMs(guess, timeZone);
  // Second pass corrects for DST transitions between the guess and the result.
  return new Date(guess - tzOffsetMs(first, timeZone));
}

export const durationMinutes =(start: Date, end: Date) => Math.round((end.getTime() - start.getTime()) / MINUTE);
