import { useMemo, type ReactNode } from 'react';
import { Accessibility, Ban, Bike, Check, Clock, Truck, Zap } from 'lucide-react';
import type { SpaceAvailability, SpaceState, SpaceType } from '@/api/types';
import { SPACE_TYPES } from '@/lib/constants';
import { rate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TopCar } from '@/art/topdown';

const TYPE_ICON: Partial<Record<SpaceType, ReactNode>> = {
  EV_CHARGING: <Zap />,
  ACCESSIBLE: <Accessibility />,
  MOTORCYCLE: <Bike />,
  LARGE: <Truck />,
};

type VisualState = 'available' | 'selected' | 'occupied' | 'held' | 'out' | 'incompatible';

const STATE_TEXT: Record<VisualState, string> = {
  available: 'available',
  selected: 'selected',
  occupied: 'occupied for your times',
  held: 'temporarily held by another driver',
  out: 'out of service',
  incompatible: 'not suitable for your vehicle',
};

function visualState(s: SpaceAvailability, selectedId?: number): VisualState {
  if (s.state === 'OUT_OF_SERVICE') return 'out';
  if (s.state === 'BOOKED') return 'occupied';
  if (s.state === 'HELD') return 'held';
  if (!s.compatible) return 'incompatible';
  if (s.id === selectedId) return 'selected';
  return 'available';
}

const PARKED = ['#5B8DEF', '#FF6B4A', '#E9B949', '#8C8F98', '#F4F2EC', '#3E9B5C', '#2B2E35', '#C9534A'];

/** One painted bay on the asphalt. Top-row bays are entered from below (nose up), bottom-row from above. */
function Bay({ space, state, onSelect, facing, carColor }: { space: SpaceAvailability; state: VisualState; onSelect: (s: SpaceAvailability) => void; facing: 'up' | 'down'; carColor: string }) {
  const selectable = state === 'available' || state === 'selected';
  const typeLabel = SPACE_TYPES[space.spaceType].label;
  const num = space.code.split('-')[1] ?? space.code;
  const parkedColor = PARKED[space.id % PARKED.length]!;
  return (
    <button
      type="button"
      onClick={() => selectable && onSelect(space)}
      aria-disabled={!selectable}
      aria-pressed={state === 'selected'}
      aria-label={`Space ${space.code}, ${typeLabel}, ${STATE_TEXT[state]}${selectable ? `, ${rate(space.hourlyRate)} per hour` : ''}`}
      title={`${space.code} · ${typeLabel} · ${STATE_TEXT[state]}`}
      className={cn(
        'group relative flex h-[92px] min-w-0 items-center justify-center overflow-visible border-x-2 border-[#F4EFE6]/70 transition-colors duration-150 focus-visible:z-10',
        facing === 'up' ? 'border-t-2' : 'border-b-2',
        selectable ? 'cursor-pointer' : 'cursor-not-allowed',
        state === 'available' && 'hover:bg-[#C8E35A]/20',
        state === 'selected' && 'bg-[#C8E35A]/25',
        state === 'out' && 'bg-[repeating-linear-gradient(135deg,#E9B94955_0_7px,transparent_7px_14px)]',
        state === 'incompatible' && 'opacity-40',
      )}
    >
      {/* bay number painted at the aisle end */}
      <span className={cn('absolute left-1/2 -translate-x-1/2 font-mono text-[10px] font-semibold', facing === 'up' ? 'bottom-1' : 'top-1', state === 'selected' ? 'text-[#C8E35A]' : 'text-[#F4EFE6]/60')}>{num}</span>
      {/* what's in the bay */}
      {state === 'occupied' && <TopCar color={parkedColor} className={cn('h-[60px]', facing === 'down' && 'rotate-180')} />}
      {state === 'held' && (
        <span className="relative">
          <TopCar color={parkedColor} className={cn('h-[60px] opacity-40', facing === 'down' && 'rotate-180')} />
          <span className="absolute -right-2 -top-1 flex size-5 items-center justify-center rounded-full bg-[#E9B949] text-[#16181D] [&_svg]:size-3"><Clock /></span>
        </span>
      )}
      {state === 'selected' && (
        // your car drives in from the aisle, turns and settles nose-in
        <span key={space.id} className={cn('relative block', facing === 'up' ? 'sp-park-up' : 'sp-park-down')}>
          <TopCar color={carColor} className="h-[60px]" />
          <span className="absolute -right-2 -top-1 flex size-5 items-center justify-center rounded-full bg-[#C8E35A] text-[#16181D] [&_svg]:size-3"><Check strokeWidth={3} /></span>
        </span>
      )}
      {state === 'out' && <span className="text-[#E9B949] [&_svg]:size-4"><Ban /></span>}
      {(state === 'available' || state === 'incompatible') && TYPE_ICON[space.spaceType] && (
        <span className="text-[#F4EFE6]/70 [&_svg]:size-4">{TYPE_ICON[space.spaceType]}</span>
      )}
      {state === 'available' && !TYPE_ICON[space.spaceType] && <span className="font-display text-[1.1rem] text-[#C8E35A]/0 transition-colors group-hover:text-[#C8E35A]">P</span>}
    </button>
  );
}

