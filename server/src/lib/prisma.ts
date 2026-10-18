import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

function adapterFromUrl(url: string) {
  const u = new URL(url);
  const sslMode = (u.searchParams.get('ssl-mode') || u.searchParams.get('sslmode') || '').toUpperCase();
  const sslParam = u.searchParams.get('ssl');
  const needsSsl = sslMode === 'REQUIRED' || sslMode === 'REQUIRE' || sslParam === 'true';

  return new PrismaMariaDb({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
    // MySQL 8 uses caching_sha2_password; without TLS the driver must fetch the server key.
    allowPublicKeyRetrieval: u.searchParams.get('allowPublicKeyRetrieval') === 'true',
    connectionLimit: 10,
    timezone: 'Z',
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
}

export const prisma = new PrismaClient({ adapter: adapterFromUrl(env.DATABASE_URL) });
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
