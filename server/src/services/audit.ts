import type { Request } from 'express';
import { prisma, type Tx } from '../lib/prisma.js';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | number | null;
  metadata?: Record<string, unknown>;
}

/** Writes an append-only audit record. Pass `tx` to make it part of the surrounding transaction. */
export async function audit(req: Request | null, entry: AuditEntry, tx: Tx | typeof prisma = prisma) {
  await tx.auditLog.create({
    data: {
      actorId: req?.user?.id ?? null,
      actorRole: req?.user?.role ?? 'SYSTEM',
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId == null ? null : String(entry.entityId),
      metadata: (entry.metadata ?? undefined) as never,
      ipAddress: req?.ip ?? null,
    },
  });
}
