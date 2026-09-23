import { NextResponse, type NextRequest } from "next/server";
import { STAFF_COOKIE, readStaffToken } from "@/lib/auth/staff-cookie";

function hasValidStaffCookie(request: NextRequest): boolean {
  const raw = request.cookies.get(STAFF_COOKIE)?.value;
  if (raw === undefined) return false;
  return readStaffToken(raw) !== null;
}

export function proxy(request: NextRequest): NextResponse {
  if (!hasValidStaffCookie(request)) {
    const { pathname } = request.nextUrl;
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/agendamentos/:path*",
    "/financeiro/:path*",
    "/clientes/:path*",
    "/planos/:path*",
    "/estoque/:path*",
    "/configuracoes/:path*",
    "/auditoria/:path*",
    "/axon/:path*",
    "/api/staff/:path*",
    "/api/copilot/:path*",
    "/api/notifications/closure/:path*",
  ],
};
