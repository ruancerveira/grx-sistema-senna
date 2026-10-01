import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { findClientByPhone, patchClient } from "@/lib/db/repositories/clients";
import { rateLimitCustomerMutate, clientIp, jsonFail, jsonOk } from "@/lib/api/http";

const mutateSchema = z.object({
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
}).strict();

export async function POST(request: Request): Promise<NextResponse> {
  if (!rateLimitCustomerMutate(clientIp(request))) {
    return jsonFail("Muitas requisições. Tente novamente mais tarde.", 429);
  }

  const cookieStore = await cookies();
  const phoneCookie = cookieStore.get("grx_client_portal_phone")?.value;
  
  if (!phoneCookie) {
    return jsonFail("Não autorizado.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo inválido.", 400);
  }

  const parsed = mutateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail("Dados inválidos.", 400);
  }

  const client = await findClientByPhone(phoneCookie);
  if (!client) {
    return jsonFail("Não autorizado.", 401);
  }

  try {
    await patchClient("portal-b2c", client.id, { birthDate: parsed.data.birthDate });
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("[customer-mutate] Error:", err);
    return jsonFail("Erro interno.", 500);
  }
}
