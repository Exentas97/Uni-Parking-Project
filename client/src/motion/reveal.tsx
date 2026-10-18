import { Children, useEffect, useRef, useState, type ElementType, type ReactNode } from 'react';
import { animate, motion, useInView, useReducedMotion, type Variants } from 'motion/react';
import { cn } from '@/lib/utils';

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * Fades and lifts content into place the first time it enters the viewport.
 * Content is always rendered (never hidden from assistive tech) and reduced-motion
 * users see it immediately.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 18,
  as = 'div',
  amount = 0.25,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  as?: 'div' | 'section' | 'li' | 'article' | 'header' | 'span';
  amount?: number;
}) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.7, delay, ease: EASE_OUT_EXPO }}
    >
      {children}
    </Comp>
  );
}

const groupVariants: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT_EXPO } },
};

/** Staggers each direct child into view in sequence. */
export function Stagger({ children, className, as = 'div', amount = 0.2 }: { children: ReactNode; className?: string; as?: 'div' | 'ul' | 'ol'; amount?: number }) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp className={className} variants={groupVariants} initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true, amount }}>
      {Children.map(children, (child) => child)}
    </Comp>
  );
}

export function StaggerItem({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'li' | 'article' }) {
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp className={className} variants={itemVariants}>
      {children}
    </Comp>
  );
}

/**
 * Editorial headline reveal: each word rises out of a clipping mask.
 * The full sentence stays in the DOM as plain text for screen readers.
 */
export function SplitReveal({ text, className, as: As = 'h2', delay = 0, immediate = false }: { text: string; className?: string; as?: ElementType; delay?: number; immediate?: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const show = immediate || inView;
  const words = text.split(' ');
  return (
    <As ref={ref} className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span
            className="inline-block will-change-transform"
            initial={reduce ? false : { y: '110%' }}
            animate={show || reduce ? { y: '0%' } : undefined}
            transition={{ duration: 0.9, delay: delay + i * 0.06, ease: EASE_OUT_EXPO }}
          >
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </As>
  );
}

/** Counts up to a real value once it scrolls into view (formatting supplied by the caller). */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-US'), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(() => (reduce ? value : 0));
  useEffect(() => {
    if (!inView) return;
    if (reduce) return setDisplay(value);
    const controls = animate(0, value, { duration: 1.1, ease: EASE_OUT_EXPO, onUpdate: setDisplay });
    return () => controls.stop();
  }, [inView, value, reduce]);
  return (
    <span ref={ref} className={cn('tabular', className)}>
      {/* Screen readers get the final value, not intermediate frames. */}
      <span aria-hidden>{format(display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
