import type { Request } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';

function fail(error: z.ZodError): never {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  throw new AppError(400, 'VALIDATION_ERROR', 'Some of the information provided is invalid.', { fields });
}

export function parseBody<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const r = schema.safeParse(req.body ?? {});
  return r.success ? r.data : fail(r.error);
}

export function parseQuery<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const r = schema.safeParse(req.query);
  return r.success ? r.data : fail(r.error);
}

export function parseParams<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const r = schema.safeParse(req.params);
  return r.success ? r.data : fail(r.error);
}

export const idParam = z.object({ id: z.coerce.number().int().positive() });
