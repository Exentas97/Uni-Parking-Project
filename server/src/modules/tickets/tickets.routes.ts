import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireStaff } from '../../middleware/auth.js';
import { parseBody, parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery, pageMeta } from '../../lib/pagination.js';
import * as tickets from './tickets.service.js';
import * as sessions from '../sessions/sessions.service.js';

export const ticketsRouter = Router();

ticketsRouter.get('/tickets', requireAuth, async (req, res) => {
  res.json({ items: await tickets.listMyTickets(req.user!.id) });
});

ticketsRouter.get('/tickets/:code', requireAuth, async (req, res) => {
  const { code } = parseParams(req, z.object({ code: z.string().regex(/^TK-[A-Z0-9]{4}-[A-Z0-9]{4}$/i) }));
  res.json({ ticket: await tickets.getTicket(req, code.toUpperCase()) });
});

ticketsRouter.post('/tickets/verify', requireStaff, async (req, res) => {
  const body = parseBody(
    req,
    z.object({ token: z.string().trim().min(6, 'Enter a ticket code or scan a QR code.').max(120), admit: z.boolean().default(false) }),
  );
  res.json(await tickets.verifyTicket(req, body));
});

// ── Parking sessions (staff) ──

ticketsRouter.get('/parking-sessions', requireStaff, async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({ status: z.enum(['ACTIVE', 'COMPLETED']).optional(), q: z.string().trim().max(60).optional() }),
  );
  const { items, total } = await sessions.listSessions(q);
  res.json({ items, meta: pageMeta(q.page, q.pageSize, total) });
});

ticketsRouter.post('/parking-sessions/check-in', requireStaff, async (req, res) => {
  const body = parseBody(req, z.object({ bookingReference: z.string().regex(/^SP-[A-Z0-9]{6}$/i, 'Invalid booking reference.') }));
  res.json(await tickets.verifyByBookingReference(req, body.bookingReference.toUpperCase(), true));
});

ticketsRouter.get('/parking-sessions/:id/checkout-preview', requireStaff, async (req, res) => {
  const { id } = parseParams(req, z.object({ id: z.coerce.number().int().positive() }));
  res.json(await sessions.checkoutPreview(id));
});

ticketsRouter.post('/parking-sessions/check-out', requireStaff, async (req, res) => {
  const body = parseBody(req, z.object({ sessionId: z.number().int().positive(), method: z.enum(['CARD', 'CASH', 'WALLET']).default('CARD') }));
  res.json({ session: await sessions.checkOut(req, body) });
});
