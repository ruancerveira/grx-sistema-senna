import { NextResponse } from "next/server";
import { DbError } from "@/lib/db/repo";

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function jsonFail(message: string, status: number): NextResponse<{ error: string }> {
  return NextResponse.json({ error: message }, { status });
}

export function jsonFromUnknown(error: unknown): NextResponse<{ error: string }> {
  if (error instanceof DbError) {
    return jsonFail(error.message, error.status);
  }
  console.error("[api]", error instanceof Error ? error.name : "unknown");
  return jsonFail("Não foi possível concluir a operação.", 500);
}

const bookHits = new Map<string, { count: number; resetAt: number }>();
const loginHits = new Map<string, { count: number; resetAt: number }>();
const checkoutHits = new Map<string, { count: number; resetAt: number }>();
const mpWebhookHits = new Map<string, { count: number; resetAt: number }>();
const waSendHits = new Map<string, { count: number; resetAt: number }>();
const waWebhookHits = new Map<string, { count: number; resetAt: number }>();
const customerPortalHits = new Map<string, { count: number; resetAt: number }>();
const customerCancelHits = new Map<string, { count: number; resetAt: number }>();
const customerRescheduleHits = new Map<string, { count: number; resetAt: number }>();
const customerMutateHits = new Map<string, { count: number; resetAt: number }>();
const telemetryHits = new Map<string, { count: number; resetAt: number }>();

function allowHit(
  bucket: Map<string, { count: number; resetAt: number }>,
  key: string,
  max: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const current = bucket.get(key);
  if (current === undefined || current.resetAt < now) {
    bucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= max) return false;
  current.count += 1;
  return true;
}

export function rateLimitBook(ip: string): boolean {
  return allowHit(bookHits, ip, 12, 60 * 60 * 1000);
}

export function rateLimitCustomerPortal(ip: string): boolean {
  return allowHit(customerPortalHits, ip, 40, 5 * 60 * 1000);
}

export function rateLimitCustomerMutate(ip: string): boolean {
  return allowHit(customerMutateHits, ip, 5, 60 * 60 * 1000);
}

export function rateLimitCustomerCancel(ip: string): boolean {
  return allowHit(customerCancelHits, ip, 10, 15 * 60 * 1000);
}

export function rateLimitCustomerReschedule(ip: string): boolean {
  return allowHit(customerRescheduleHits, ip, 15, 15 * 60 * 1000);
}

export function rateLimitLogin(ip: string): boolean {
  return allowHit(loginHits, ip, 8, 15 * 60 * 1000);
}

export function rateLimitCheckout(ip: string): boolean {
  return allowHit(checkoutHits, ip, 10, 15 * 60 * 1000);
}

export function rateLimitMercadoPagoWebhook(ip: string): boolean {
  return allowHit(mpWebhookHits, ip, 80, 15 * 60 * 1000);
}

export function rateLimitWhatsAppSend(ip: string): boolean {
  return allowHit(waSendHits, ip, 60, 60 * 60 * 1000);
}

export function rateLimitWhatsAppWebhook(ip: string): boolean {
  return allowHit(waWebhookHits, ip, 40, 15 * 60 * 1000);
}

export function rateLimitTelemetry(ip: string): boolean {
  return allowHit(telemetryHits, ip, 30, 15 * 60 * 1000);
}

export function clientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp && vercelIp.length > 0) return vercelIp;
  
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded && forwarded.length > 0) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
