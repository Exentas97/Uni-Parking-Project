import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarDays } from 'lucide-react';
import { startOfDay, subDays } from 'date-fns';
import { Select } from '@/components/ui/select';

export const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '60', label: 'Last 60 days' },
  { value: '90', label: 'Last 90 days' },
];

/** Date-range preset kept in the URL (?range=30). Ranges end now and start at local midnight. */
export function useRange(defaultDays = '30') {
  const [sp, setSp] = useSearchParams();
  const range = RANGES.some((r) => r.value === sp.get('range')) ? sp.get('range')! : defaultDays;
  const { from, to } = useMemo(() => {
    const now = new Date();
    // Round "now" to the minute so the query key stays stable between renders.
    const end = new Date(Math.ceil(now.getTime() / 60000) * 60000);
    return { from: startOfDay(subDays(end, Number(range) - 1)).toISOString(), to: end.toISOString() };
  }, [range]);
  const setRange = (v: string) => {
    const next = new URLSearchParams(sp);
    next.set('range', v);
    setSp(next, { replace: true });
  };
  return { range, setRange, from, to, label: RANGES.find((r) => r.value === range)!.label };
}

export function RangeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Select size="sm" value={value} onValueChange={onChange} options={RANGES} aria-label="Date range" leading={<CalendarDays />} className="w-44" />;
}
