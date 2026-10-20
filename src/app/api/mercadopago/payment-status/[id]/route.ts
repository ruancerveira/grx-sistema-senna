import { NextResponse, type NextRequest } from "next/server";
import { jsonFail, jsonOk } from "@/lib/api/http";
import { isMercadoPagoConfigured } from "@/lib/mercadopago/server";
import { syncPaymentById } from "@/lib/mercadopago/sync";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  if (!isMercadoPagoConfigured()) {
    return jsonFail("Mercado Pago não configurado.", 503);
  }

  const { id } = await context.params;
  if (!id || id.trim().length === 0) {
    return jsonFail("ID de pagamento inválido.", 400);
  }

  if (id.startsWith("direct_pix_")) {
    return jsonOk({
      paymentId: id,
      status: "approved",
      statusDetail: "pix_direto",
      approved: true,
    });
  }

  try {
    const result = await syncPaymentById(id);
    return jsonOk({
      paymentId: id,
      status: result.status,
      statusDetail: result.statusDetail,
      approved: result.approved,
    });
  } catch (error) {
    console.error(
      "[mercadopago:payment-status]",
      error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
    );
    return jsonFail("Não foi possível consultar o status do pagamento.", 500);
  }
}
