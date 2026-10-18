/**
 * Money is handled as integer cents in application code and as DECIMAL(10,2) in MySQL.
 * This avoids binary floating-point rounding errors in price calculations.
 */
type DecimalLike = { toString(): string } | string | number;

export function toCents(value: DecimalLike): number {
  const s = typeof value === 'number' ? value.toFixed(2) : value.toString();
  const negative = s.trim().startsWith('-');
  const [whole = '0', frac = ''] = s.replace('-', '').split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return negative ? -cents : cents;
}

/** Formats cents as a DECIMAL string suitable for Prisma ("12.50"). */
export function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Rounds half away from zero to whole cents. */
export const roundCents = (value: number) => Math.sign(value) * Math.round(Math.abs(value));

/** Serializes a DECIMAL column as a fixed two-decimal string ("210.00") for API responses. */
export const money = (value: DecimalLike | null | undefined) => fromCents(toCents(value ?? 0));
