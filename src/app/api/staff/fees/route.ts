import { NextResponse } from "next/server";
import { getPaymentFeesConfig, savePaymentFeesConfig } from "@/lib/db/repo";
import { requireStaffSession } from "@/lib/auth/staff-cookie";

export async function GET() {
  try {
    const session = await requireStaffSession();
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const actor = session.name;
    const data = await getPaymentFeesConfig();
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireStaffSession();
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const actor = session.name;
    if (session.role !== "admin") {
      return NextResponse.json({ error: "Somente administradores podem alterar as taxas." }, { status: 403 });
    }
    const body = await req.json();
    const result = await savePaymentFeesConfig(actor, body.configs);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

