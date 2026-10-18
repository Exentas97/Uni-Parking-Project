import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { bookingLimiter } from '../../middleware/rateLimit.js';
import { parseBody, parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery, pageMeta } from '../../lib/pagination.js';
import { serializeBooking } from './bookings.service.js';
import * as bookings from './bookings.service.js';

const statusEnum = z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'EXPIRED']);
const refParam = z.object({ reference: z.string().regex(/^SP-[A-Z0-9]{6}$/, 'Invalid booking reference.') });
const holdParam = z.object({ id: z.string().min(10).max(24) });
const idempotencyKey = z.string().min(8).max(80).regex(/^[A-Za-z0-9_-]+$/).optional();

const holdSchema = z.object({
  spaceId: z.number().int().positive(),
  startAt: z.coerce.date({ error: 'Choose an arrival time.' }),
  endAt: z.coerce.date({ error: 'Choose a departure time.' }),
});

const createSchema = z.object({
  holdId: z.string().min(10).max(24),
  vehicleId: z.number({ error: 'Choose a vehicle.' }).int().positive(),
  idempotencyKey,
});

const listSchema = paginationQuery.extend({
  q: z.string().trim().max(60).optional(),
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',') : undefined))
    .pipe(z.array(statusEnum).optional()),
  scope: z.enum(['upcoming', 'past', 'all']).default('all'),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const bookingsRouter = Router();
bookingsRouter.use(['/booking-holds', '/bookings'], requireAuth);

bookingsRouter.post('/booking-holds', bookingLimiter, async (req, res) => {
  const body = parseBody(req, holdSchema);
  res.status(201).json({ hold: await bookings.createHold(req, body) });
});

bookingsRouter.get('/booking-holds/:id', async (req, res) => {
  const { id } = parseParams(req, holdParam);
  res.json({ hold: await bookings.getHold(req.user!.id, id) });
});

bookingsRouter.delete('/booking-holds/:id', async (req, res) => {
  const { id } = parseParams(req, holdParam);
  res.json({ released: await bookings.releaseHold(req.user!.id, id) });
});

bookingsRouter.get('/bookings', async (req, res) => {
  const q = parseQuery(req, listSchema);
  const { items, total } = await bookings.listMyBookings(req.user!.id, q);
  res.json({ items, meta: pageMeta(q.page, q.pageSize, total) });
});

bookingsRouter.post('/bookings', bookingLimiter, async (req, res) => {
  const body = parseBody(req, createSchema);
  const { booking, replayed } = await bookings.createBooking(req, body);
  res.status(replayed ? 200 : 201).json({ booking });
});

bookingsRouter.get('/bookings/:reference', async (req, res) => {
  const { reference } = parseParams(req, refParam);
  const booking = await bookings.getBookingForUser(req, reference);
  res.json({ booking: serializeBooking(booking, { includeCustomer: booking.userId !== req.user!.id }) });
});

bookingsRouter.get('/bookings/:reference/cancellation', async (req, res) => {
  const { reference } = parseParams(req, refParam);
  res.json(await bookings.cancellationPreview(req, reference));
});

bookingsRouter.post('/bookings/:reference/cancel', async (req, res) => {
  const { reference } = parseParams(req, refParam);
  const body = parseBody(req, z.object({ reason: z.string().trim().max(255).optional() }));
  res.json(await bookings.cancelBooking(req, reference, body.reason));
});
