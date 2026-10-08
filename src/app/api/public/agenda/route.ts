import { type NextRequest, NextResponse } from "next/server";
import { jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { loadPublicCatalog } from "@/lib/db/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const barberId = searchParams.get("barberId") || undefined;
    const catalog = await loadPublicCatalog(false, barberId);
    const response = jsonOk(catalog);
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

