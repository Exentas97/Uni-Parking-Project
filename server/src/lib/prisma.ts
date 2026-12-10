import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

function adapterFromUrl(url: string) {
  const u = new URL(url);
  const sslMode = (u.searchParams.get('sslmode') || '').toLowerCase();
  const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  // Remote hosts (Supabase) need TLS; local Postgres usually runs without it.
  const needsSsl = sslMode === 'require' || sslMode === 'verify-full' || (!isLocal && sslMode !== 'disable');
  // `?schema=parkease` keeps the app's tables in their own Postgres schema (Prisma migrate reads it too).
  const schema = u.searchParams.get('schema') || undefined;
  for (const k of ['sslmode', 'pgbouncer', 'schema']) u.searchParams.delete(k);

  const pool = new pg.Pool({
    connectionString: u.toString(),
    max: 10,
    connectionTimeoutMillis: 20000,
    idleTimeoutMillis: 30000,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  // Raw SQL uses unqualified table names, so point every connection at the app schema.
  if (schema) pool.on('connect', (client) => void client.query(`SET search_path TO "${schema.replace(/"/g, '')}"`));

  return new PrismaPg(pool, { schema });
}

export const prisma = new PrismaClient({ adapter: adapterFromUrl(env.DATABASE_URL) });
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
