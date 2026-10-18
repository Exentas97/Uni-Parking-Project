import { useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { EASE_OUT_EXPO } from '@/motion/reveal';

/**
 * Tick timeline. Each tick is one bucket (an hour, a day…). Buckets with data are blue
 * and scaled to their value; buckets still to come (null) are small grey marks.
 */
export function DotBars({
  values,
  startLabel,
  endLabel,
  label,
  format = (v) => String(v),
  bucketLabel = (i) => `#${i + 1}`,
  className,
}: {
  values: (number | null)[];
  startLabel?: ReactNode;
  endLabel?: ReactNode;
  label: string;
  format?: (v: number) => string;
  bucketLabel?: (i: number) => string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <div className={cn('flex items-center gap-3 text-support tabular text-ink-3', className)}>
      {startLabel && <span className="shrink-0">{startLabel}</span>}
      <div role="img" aria-label={label} className="flex h-9 flex-1 items-center justify-between gap-[3px]">
        {values.map((v, i) => {
          const has = v != null;
          const h = has ? 35 + (v / max) * 65 : 22;
          return (
            <motion.span
              key={i}
              title={`${bucketLabel(i)}: ${has ? format(v) : 'not yet'}`}
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.5, delay: reduce ? 0 : i * 0.015, ease: EASE_OUT_EXPO }}
              style={{ height: `${h}%` }}
              className={cn('block min-w-[2px] max-w-[5px] flex-1 origin-center rounded-full', has ? (v! > 0 ? 'bg-brand' : 'bg-brand/25') : 'bg-ink-3/45')}
            />
          );
        })}
      </div>
      {endLabel && <span className="shrink-0">{endLabel}</span>}
    </div>
  );
}

export interface GaugeSegment {
  label: string;
  value: number;
  color: string;
}

