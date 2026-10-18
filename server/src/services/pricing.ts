import type { PricingRuleType } from '../generated/prisma/enums.js';
import { prisma, type Tx } from '../lib/prisma.js';
import { fromCents, roundCents, toCents } from '../lib/money.js';
import { durationMinutes } from '../lib/time.js';

/**
 * Authoritative price calculation. The browser only ever displays the result.
 *
 *   billable hours = ceil(duration / 60 min), minimum 1
 *   base           = hours × hourly rate, capped per 24-hour block by DAILY_CAP
 *   discount       = base × LONG_STAY_DISCOUNT % once hours ≥ rule.minHours (best matching rule)
 *   fee            = SERVICE_FEE flat amount(s)
 *   total          = base − discount + fee
 *
 * Lot-specific rules replace global rules of the same type.
 */

export interface RuleInput {
  ruleType: PricingRuleType;
  value: { toString(): string } | string | number;
  minHours: number | null;
  lotId: number | null;
  name: string;
}

export interface Quote {
  billableHours: number;
  durationMinutes: number;
  hourlyRate: string;
  baseAmount: string;
  discountAmount: string;
  feeAmount: string;
  totalAmount: string;
  lines: { label: string; amount: string; kind: 'base' | 'discount' | 'fee' }[];
}

export const OVERSTAY_GRACE_MINUTES = 15;
const DEFAULT_OVERSTAY_MULTIPLIER = 1.5;

/** Keeps lot-specific rules where they exist, otherwise falls back to global rules (per type). */
export function effectiveRules(rules: RuleInput[]): RuleInput[] {
  const byType = new Map<PricingRuleType, RuleInput[]>();
  for (const r of rules) byType.set(r.ruleType, [...(byType.get(r.ruleType) ?? []), r]);
  const out: RuleInput[] = [];
  for (const list of byType.values()) {
    const lotSpecific = list.filter((r) => r.lotId != null);
    out.push(...(lotSpecific.length ? lotSpecific : list));
  }
  return out;
}

export function billableHoursFor(start: Date, end: Date) {
  return Math.max(1, Math.ceil(durationMinutes(start, end) / 60));
}

export function calculateQuote(input: { startAt: Date; endAt: Date; hourlyRate: RuleInput['value']; rules: RuleInput[] }): Quote {
  const rules = effectiveRules(input.rules);
  const rate = toCents(input.hourlyRate);
  const hours = billableHoursFor(input.startAt, input.endAt);
  const lines: Quote['lines'] = [];

  const capRule = rules.find((r) => r.ruleType === 'DAILY_CAP');
  const cap = capRule ? toCents(capRule.value) : null;
  let base: number;
  if (cap != null && cap < rate * 24) {
    const days = Math.floor(hours / 24);
    const rest = hours % 24;
    base = days * cap + Math.min(rest * rate, cap);
  } else {
    base = hours * rate;
  }
  lines.push({
    label: `${hours} hour${hours === 1 ? '' : 's'} × ${fromCents(rate)}${base < hours * rate ? ' (daily cap applied)' : ''}`,
    amount: fromCents(base),
    kind: 'base',
  });

  const discountRule = rules
    .filter((r) => r.ruleType === 'LONG_STAY_DISCOUNT' && hours >= (r.minHours ?? 0))
    .sort((a, b) => (b.minHours ?? 0) - (a.minHours ?? 0))[0];
  const discount = discountRule ? roundCents((base * toCents(discountRule.value)) / 10000) : 0;
  if (discount > 0 && discountRule) lines.push({ label: discountRule.name, amount: fromCents(-discount), kind: 'discount' });

  let fee = 0;
  for (const r of rules.filter((x) => x.ruleType === 'SERVICE_FEE')) {
    const amount = toCents(r.value);
    if (amount > 0) {
      fee += amount;
      lines.push({ label: r.name, amount: fromCents(amount), kind: 'fee' });
    }
  }

  return {
    billableHours: hours,
    durationMinutes: durationMinutes(input.startAt, input.endAt),
    hourlyRate: fromCents(rate),
    baseAmount: fromCents(base),
    discountAmount: fromCents(discount),
    feeAmount: fromCents(fee),
    totalAmount: fromCents(base - discount + fee),
    lines,
  };
}

/** Charge for time parked beyond the booking end, after a grace period. */
export function calculateOverstay(input: { endAt: Date; exitAt: Date; hourlyRate: RuleInput['value']; rules: RuleInput[] }) {
  const over = durationMinutes(input.endAt, input.exitAt);
  if (over <= OVERSTAY_GRACE_MINUTES) return { overstayMinutes: Math.max(0, over), charge: '0.00', multiplier: 0 };
  const rule = effectiveRules(input.rules).find((r) => r.ruleType === 'OVERSTAY_MULTIPLIER');
  const multiplier = rule ? Number(rule.value.toString()) : DEFAULT_OVERSTAY_MULTIPLIER;
  const hours = Math.ceil(over / 60);
  const charge = roundCents(hours * toCents(input.hourlyRate) * multiplier);
  return { overstayMinutes: over, charge: fromCents(charge), multiplier };
}

export async function loadRulesForLot(lotId: number, tx: Tx | typeof prisma = prisma): Promise<RuleInput[]> {
  return tx.pricingRule.findMany({
    where: { isActive: true, OR: [{ lotId }, { lotId: null }] },
    select: { ruleType: true, value: true, minHours: true, lotId: true, name: true },
  });
}
