import { prisma, type Tx } from './prisma.js';

const isRetryable = (err: unknown) => {
  const text = String((err as { message?: string })?.message ?? err);
  const code = (err as { code?: string })?.code;
  // P2034: transaction write conflict / deadlock; Postgres 40P01 deadlock, 40001 serialization failure.
  return code === 'P2034' || /deadlock|1213|lock wait timeout|1205|40001|40P01|could not serialize/i.test(text);
};

/**
 * Runs a READ COMMITTED interactive transaction, retrying a few times on deadlocks.
 * Callers lock the rows they depend on (SELECT … FOR UPDATE) before reading related state,
 * so every read after the lock sees the latest committed data.
 */
export async function withTx<T>(fn: (tx: Tx) => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 15000 });
    } catch (err) {
      if (i >= attempts || !isRetryable(err)) throw err;
      await new Promise((r) => setTimeout(r, 25 * i + Math.random() * 50));
    }
  }
}
