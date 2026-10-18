import { useSyncExternalStore } from 'react';
import type { BodyStyle, CarSpec } from './vehicles';

/**
 * The car the visitor picked on the home page. It stars in the story and is reused on the
 * Book page and the booking confirmation until they register a real vehicle. Stored in
 * localStorage (a per-browser preference only); falls back to the lime sedan.
 */
const KEY = 'sp-my-car';
export const DEFAULT_CAR: CarSpec = { body: 'sedan', color: '#C8E35A' };
export const CAR_BODIES: { body: BodyStyle; label: string }[] = [
  { body: 'sedan', label: 'Sedan' },
  { body: 'hatch', label: 'Hatchback' },
  { body: 'suv', label: 'SUV' },
  { body: 'coupe', label: 'Coupé' },
  { body: 'pickup', label: 'Pickup' },
];
export const CAR_COLORS = [
  { color: '#C8E35A', label: 'Lime' },
  { color: '#FF6B4A', label: 'Coral' },
  { color: '#5B8DEF', label: 'Blue' },
  { color: '#E9B949', label: 'Sand' },
  { color: '#F4F2EC', label: 'White' },
  { color: '#2B2E35', label: 'Graphite' },
];

const listeners = new Set<() => void>();
let cached: CarSpec | null = null;

function read(): CarSpec {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<CarSpec>) : null;
    cached = v && CAR_BODIES.some((b) => b.body === v.body) && typeof v.color === 'string' ? { body: v.body!, color: v.color } : DEFAULT_CAR;
  } catch {
    cached = DEFAULT_CAR;
  }
  return cached;
}

export function setMyCar(spec: CarSpec) {
  cached = spec;
  try {
    localStorage.setItem(KEY, JSON.stringify(spec));
  } catch {
    /* storage unavailable: keep it for this visit only */
  }
  listeners.forEach((l) => l());
}

export function useMyCar(): CarSpec {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULT_CAR,
  );
}
