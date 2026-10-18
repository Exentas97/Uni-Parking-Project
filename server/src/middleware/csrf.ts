import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env, isProduction } from '../config/env.js';
import { AppError } from '../lib/errors.js';

/**
 * Signed double-submit CSRF protection.
 * The server issues a readable `sp_csrf` cookie; mutating requests must echo it in the
 * `X-CSRF-Token` header. The HMAC signature prevents attackers from planting their own token.
 */
export const CSRF_COOKIE = 'sp_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const sign = (value: string) => createHmac('sha256', env.SESSION_SECRET).update(value).digest('base64url');

export function issueCsrfToken() {
  const value = randomBytes(18).toString('base64url');
  return `${value}.${sign(value)}`;
}

function isValidToken(token: string) {
  const [value, signature] = token.split('.');
  if (!value || !signature) return false;
  const expected = Buffer.from(sign(value));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  let cookie = req.cookies?.[CSRF_COOKIE] as string | undefined;
  if (!cookie || !isValidToken(cookie)) {
    cookie = issueCsrfToken();
    res.cookie(CSRF_COOKIE, cookie, { httpOnly: false, secure: isProduction, sameSite: 'lax', path: '/' });
  }
  res.locals.csrfToken = cookie;

  if (SAFE_METHODS.has(req.method)) return next();
  const header = req.get('x-csrf-token');
  if (!header || header !== cookie) {
    throw new AppError(
      403,
      'CSRF_INVALID',
      'Your security token is missing or expired. Refresh the page and try again.',
    );
  }
  next();
}