/** Segmented 260° arc with gaps and rounded caps (as in an instrument dial). */
export function Gauge({ segments, children, size = 260, minLabel, maxLabel, label }: { segments: GaugeSegment[]; children?: ReactNode; size?: number; minLabel?: ReactNode; maxLabel?: ReactNode; label: string }) {
  const reduce = useReducedMotion();
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 100;
  const sweep = 260;
  const start = 90 + (360 - sweep) / 2; // gap at the bottom
  const gap = 6; // degrees between segments
  const nonZero = segments.filter((s) => s.value > 0);
  const usable = sweep - gap * Math.max(0, nonZero.length - 1);
  const polar = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [120 + r * Math.cos(a), 120 + r * Math.sin(a)];
  };
  let cursor = start;
  const arcs = nonZero.map((s) => {
    const span = (s.value / total) * usable;
    const a0 = cursor;
    const a1 = cursor + span;
    cursor = a1 + gap;
    const [x0, y0] = polar(a0);
    const [x1, y1] = polar(a1);
    return { ...s, d: `M${x0} ${y0} A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x1} ${y1}` };
  });
  return (
    <div className="relative mx-auto" style={{ width: size, maxWidth: '100%' }}>
      <svg viewBox="0 0 240 230" className="h-auto w-full" role="img" aria-label={label}>
        <circle cx="120" cy="120" r="78" fill="#f6f7f9" />
        {arcs.map((a, i) => (
          <motion.path
            key={a.label}
            d={a.d}
            fill="none"
            stroke={a.color}
            strokeWidth="13"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, delay: reduce ? 0 : 0.15 + i * 0.12, ease: EASE_OUT_EXPO }}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center text-center">{children}</div>
      {(minLabel || maxLabel) && (
        <div className="absolute inset-x-[12%] bottom-[2%] flex justify-between text-support tabular text-ink-3">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Column chart in the "soft column + solid cap" style. One series, one axis,
 * hover/focus tooltips; null values render as an empty slot (no data yet).
 */
export function CapBars({
  data,
  max = 100,
  ticks = [0, 20, 40, 60, 80, 100],
  formatTick = (v) => `${v}%`,
  formatValue = (v) => `${v}%`,
  height = 300,
  label,
}: {
  data: { label: string; value: number | null }[];
  max?: number;
  ticks?: number[];
  formatTick?: (v: number) => string;
  formatValue?: (v: number) => string;
  height?: number;
  label: string;
}) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000;
  const H = height;
  const left = 64;
  const bottom = 36;
  const top = 12;
  const plotH = H - bottom - top;
  const slot = (W - left) / data.length;
  const barW = Math.min(64, slot * 0.72);
  const y = (v: number) => top + plotH - (Math.min(v, max) / max) * plotH;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
        <defs>
          <linearGradient id={`${id}-col`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c9d8fb" />
            <stop offset="100%" stopColor="#c9d8fb" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="#eceef2" strokeWidth="1.5" />
            <text x={0} y={y(t) + 5} fontSize="17" fill="#9aa0ab" fontFamily="inherit">
              {formatTick(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + slot * i + slot / 2;
          const v = d.value;
          const active = hover === i;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={cx - slot / 2} y={top} width={slot} height={plotH} fill="transparent" />
              {v != null && (
                <>
                  <motion.rect
                    x={cx - barW / 2}
                    width={barW}
                    rx="3"
                    fill={`url(#${id}-col)`}
                    opacity={hover == null || active ? 1 : 0.55}
                    initial={reduce ? false : { y: top + plotH, height: 0 }}
                    animate={{ y: y(v) + 6, height: Math.max(0, top + plotH - y(v) - 6) }}
                    transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.04, ease: EASE_OUT_EXPO }}
                  />
                  <motion.rect
                    x={cx - barW / 2}
                    width={barW}
                    height="5"
                    rx="2.5"
                    fill="#2f62f0"
                    initial={reduce ? false : { y: top + plotH }}
                    animate={{ y: y(v) - 2 }}
                    transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.04, ease: EASE_OUT_EXPO }}
                  />
                </>
              )}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="17" fill={active ? '#15171c' : '#9aa0ab'} fontFamily="inherit">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-surface px-3 py-2 text-support shadow-pop"
          style={{ left: `${((left + slot * hover + slot / 2) / W) * 100}%`, top: `${((data[hover]!.value != null ? y(data[hover]!.value!) : top + plotH) / H) * 100}%` }}
        >
          <p className="text-meta text-ink-2">{data[hover]!.label}</p>
          <p className="font-semibold tabular text-ink">{data[hover]!.value != null ? formatValue(data[hover]!.value!) : 'No data yet'}</p>
        </div>
      )}
      {/* Accessible table view of the same data */}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.value != null ? formatValue(d.value) : 'No data'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Light grey info tile (label above, value below) as used in the dashboard header. */
export function InfoTile({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-[var(--radius-xl)] bg-white/70 px-5 py-4 ring-1 ring-white/80 backdrop-blur', className)}>
      <p className="text-support text-ink-2">{label}</p>
      <p className="mt-2.5 truncate text-[1.125rem] font-medium tracking-[-0.02em] text-ink">{value}</p>
    </div>
  );
}

/** Pill tabs (Today / This Week / This Month). */
export function PeriodTabs<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: { value: V; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex items-center gap-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn('relative h-11 rounded-full px-5 text-[0.9375rem] transition-colors duration-[var(--dur-fast)]', on ? 'text-ink' : 'text-ink-2 hover:text-ink')}
          >
            {on && <motion.span layoutId={`tabs-${label}`} className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgb(21_23_28/0.06)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Signed change pill: +12 / −3 in green or red. Only render when a real comparison exists. */
export function Delta({ value, suffix = '' }: { value: number; suffix?: string }) {
  if (!Number.isFinite(value) || value === 0) return <span className="text-ink-3">(±0{suffix})</span>;
  const up = value > 0;
  return (
    <span className={cn('tabular', up ? 'text-success-ink' : 'text-danger-ink')}>
      ({up ? '+' : '−'}
      {Math.abs(value).toLocaleString('en-US')}
      {suffix})
    </span>
  );
}
