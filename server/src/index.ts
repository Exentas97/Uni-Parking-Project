import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { expireStale } from './modules/bookings/bookings.service.js';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info(`SmartPark API listening on http://localhost:${env.PORT}`);
});

// Tidy up expired holds, unpaid bookings and login sessions every minute.
const sweeper = setInterval(async () => {
  try {
    const res = await expireStale();
    await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    if (res.holds || res.bookings) logger.debug(res, 'Expired stale reservations');
  } catch (err) {
    logger.error({ err }, 'Expiry sweep failed');
  }
}, 60_000);

async function shutdown() {
  clearInterval(sweeper);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
