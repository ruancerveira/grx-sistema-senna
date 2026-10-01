import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import type { SessionUser, UserRole } from "@/lib/types";
import { uid } from "@/lib/utils";

export const STAFF_COOKIE = "senna_staff";
const TTL_MS = 14 * 24 * 60 * 60 * 1000;

const staffPayloadSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  exp: z.number().int().positive(),
  role: z.enum(["admin", "gerente", "barbeiro"]),
  barberId: z.string().optional(),
  avatarUrl: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
});

type StaffPayload = z.infer<typeof staffPayloadSchema>;

function signingSecret(): string | null {
  const dedicated = process.env.STAFF_SESSION_SECRET;
  if (dedicated && dedicated.length > 0) return dedicated;
  return null;
}

function signBody(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function issueStaffToken(
  email: string,
  name: string,
  role: UserRole,
  avatarUrl?: string | null,
  phone?: string | null,
  barberId?: string,
): string | null {
  const secret = signingSecret();
  if (secret === null) return null;
  const payload: StaffPayload = {
    email,
    name,
    exp: Date.now() + TTL_MS,
    role,
    avatarUrl: avatarUrl ?? null,
    phone: phone ?? null,
    ...(barberId !== undefined && { barberId }),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${body}.${signBody(body, secret)}`;
}

export function readStaffToken(token: string): StaffPayload | null {
  const secret = signingSecret();
  if (secret === null) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const body = parts[0] ?? "";
  const mac = parts[1] ?? "";
  const expected = signBody(body, secret);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return null;
  if (!timingSafeEqual(left, right)) return null;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    );
    const payload = staffPayloadSchema.safeParse(parsed);
    if (!payload.success) return null;
    if (payload.data.exp < Date.now()) return null;
    return payload.data;
  } catch {
    return null;
  }
}

export function staffCookieOptions(): {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(TTL_MS / 1000),
  };
}

export async function requireStaffSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(STAFF_COOKIE)?.value;
  if (raw === undefined) return null;
  const payload = readStaffToken(raw);
  if (payload === null) return null;
  const deterministicId =
    "usr_" + Buffer.from(payload.email).toString("base64url").slice(0, 12);
  return {
    id: deterministicId,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    barberId: payload.barberId,
    avatarUrl: payload.avatarUrl ?? null,
    phone: payload.phone ?? null,
  };
}