/**
 * Illustrated top-down floor plan. Each zone is two rows of painted bays facing a drive
 * aisle. The map is a selection aid only — the server re-validates availability on every
 * hold and booking. `carColor` is your car's paint, used when you pick a bay.
 */
export function SpaceMap({ spaces, selectedId, onSelect, carColor = '#C8E35A' }: { spaces: SpaceAvailability[]; selectedId?: number; onSelect: (s: SpaceAvailability) => void; carColor?: string }) {
  const zones = useMemo(() => {
    const m = new Map<string, SpaceAvailability[]>();
    for (const s of spaces) m.set(s.zone, [...(m.get(s.zone) ?? []), s]);
    return [...m.entries()].map(([zone, list]) => ({ zone, list: list.sort((a, b) => a.position - b.position) }));
  }, [spaces]);

  return (
    <div className="space-y-6">
      {zones.map(({ zone, list }) => {
        const half = Math.ceil(list.length / 2);
        const top = list.slice(0, half);
        const bottom = list.slice(half);
        const cols = Math.max(top.length, bottom.length);
        const grid = { gridTemplateColumns: `repeat(${cols}, minmax(52px, 1fr))` };
        return (
          <section key={zone} aria-label={`Zone ${zone}`}>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="font-display text-[1.25rem] uppercase leading-none text-ink">Zone {zone}</h3>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-2 tabular">{list.filter((s) => s.compatible && s.state === 'AVAILABLE').length} free</span>
            </div>
            <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
              <div className="rounded-[var(--radius-2xl)] bg-[#2A2D35] p-3 sm:p-4" style={{ minWidth: cols * 56 + 32 }}>
                <div className="grid" style={grid}>
                  {top.map((s) => (
                    <Bay key={s.id} space={s} state={visualState(s, selectedId)} onSelect={onSelect} facing="up" carColor={carColor} />
                  ))}
                </div>
                {/* the drive aisle */}
                <div aria-hidden className="relative my-1 h-14">
                  <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#F4EFE6aa_0_22px,transparent_22px_40px)]" />
                  {[0.2, 0.5, 0.8].map((x) => (
                    <span key={x} className="absolute top-1/2 -translate-y-1/2 font-display text-[1rem] text-[#F4EFE6]/40" style={{ left: `${x * 100}%` }}>→</span>
                  ))}
                </div>
                {bottom.length > 0 && (
                  <div className="grid" style={grid}>
                    {bottom.map((s) => (
                      <Bay key={s.id} space={s} state={visualState(s, selectedId)} onSelect={onSelect} facing="down" carColor={carColor} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

const LEGEND: { label: string; swatch: ReactNode }[] = [
  { label: 'Free', swatch: <span className="block size-5 rounded border-2 border-[#C8E35A] bg-[#2A2D35]" /> },
  { label: 'Yours', swatch: <span className="block size-5 rounded bg-[#C8E35A]" /> },
  { label: 'Taken', swatch: <TopCar color="#8C8F98" className="h-5" /> },
  { label: 'Held', swatch: <span className="flex size-5 items-center justify-center rounded-full bg-[#E9B949] text-[#16181D] [&_svg]:size-3"><Clock /></span> },
  { label: 'Out of service', swatch: <span className="block size-5 rounded bg-[repeating-linear-gradient(135deg,#E9B949_0_4px,#2A2D35_4px_8px)]" /> },
];

export function SpaceLegend({ showIncompatible }: { showIncompatible?: boolean }) {
  const items = showIncompatible ? [...LEGEND, { label: 'Not for your vehicle', swatch: <span className="block size-5 rounded bg-[#2A2D35] opacity-40" /> }] : LEGEND;
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-support text-ink-2" aria-label="Map legend">
        {items.map((l) => (
          <li key={l.label} className="flex items-center gap-2">
            {l.swatch}
            {l.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-meta text-ink-2" aria-label="Space types">
        {Object.entries(TYPE_ICON).map(([t, icon]) => (
          <li key={t} className="flex items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:text-ink-3">
            {icon}
            {SPACE_TYPES[t as SpaceType].label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const isSelectable = (s: SpaceAvailability) => s.compatible && (s.state === 'AVAILABLE' || s.state === 'YOUR_HOLD');
export type { SpaceState };
