import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { idParam, parseBody, parseParams } from '../../middleware/validate.js';
import { audit } from '../../services/audit.js';
import * as vehicles from './vehicles.service.js';

const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required.`).max(max, `Use at most ${max} characters.`);

const vehicleSchema = z.object({
  registration: z
    .string()
    .trim()
    .min(2, 'Enter the registration number.')
    .max(16, 'Use at most 16 characters.')
    .regex(/^[A-Za-z0-9 -]+$/, 'Use letters, numbers, spaces and hyphens only.'),
  vehicleType: z.enum(['CAR', 'EV', 'MOTORCYCLE', 'VAN'], { error: 'Choose a vehicle type.' }),
  make: text('Make', 60),
  model: text('Model', 60),
  color: text('Color', 30),
  isDefault: z.boolean().optional(),
});

export const vehiclesRouter = Router();
vehiclesRouter.use('/vehicles', requireAuth);

vehiclesRouter.get('/vehicles', async (req, res) => {
  res.json({ items: await vehicles.listVehicles(req.user!.id) });
});

vehiclesRouter.post('/vehicles', async (req, res) => {
  const body = parseBody(req, vehicleSchema);
  const vehicle = await vehicles.createVehicle(req.user!.id, body);
  await audit(req, { action: 'vehicle.create', entityType: 'vehicle', entityId: vehicle.id });
  res.status(201).json({ vehicle });
});

vehiclesRouter.patch('/vehicles/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const body = parseBody(req, vehicleSchema.partial());
  const vehicle = await vehicles.updateVehicle(req.user!.id, id, body);
  await audit(req, { action: 'vehicle.update', entityType: 'vehicle', entityId: id });
  res.json({ vehicle });
});

vehiclesRouter.delete('/vehicles/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const result = await vehicles.removeVehicle(req.user!.id, id);
  await audit(req, { action: result.archived ? 'vehicle.archive' : 'vehicle.delete', entityType: 'vehicle', entityId: id });
  res.json(result);
});
