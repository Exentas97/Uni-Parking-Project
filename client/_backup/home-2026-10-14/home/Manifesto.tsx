import ScrollVelocity from '@/components/reactbits/ScrollVelocity';

/** A velocity ticker between chapters (React Bits ScrollVelocity). */
export function Manifesto() {
  return (
    <section aria-label="SmartPark in a few words" className="border-y border-white/[0.06] py-6">
      <ScrollVelocity
        texts={['No circling · No stress · No paper tickets ·', 'Just park · Seven zones · One building ·']}
        velocity={60}
        className="font-display uppercase text-[clamp(2.4rem,6vw,5.5rem)] leading-none tracking-[0.01em] text-white/90 px-6"
      />
    </section>
  );
}
