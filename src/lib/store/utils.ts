import type { AuditAction, AuditEntity, AuditEntry, ID, SessionUser, StoreResult } from '@/lib/types';
import { nowISO, uid } from '@/lib/utils';

export const STAFF_DENIED: StoreResult = { ok: false, error: "Não autorizado." };

export function auditEntry(
  actor: string,
  action: AuditAction,
  entity: AuditEntity,
  entityId: ID | null,
  details: string,
): AuditEntry {
  return { id: uid(), actor, action, entity, entityId, details, timestamp: nowISO() };
}

export const MAX_AUDIT_ENTRIES = 500;

export function pushAudit(audit: AuditEntry[], entry: AuditEntry): AuditEntry[] {
  return [entry, ...audit].slice(0, MAX_AUDIT_ENTRIES);
}

export function actorOf(session: SessionUser | null): string {
  return session?.name ?? "Sistema";
}

export function displayNameFromEmail(email: string): string {
  const raw = email.split("@")[0]?.replace(/[._-]/g, " ") ?? "Gestor";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function denyAnonymous(session: SessionUser | null): boolean {
  return session === null;
}
