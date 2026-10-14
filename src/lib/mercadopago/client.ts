import {
  checkoutResponseSchema,
  firstZodError,
  paymentStatusResponseSchema,
  pixPaymentResponseSchema,
  type PaymentStatusResponse,
  type PixPaymentResponse,
} from "@/lib/validation";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";

export async function startMercadoPagoCheckout(input: {
  plan: { id: string; name?: string; customPrice?: boolean; paymentLink?: string | null };
  customerEmail: string;
  customerName?: string;
  customerCpf?: string;
  customerPhone?: string;
  amount?: number;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  // Se o plano tiver link oficial direto configurado, usa diretamente sem chamada de API antiga
  const directLink = getMercadoPagoLink(input.plan);
  if (directLink) {
    return { ok: true, url: directLink };
  }
  const requestBody = { ...input, planId: input.plan.id };

  try {
    const response = await fetch("/api/mercadopago/create-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "string"
      ) {
        return { ok: false, error: payload.error };
      }
      return { ok: false, error: "Não foi possível iniciar o pagamento." };
    }
    const parsed = checkoutResponseSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, error: firstZodError(parsed.error) };
    }
    return { ok: true, url: parsed.data.url };
  } catch (error) {
    console.error("[mercadopago:client]", error);
    return { ok: false, error: "Falha de rede ao iniciar o pagamento." };
  }
}

export async function startPixPayment(input: {
  planId: string;
  customerName: string;
  customerEmail: string;
  customerCpf: string;
  customerPhone?: string;
  amount?: number;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
}): Promise<{ ok: true; data: PixPaymentResponse } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/mercadopago/create-pix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "string"
      ) {
        return { ok: false, error: payload.error };
      }
      return { ok: false, error: "Não foi possível gerar a cobrança Pix." };
    }
    const parsed = pixPaymentResponseSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, error: firstZodError(parsed.error) };
    }
    return { ok: true, data: parsed.data };
  } catch (error) {
    console.error("[mercadopago:client:pix]", error);
    return { ok: false, error: "Falha de rede ao gerar o Pix." };
  }
}

export async function checkPaymentStatus(
  paymentId: string,
): Promise<{ ok: true; data: PaymentStatusResponse } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/mercadopago/payment-status/${paymentId}`, {
      method: "GET",
      cache: "no-store",
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      return { ok: false, error: "Falha ao consultar status." };
    }
    const parsed = paymentStatusResponseSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, error: firstZodError(parsed.error) };
    }
    return { ok: true, data: parsed.data };
  } catch (error) {
    console.error("[mercadopago:client:status]", error);
    return { ok: false, error: "Falha de rede ao consultar status." };
  }
}

export function redirectToCheckout(url: string): void {
  window.open(url, "_blank", "noopener");
}
