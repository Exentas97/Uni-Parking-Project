import { useEffect, useMemo, useState } from 'react';

/**
 * Seconds remaining until `target`, corrected for clock drift using the server's time.
 * Display only — the server decides when a hold or payment window has actually expired.
 */
export function useCountdown(target?: string, serverTime?: string) {
  const offset = useMemo(() => (serverTime ? new Date(serverTime).getTime() - Date.now() : 0), [serverTime]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const secs = Math.max(0, Math.floor((new Date(target).getTime() - (now + offset)) / 1000));
  return { secs, label: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, expired: secs === 0 };
}
