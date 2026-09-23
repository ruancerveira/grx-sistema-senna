import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonOk, rateLimitMercadoPagoWebhook } from "@/lib/api/http";
import { parseWebhookBody, resolveNotification } from "@/lib/mercadopago/notification";
import { getWebhookSecret, isMercadoPagoConfigured } from "@/lib/mercadopago/server";
import { dispatchMercadoPagoTopic } from "@/lib/mercadopago/sync";
import { verifyMercadoPagoSignature } from "@/lib/mercadopago/webhook-signature";

export const runtime = "nodejs";

async function handleNotification(
  req: NextRequest,
  rawBody: string,
  requireSignature: boolean,
): Promise<NextResponse> {
  if (!rateLimitMercadoPagoWebhook(clientIp(req))) {
    return jsonFail("Muitas notificações. Tente novamente.", 429);
  }
  if (!isMercadoPagoConfigured()) {
    return jsonFail("Webhook indisponível: configure MP_ACCESS_TOKEN.", 503);
  }

  const body = parseWebhookBody(rawBody);
  if (rawBody.length > 0 && body === null) {
    return jsonFail("Payload inválido.", 400);
  }
  const notification = resolveNotification(req.nextUrl, body);
  if (notification === null) {
    return jsonOk({ received: true as const });
  }

  if (requireSignature) {
    const secret = getWebhookSecret();
    if (secret === null) {
      return jsonFail("Webhook indisponível: configure MP_WEBHOOK_SECRET.", 503);
    }
    const valid = verifyMercadoPagoSignature({
      xSignature: req.headers.get("x-signature"),
      xRequestId: req.headers.get("x-request-id"),
      dataId: notification.dataId,
      secret,
    });
    if (!valid) {
      return jsonFail("Assinatura do webhook inválida.", 401);
    }
  }

  try {
    await dispatchMercadoPagoTopic(notification.topic, notification.dataId);
    return jsonOk({ received: true as const });
  } catch (error) {
    console.error("[mercadopago:webhook]", error instanceof Error ? error.name : "unknown");
    return jsonFail("Erro ao processar o evento.", 500);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const rawBody = await req.text();
  return handleNotification(req, rawBody, true);
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleNotification(req, "", false);
}
