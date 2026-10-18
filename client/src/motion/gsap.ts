import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { useGSAP } from '@gsap/react';

/**
 * Single registration point for GSAP. Components import from here so plugins are
 * registered once, and every timeline is created through `useGSAP`, which reverts
 * animations and kills ScrollTriggers automatically on unmount.
 */
gsap.registerPlugin(ScrollTrigger, MotionPathPlugin, useGSAP);
gsap.defaults({ ease: 'power3.out', duration: 0.8 });

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Media query used with gsap.matchMedia(): full motion only when the user allows it. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';

export { gsap, ScrollTrigger, useGSAP };
