import { describe, it, expect, vi, beforeEach } from "vitest";

const { requireStaffSession, savePaymentFeesConfig } = vi.hoisted(() => ({
  requireStaffSession: vi.fn(),
  savePaymentFeesConfig: vi.fn(),
}));

vi.mock("@/lib/auth/staff-cookie", () => ({ requireStaffSession }));
vi.mock("@/lib/db/repo", () => ({
  getPaymentFeesConfig: vi.fn().mockResolvedValue([]),
  savePaymentFeesConfig,
}));

import { POST } from "./route";

function req(): Request {
  return new Request("http://localhost/api/staff/fees", {
    method: "POST",
    body: JSON.stringify({ configs: [] }),
  });
}

describe("POST /api/staff/fees", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    savePaymentFeesConfig.mockResolvedValue({ ok: true });
  });

  it("retorna 200 para barbeiro (dono)", async () => {
    requireStaffSession.mockResolvedValue({ name: "Caio", role: "barbeiro", barberId: "senna" });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(savePaymentFeesConfig).toHaveBeenCalledOnce();
  });
});
