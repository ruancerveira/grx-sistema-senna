import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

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
