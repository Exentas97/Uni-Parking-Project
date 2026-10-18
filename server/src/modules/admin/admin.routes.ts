import { Router } from 'express';
import { requireStaff } from '../../middleware/auth.js';
import { inventoryRouter } from './inventory.routes.js';
import { recordsRouter } from './records.routes.js';

/**
 * Everything under /api/v1/admin requires a staff or admin session.
 * Individual routes narrow this further (most management routes are admin-only).
 */
export const adminRouter = Router();
adminRouter.use(requireStaff);
adminRouter.use(recordsRouter);
adminRouter.use(inventoryRouter);
