import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap, prefersReducedMotion, ScrollTrigger } from './gsap';

/**
 * Site-wide smooth scrolling (Lenis), driven by GSAP's ticker so scroll-scrubbed timelines
 * and the smoothed scroll position never drift apart. Skipped entirely for reduced motion:
 * the page then scrolls natively.
 */
let lenis: Lenis | null = null;

export function startSmoothScroll() {
  if (lenis || typeof window === 'undefined' || prefersReducedMotion()) return lenis;
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

/** The running Lenis instance, or null (reduced motion / not started). */
export const getLenis = () => lenis;
