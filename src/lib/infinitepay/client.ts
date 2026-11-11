import { checkoutResponseSchema, firstZodError } from "@/lib/validation";

export interface StartInfinitePayCheckoutInput {
  plan: { id: string; name?: string; customPrice?: boolean; paymentLink?: string | null };
  customerEmail: string;
  customerName?: string;
  customerCpf?: string;
  customerPhone?: string;
  amount?: number;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
}

export async function startInfinitePayCheckout(
  input: StartInfinitePayCheckoutInput
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const requestBody = { ...input, planId: input.plan.id };

  try {
    const response = await fetch("/api/infinitepay/create-checkout", {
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
        typeof (payload as { error: unknown }).error === "string"
      ) {
        return { ok: false, error: (payload as { error: string }).error };
      }
      return { ok: false, error: "Não foi possível iniciar o checkout da InfinitePay." };
    }
    const parsed = checkoutResponseSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, error: firstZodError(parsed.error) };
    }
    return { ok: true, url: parsed.data.url };
  } catch (error) {
    console.error("[infinitepay:client]", error);
    return { ok: false, error: "Falha de rede ao conectar com a InfinitePay." };
  }
}
