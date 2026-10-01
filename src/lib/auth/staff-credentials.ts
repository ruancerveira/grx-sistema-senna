import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Barber, UserRole } from "@/lib/types";

const staffEmailPolicy = z.string().trim().email();
const staffPasswordPolicy = z
  .string()
  .min(8, "mínimo 8")
  .regex(/[A-Z]/)
  .regex(/[a-z]/)
  .regex(/[0-9]/);

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function secretsEqual(left: string, right: string): boolean {
  const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(left), digest(right));
}

function staffPasswordSecret(): string | null {
  const value = process.env.STAFF_PASSWORD;
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isStaffLoginConfigured(): boolean {
  const email = process.env.STAFF_EMAIL;
  const password = staffPasswordSecret();
  if (!email || password === null) return false;
  return staffEmailPolicy.safeParse(email).success && staffPasswordPolicy.safeParse(password).success;
}

export function isAllowedStaffEmail(email: string): boolean {
  const allowed = process.env.STAFF_EMAIL;
  if (!allowed || allowed.length === 0) return false;
  return secretsEqual(normalizeEmail(email), normalizeEmail(allowed));
}

export function verifyStaffLogin(email: string, password: string): boolean {
  if (!isStaffLoginConfigured()) return false;
  const expected = staffPasswordSecret();
  if (expected === null) return false;
  const emailOk = isAllowedStaffEmail(email);
  const passwordOk = secretsEqual(password.trim(), expected);
  return emailOk && passwordOk;
}

export interface ResolvedStaffAuth {
  email: string;
  role: UserRole;
  barberId?: string;
}

export function resolveStaffRole(
  email: string,
  barbers: Barber[],
  adminEmail?: string,
): ResolvedStaffAuth {
  const normalizedInput = normalizeEmail(email);
  const normalizedAdmin = adminEmail ? normalizeEmail(adminEmail) : "";

  // 1. Identifica se é o gestor / admin mestre (via config de env ou email institucional padrão)
  const isMasterAdmin =
    (normalizedAdmin.length > 0 && secretsEqual(normalizedInput, normalizedAdmin)) ||
    secretsEqual(normalizedInput, "gestor@studiosenna.com.br");

  if (isMasterAdmin) {
    const matchedBarber = barbers.find(
      (b) => b.email && b.active && secretsEqual(normalizedInput, normalizeEmail(b.email)),
    );
    return {
      email: normalizedInput,
      role: "admin",
      barberId: matchedBarber ? matchedBarber.id : undefined,
    };
  }

  // 2. Barbeiro parceiro da equipe
  const matchedBarber = barbers.find(
    (b) => b.email && b.active && secretsEqual(normalizedInput, normalizeEmail(b.email)),
  );

  if (matchedBarber) {
    return {
      email: normalizedInput,
      role: "barbeiro",
      barberId: matchedBarber.id,
    };
  }

  throw new Error("Perfil de staff não reconhecido");
}

