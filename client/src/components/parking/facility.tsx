import type { ReactNode } from 'react';
import { Accessibility, Cctv, Droplets, Lightbulb, PlugZap, ShieldCheck, Sparkles, Toilet, Warehouse } from 'lucide-react';
import type { Facility } from '@/api/types';
import { cn } from '@/lib/utils';

const ICONS: Record<string, ReactNode> = {
  cctv: <Cctv />,
  covered: <Warehouse />,
  ev_charging: <PlugZap />,
  accessible: <Accessibility />,
  security: <ShieldCheck />,
  restrooms: <Toilet />,
  car_wash: <Droplets />,
  well_lit: <Lightbulb />,
};

export const facilityIcon = (code: string) => ICONS[code] ?? <Sparkles />;

export function FacilityList({ facilities, max, className }: { facilities: Facility[]; max?: number; className?: string }) {
  const shown = max ? facilities.slice(0, max) : facilities;
  const rest = facilities.length - shown.length;
  return (
    <ul className={cn('flex flex-wrap gap-x-3.5 gap-y-1.5 text-support text-ink-2', className)}>
      {shown.map((f) => (
        <li key={f.code} className="flex items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:text-ink-3">
          {facilityIcon(f.code)}
          {f.name}
        </li>
      ))}
      {rest > 0 && <li className="text-ink-3">+{rest} more</li>}
    </ul>
  );
}
