import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { bookingLimiter } from '../../middleware/rateLimit.js';
import { parseBody, parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery, pageMeta } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import { paymentSelect, serializePayment, simulatePayment } from './payments.service.js';

const simulateSchema = z.object({
  bookingReference: z.string().regex(/^SP-[A-Z0-9]{6}$/, 'Invalid booking reference.'),
  method: z.enum(['CARD', 'WALLET']),
  outcome: z.enum(['approve', 'decline']),
  idempotencyKey: z.string().min(8).max(80).regex(/^[A-Za-z0-9_-]+$/),
});

export const paymentsRouter = Router();
paymentsRouter.use('/payments', requireAuth);

paymentsRouter.post('/payments/simulate', bookingLimiter, async (req, res) => {
  const body = parseBody(req, simulateSchema);
  const { payment, replayed } = await simulatePayment(req, body);
  const { userId: _omit, ...rest } = payment as typeof payment & { userId?: number };
  res.status(replayed ? 200 : 201).json({ payment: serializePayment(rest), replayed });
});

paymentsRouter.get('/payments', async (req, res) => {
  const q = parseQuery(req, paginationQuery);
  const where = { userId: req.user!.id };
  const [items, total] = await Promise.all([
    prisma.payment.findMany({ where, select: paymentSelect, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.payment.count({ where }),
  ]);
  res.json({ items: items.map(serializePayment), meta: pageMeta(q.page, q.pageSize, total) });
});

paymentsRouter.get('/payments/:reference', async (req, res) => {
  const { reference } = parseParams(req, z.object({ reference: z.string().max(20) }));
  const payment = await prisma.payment.findUnique({ where: { reference }, select: { ...paymentSelect, userId: true } });
  if (!payment || payment.userId !== req.user!.id) throw notFound('Payment');
  const { userId: _omit, ...rest } = payment;
  res.json({ payment: serializePayment(rest) });
});
