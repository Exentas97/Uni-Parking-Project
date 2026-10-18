import { Router } from 'express';
import { z } from 'zod';
import { parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery } from '../../lib/pagination.js';
import * as parking from './parking.service.js';

const vehicleType = z.enum(['CAR', 'EV', 'MOTORCYCLE', 'VAN']);
const csv = <T extends z.ZodType<unknown, string>>(item: T) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined))
    .pipe(z.array(item).optional());

const optionalDate = z.coerce.date().optional();

const searchSchema = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  area: z.string().trim().max(80).optional(),
  vehicleType: vehicleType.optional(),
  facilities: csv(z.string().max(40)),
  parkingType: csv(z.enum(['SURFACE', 'MULTI_STOREY', 'UNDERGROUND', 'COVERED'])),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  startAt: optionalDate,
  endAt: optionalDate,
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  sort: z.enum(['recommended', 'price_asc', 'price_desc', 'name']).default('recommended'),
  pageSize: z.coerce.number().int().min(1).max(50).default(9),
});

const intervalSchema = z.object({
  startAt: z.coerce.date({ error: 'Choose an arrival time.' }),
  endAt: z.coerce.date({ error: 'Choose a departure time.' }),
  vehicleType: vehicleType.optional(),
});

const slugParam = z.object({ slug: z.string().min(1).max(120) });

export const parkingRouter = Router();

parkingRouter.get('/parking-lots', async (req, res) => {
  const q = parseQuery(req, searchSchema);
  if ((q.startAt && !q.endAt) || (!q.startAt && q.endAt)) {
    // Treat a half-specified interval as no interval rather than guessing.
    q.startAt = undefined;
    q.endAt = undefined;
  }
  res.json(
    await parking.searchLots({
      q: q.q,
      area: q.area,
      vehicleType: q.vehicleType,
      facilities: q.facilities,
      parkingTypes: q.parkingType,
      minPrice: q.minPrice,
      maxPrice: q.maxPrice,
      startAt: q.startAt,
      endAt: q.endAt,
      availableOnly: q.availableOnly,
      sort: q.sort,
      page: q.page,
      pageSize: q.pageSize,
    }),
  );
});

parkingRouter.get('/facility', async (req, res) => {
  const q = parseQuery(
    req,
    z.object({ startAt: z.coerce.date().optional(), endAt: z.coerce.date().optional(), vehicleType: vehicleType.optional() }),
  );
  const interval = q.startAt && q.endAt ? { startAt: q.startAt, endAt: q.endAt } : {};
  res.json(await parking.getFacility({ ...interval, vehicleType: q.vehicleType }));
});

parkingRouter.get('/parking-filters', async (_req, res) => {
  res.json(await parking.getFilters());
});

parkingRouter.get('/parking-lots/:slug', async (req, res) => {
  const { slug } = parseParams(req, slugParam);
  res.json({ lot: await parking.getLot(slug) });
});

parkingRouter.get('/parking-lots/:slug/availability', async (req, res) => {
  const { slug } = parseParams(req, slugParam);
  const q = parseQuery(req, intervalSchema);
  res.json(await parking.getAvailability(slug, q.startAt, q.endAt, q.vehicleType, req.user?.id));
});

parkingRouter.get('/quotes', async (req, res) => {
  const q = parseQuery(req, intervalSchema.extend({ spaceId: z.coerce.number().int().positive() }));
  res.json({ quote: await parking.quoteForSpace(q.spaceId, q.startAt, q.endAt) });
});
