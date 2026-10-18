import { describe, expect, it } from 'vitest';
import { calculateOverstay, calculateQuote, type RuleInput } from '../src/services/pricing.js';
import { fromCents, toCents } from '../src/lib/money.js';
import { cancellationTerms } from '../src/modules/bookings/bookings.service.js';
import { HOUR, MINUTE } from '../src/lib/time.js';

const t0 = new Date('2026-11-01T08:00:00Z');
const after = (ms: number) => new Date(t0.getTime() + ms);
const rule = (r: Partial<RuleInput> & Pick<RuleInput, 'ruleType' | 'value'>): RuleInput => ({ lotId: null, minHours: null, name: r.ruleType, ...r });

describe('money helpers', () => {
  it('round-trips decimal strings through integer cents', () => {
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('0.07')).toBe(7);
    expect(toCents('-3.20')).toBe(-320);
    expect(fromCents(1250)).toBe('12.50');
    expect(fromCents(-5)).toBe('-0.05');
  });
});

describe('calculateQuote', () => {
  it('bills whole hours, rounding partial hours up, with a 1-hour minimum', () => {
    expect(calculateQuote({ startAt: t0, endAt: after(30 * MINUTE), hourlyRate: '50.00', rules: [] }).billableHours).toBe(1);
    const q = calculateQuote({ startAt: t0, endAt: after(2 * HOUR + MINUTE), hourlyRate: '50.00', rules: [] });
    expect(q.billableHours).toBe(3);
    expect(q.totalAmount).toBe('150.00');
  });

  it('applies the daily cap per 24-hour block', () => {
    const rules = [rule({ ruleType: 'DAILY_CAP', value: '500.00', lotId: 1 })];
    // 30 hours at 50/h: one capped day (500) + 6 hours (300)
    const q = calculateQuote({ startAt: t0, endAt: after(30 * HOUR), hourlyRate: '50.00', rules });
    expect(q.baseAmount).toBe('800.00');
  });

  it('applies the best matching long-stay discount and adds fees', () => {
    const rules = [
      rule({ ruleType: 'LONG_STAY_DISCOUNT', value: '10.00', minHours: 24 }),
      rule({ ruleType: 'LONG_STAY_DISCOUNT', value: '20.00', minHours: 72 }),
      rule({ ruleType: 'SERVICE_FEE', value: '10.00' }),
    ];
    const q = calculateQuote({ startAt: t0, endAt: after(80 * HOUR), hourlyRate: '10.00', rules });
    expect(q.baseAmount).toBe('800.00');
    expect(q.discountAmount).toBe('160.00');
    expect(q.feeAmount).toBe('10.00');
    expect(q.totalAmount).toBe('650.00');
  });

  it('lets lot-specific rules replace global rules of the same type', () => {
    const rules = [rule({ ruleType: 'SERVICE_FEE', value: '10.00' }), rule({ ruleType: 'SERVICE_FEE', value: '0.00', lotId: 7 })];
    expect(calculateQuote({ startAt: t0, endAt: after(HOUR), hourlyRate: '50.00', rules }).totalAmount).toBe('50.00');
  });
});

describe('calculateOverstay', () => {
  it('is free within the 15-minute grace period', () => {
    expect(calculateOverstay({ endAt: t0, exitAt: after(15 * MINUTE), hourlyRate: '50.00', rules: [] }).charge).toBe('0.00');
  });
  it('charges started hours at the multiplied rate after grace', () => {
    const rules = [rule({ ruleType: 'OVERSTAY_MULTIPLIER', value: '2.00' })];
    const o = calculateOverstay({ endAt: t0, exitAt: after(70 * MINUTE), hourlyRate: '50.00', rules });
    expect(o.overstayMinutes).toBe(70);
    expect(o.charge).toBe('200.00'); // 2 started hours × 50 × 2
  });
});

describe('cancellationTerms', () => {
  const now = t0;
  it('refunds in full more than 2 hours before arrival', () => {
    expect(cancellationTerms({ status: 'CONFIRMED', startAt: after(3 * HOUR) }, 10000, 'customer', now)).toMatchObject({ allowed: true, refundCents: 10000 });
  });
  it('refunds half within 2 hours of arrival', () => {
    expect(cancellationTerms({ status: 'CONFIRMED', startAt: after(HOUR) }, 10000, 'customer', now)).toMatchObject({ allowed: true, refundCents: 5000 });
  });
  it('blocks customer cancellation after the start and for completed bookings', () => {
    expect(cancellationTerms({ status: 'CONFIRMED', startAt: after(-HOUR) }, 10000, 'customer', now).allowed).toBe(false);
    expect(cancellationTerms({ status: 'COMPLETED', startAt: after(-HOUR) }, 10000, 'admin', now).allowed).toBe(false);
  });
});
