import { rateLimit } from 'express-rate-limit';
import { isTest } from '../config/env.js';

const message = { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment and try again.' } };

const make = (windowMs: number, limit: number) =>
  rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, message, skip: () => isTest });

export const apiLimiter = make(60_000, 300);
export const authLimiter = make(15 * 60_000, 20);
export const bookingLimiter = make(60_000, 40);
