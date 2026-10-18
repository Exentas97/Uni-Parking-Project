import { useRef, useState } from 'react';
import { DotLottieReact, type DotLottie } from '@lottiefiles/dotlottie-react';
import { cn } from '@/lib/utils';
import { gsap, MOTION_OK, useGSAP } from '@/motion/gsap';
import { ACCENT, display } from './noir';

/**
 * The story, told in vector animation. Five scenes from LottieFiles (free animations,
 * Lottie Simple License) on one pinned stage; scrolling scrubs each animation frame by
 * frame and moves to the next scene. One short line per scene, that's it.
 */
const CDN = 'https://assets-v2.lottiefiles.com/a/';
const SCENES = [
  { src: `${CDN}7ff66f30-1161-11ee-9356-6b63070a0965/BshNrkbdQX.lottie`, time: '6:40 pm', line: 'Late. Hungry. Gulshan.' },
  { src: `${CDN}ab975034-1164-11ee-8181-5fef27431bb5/mq1SYMKwho.lottie`, time: '6:41 pm', line: 'Tap. B-04 is yours.' },
  { src: `${CDN}39faafc6-5000-4fcc-8686-105dc5d4fbab/26jm6tWhzK.lottie`, time: '6:42 pm', line: 'Ticket? On your phone.' },
  { src: `${CDN}dea3467d-e583-4b60-91ff-75b6d588b48e/rqMBCNT99D.lottie`, time: '6:58 pm', line: 'Barrier? Already open.' },
  { src: `${CDN}f1f3c16e-c14c-41f7-894d-6e2a879f5d28/2ibq8ttkNk.lottie`, time: '6:59 pm', line: 'Parked. Zero laps.' },
];

export function Story() {
  const root = useRef<HTMLElement>(null);
  const players = useRef<(DotLottie | null)[]>([]);
  const [scene, setScene] = useState(0);
  const [pinned, setPinned] = useState(false);

  const scrub = (i: number, t: number) => {
    const p = players.current[i];
    if (!p || !p.isLoaded) return;
    p.setFrame(Math.max(0, Math.min(p.totalFrames - 1, t * (p.totalFrames - 1))));
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        setPinned(true);
        gsap.timeline({
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: `+=${SCENES.length * 90}%`,
            pin: true,
            scrub: true,
            onUpdate: (self) => {
              const x = self.progress * SCENES.length;
              const i = Math.min(SCENES.length - 1, Math.floor(x));
              setScene(i);
              scrub(i, Math.min(1, x - i));
            },
          },
        });
        return () => setPinned(false);
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-label="How it goes, in five scenes" className="relative flex h-[100svh] items-center overflow-hidden px-5 sm:px-8">
      <div className="grid w-full items-center gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        {/* caption */}
        <div className="relative order-2 min-h-[9rem] lg:order-1 lg:min-h-[18rem]">
          {SCENES.map((s, i) => (
            <div key={s.src} aria-hidden={i !== scene} className={cn('absolute inset-x-0 bottom-0 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2', i === scene ? 'opacity-100' : i < scene ? '-translate-y-6 opacity-0 lg:-translate-y-[calc(50%+24px)]' : 'translate-y-6 opacity-0 lg:-translate-y-[calc(50%-24px)]')}>
              <p className="font-mono text-[12px] uppercase tracking-[0.2em]" style={{ color: ACCENT }}>{s.time}</p>
              <p className={cn('mt-3 text-[clamp(3rem,7vw,7.5rem)] text-white', display)}>{s.line}</p>
            </div>
          ))}
        </div>
        {/* stage */}
        <div className="relative order-1 aspect-[4/3] w-full overflow-hidden rounded-[32px] bg-[#F3F1EC] lg:order-2">
          {SCENES.map((s, i) => (
            <div key={s.src} className={cn('absolute inset-0 p-6 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:p-10', i === scene ? 'scale-100 opacity-100' : 'scale-95 opacity-0')}>
              <DotLottieReact
                src={s.src}
                autoplay={!pinned}
                loop={!pinned}
                dotLottieRefCallback={(p) => {
                  players.current[i] = p;
                }}
                className="h-full w-full"
              />
            </div>
          ))}
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-1.5">
            {SCENES.map((s, i) => (
              <span key={s.src} className={cn('h-1.5 rounded-full transition-all duration-500', i === scene ? 'w-8 bg-[#0E0F12]' : 'w-1.5 bg-[#0E0F12]/25')} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
