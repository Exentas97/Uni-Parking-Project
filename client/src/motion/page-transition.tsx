import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { EASE_OUT_EXPO } from './reveal';

/**
 * Route transition: the incoming page slides up and fades in over ~0.3s. There is no exit
 * animation and no overlay, so navigation is never delayed. After a forward navigation,
 * focus moves to the page's main heading so keyboard and screen-reader users land on the
 * new content; back/forward keeps the browser's own behaviour.
 */
export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const reduce = useReducedMotion();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (navType === 'POP') return;
    const t = setTimeout(() => {
      const target = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main');
      if (!target) return;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [pathname, navType]);

  return (
    <motion.div
      key={pathname}
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.div>
  );
}
