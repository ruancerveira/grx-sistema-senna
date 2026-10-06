import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerPortal } from "@/lib/api/http";
import { admin, findBarber } from "@/lib/db/repo";
import { customerPreferredBarberSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitCustomerPortal(clientIp(request))) {
    return jsonFail("Muitas tentativas. Aguarde um momento.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = customerPreferredBarberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  const { phone, barberId } = parsed.data;
  const barber = await findBarber(barberId);
  if (!barber || !barber.active) {
    return jsonFail("Profissional não disponível ou inexistente.", 400);
  }

  const db = admin();

  try {
    const { data: allClients, error: fetchErr } = await db
      .from("clients")
      .select("id, phone, preferred_barber_id");

    if (fetchErr) {
      return jsonFail("Erro ao buscar dados do cliente.", 500);
    }

    const phoneDigits = (phone || "").replace(/\D/g, "");
    const normSuffix = phoneDigits.slice(-8);

    const client = (allClients ?? []).find((c) => {
      const cDigits = (c.phone || "").replace(/\D/g, "");
      if (!cDigits || !phoneDigits) return false;
      return (
        cDigits === phoneDigits ||
        (cDigits.length >= 8 &&
          phoneDigits.length >= 8 &&
          (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
      );
    });

    if (client) {
      const { error: updateErr } = await db
        .from("clients")
        .update({ preferred_barber_id: barberId })
        .eq("id", client.id);

      if (updateErr) {
        return jsonFail("Erro ao atualizar barbeiro preferido.", 500);
      }
    } else {
      // Cria registro de cliente com o telefone e o barbeiro favorito
      const { error: insertErr } = await db
        .from("clients")
        .insert({
          name: "Cliente",
          phone,
          preferred_barber_id: barberId,
          notes: "Criado na seleção de barbeiro favorito",
        });

      if (insertErr) {
        return jsonFail("Erro ao salvar barbeiro preferido.", 500);
      }
    }

    const response = jsonOk({ ok: true, preferredBarberId: barberId });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
