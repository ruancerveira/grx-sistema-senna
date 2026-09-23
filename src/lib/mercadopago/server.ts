import "server-only";
import { MercadoPagoConfig } from "mercadopago";

function firstEnv(...keys: string[]): string | null {
  for (const key of keys) {
    const value = process.env[key];
    if (value && value.length > 0) return value;
  }
  return null;
}

let cached: MercadoPagoConfig | null = null;

export function mercadoPagoAccessToken(): string | null {
  return firstEnv("MERCADOPAGO_ACCESS_TOKEN", "MP_ACCESS_TOKEN");
}

export function getWebhookSecret(): string | null {
  return firstEnv("MERCADOPAGO_WEBHOOK_SECRET", "MP_WEBHOOK_SECRET");
}

export function isMercadoPagoConfigured(): boolean {
  return mercadoPagoAccessToken() !== null;
}

export function getMercadoPagoConfig(): MercadoPagoConfig | null {
  const accessToken = mercadoPagoAccessToken();
  if (accessToken === null) return null;
  if (cached === null) {
    cached = new MercadoPagoConfig({
      accessToken,
      options: { timeout: 8000 },
    });
  }
  return cached;
}
