/**
 * Configuração de ambiente compartilhada (client + server).
 * BARBER_ID identifica o tenant (barbearia) no external_reference do
 * Mercado Pago e no filtro do Realtime — precisa ser estável entre o
 * checkout e o dashboard.
 */

export const BARBER_ID: string = process.env.NEXT_PUBLIC_BARBER_ID ?? "barbearia-caio";
export const TENANT_ID: string = BARBER_ID;

/** URL pública da aplicação, usada nos redirects de sucesso do Mercado Pago. */
export function getAppUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit && explicit.length > 0) {
    return explicit.replace(/\/$/, "");
  }
  const vercel = process.env.VERCEL_URL;
  if (vercel && vercel.length > 0) {
    return `https://${vercel}`;
  }
  return "http://localhost:3000";
}
