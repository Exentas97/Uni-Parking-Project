import { useMemo, useRef } from 'react';
import { useFacility } from '@/api/queries';
import { defaultInterval } from '@/lib/datetime';
import { gsap, MOTION_OK, useGSAP } from '@/motion/gsap';
import { HeroNoir } from './home/HeroNoir';
import { Manifesto } from './home/Manifesto';
import { Building } from './home/Building';
import { Story } from './home/Story';
import { Gate } from './home/Gate';
import { Finale, Rules } from './home/Finale';

/**
 * Home: the opening (loader + WebGL hero), then six chapters in graphite: why, the
 * building (live per zone), how it works, the ticket at the gate, the rules, your turn.
 */
export default function Home() {
  const root = useRef<HTMLDivElement>(null);
  const when = useMemo(() => defaultInterval(), []);
  const startAt = when.start.toISOString();
  const endAt = when.end.toISOString();
  const facility = useFacility({ startAt, endAt, vehicleType: 'CAR' });
  const suffix = `?startAt=${startAt}&endAt=${endAt}&vehicleType=CAR`;

  // shared entrances for every chapter: titles rise out of a mask, labels and copy follow
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.utils.toArray<HTMLElement>('section:not(:first-child) h2').forEach((h) => {
          gsap.from(h, { yPercent: 30, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 85%' } });
        });
        gsap.utils.toArray<HTMLElement>('section:not(:first-child) > div > div > p, section:not(:first-child) > div > p').forEach((p) => {
          gsap.from(p, { y: 18, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: p, start: 'top 90%' } });
        });
        gsap.utils.toArray<HTMLElement>('.st-panel').forEach((p) => {
          gsap.from(p, { scale: 0.94, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: p, start: 'top 90%' } });
        });
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="overflow-x-clip bg-[#0E0F12] text-white">
      <HeroNoir />
      <Story />
      <Manifesto />
      <Building data={facility.data} suffix={suffix} />
      <Gate />
      <Rules />
      <Finale />
    </div>
  );
}
