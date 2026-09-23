import { type NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { exportFullBackup, importFullBackup } from "@/lib/db/repo";
import { backupRestoreRequestSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  if (session.role !== "admin") return jsonFail("Acesso restrito. Apenas administradores podem realizar backups.", 403);

  try {
    const actor = session.name || session.email || "Gestor";
    const backup = await exportFullBackup(actor);

    const isDownload = request.nextUrl.searchParams.get("download") === "1";
    if (isDownload) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const filename = `backup-studiosenna-${timestamp}.json`;

      return new NextResponse(JSON.stringify(backup, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }

    const response = jsonOk(backup);
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  if (session.role !== "admin") return jsonFail("Acesso restrito. Apenas administradores podem restaurar backups.", 403);

  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return jsonFail("Arquivo ou corpo da requisição inválido.", 400);
    }

    const parsed = backupRestoreRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonFail(`Erro de integridade do backup: ${firstZodError(parsed.error)}`, 422);
    }

    const actor = session.name || session.email || "Gestor";
    const result = await importFullBackup(parsed.data.payload, parsed.data.mode, actor);

    return jsonOk(result);
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
