import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import express, { Router } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env, isProduction } from './config/env.js';
import { logger } from './lib/logger.js';
import { loadSession } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { parkingRouter } from './modules/parking/parking.routes.js';
import { vehiclesRouter } from './modules/vehicles/vehicles.routes.js';
import { bookingsRouter } from './modules/bookings/bookings.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { ticketsRouter } from './modules/tickets/tickets.routes.js';
import { meRouter } from './modules/me/me.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'", 'https://*.vercel.app', 'https://*.onrender.com'],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  if (env.NODE_ENV !== 'test') app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => !req.url?.startsWith('/api') } }));

  // Allow cross-origin requests from the client (development and Vercel deployments).
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isAllowed =
      !origin ||
      !isProduction ||
      origin === env.CLIENT_ORIGIN ||
      origin === 'https://uni-parking-project.vercel.app' ||
      /^https:\/\/[\w-]+(\.[\w-]+)*\.vercel\.app$/.test(origin);

    if (origin && isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') return void res.status(204).end();
    next();
  });

  const api = Router();
  api.use(apiLimiter);
  api.use(express.json({ limit: '100kb' }));
  api.use(cookieParser());
  api.use(csrfProtection);
  api.use(loadSession);
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  api.get('/health', async (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });
  api.use('/auth', authRouter);
  api.use(parkingRouter);
  api.use(vehiclesRouter);
  api.use(bookingsRouter);
  api.use(paymentsRouter);
  api.use(ticketsRouter);
  api.use(meRouter);
  api.use('/admin', adminRouter);
  api.use(notFoundHandler);

  app.use('/api/v1', api);

  // Production: serve the built client and let the SPA handle routing.
  const clientDist = resolve(import.meta.dirname, '../../client/dist');
  if (isProduction && existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
