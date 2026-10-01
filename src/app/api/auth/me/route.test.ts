import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";
import * as staffCookie from "@/lib/auth/staff-cookie";
import * as supabaseAdmin from "@/lib/supabase/admin";

vi.mock("@/lib/auth/staff-cookie", () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: vi.fn(),
}));

describe("API: GET /api/auth/me", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve retornar 401 quando não houver sessão ativa", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(null);

    const res = await GET();
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe("Não autorizado.");
  });

  it("deve aplicar manager_name de app_settings para sessão com role 'admin'", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
      id: "admin-id",
      email: "gestor@studiosenna.com.br",
      name: "Gestor Original",
      role: "admin",
      avatarUrl: null,
      phone: null,
    });

    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                manager_name: "Caio Gestor",
                manager_avatar_url: "https://example.com/avatar.jpg",
                manager_phone: "11999999999",
              },
            }),
          }),
        }),
      }),
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.email).toBe("gestor@studiosenna.com.br");
    expect(json.role).toBe("admin");
    expect(json.name).toBe("Caio Gestor");
    expect(json.avatarUrl).toBe("https://example.com/avatar.jpg");
    expect(json.phone).toBe("11999999999");
    expect(json.barberId).toBeUndefined();
  });

  it("NÃO deve sobrescrever o nome do barbeiro com manager_name para sessão com role 'barbeiro'", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
      id: "barber-2-id",
      email: "willsenna7@gmail.com",
      name: "Will Senna",
      role: "barbeiro",
      avatarUrl: null,
      phone: "11888888888",
      barberId: "barber-2",
    });

    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                manager_name: "Caio Gestor",
                manager_avatar_url: "https://example.com/avatar.jpg",
                manager_phone: "11999999999",
              },
            }),
          }),
        }),
      }),
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.email).toBe("willsenna7@gmail.com");
    expect(json.role).toBe("barbeiro");
    expect(json.name).toBe("Will Senna");
    expect(json.barberId).toBe("barber-2");
    expect(json.phone).toBe("11888888888");
  });

  it("deve retornar dados originais da sessão se app_settings falhar", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
      id: "barber-1-id",
      email: "caiomiranda979@gmail.com",
      name: "Studio Senna",
      role: "barbeiro",
      avatarUrl: null,
      phone: null,
      barberId: "senna",
    });

    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(null);

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.name).toBe("Studio Senna");
    expect(json.role).toBe("barbeiro");
    expect(json.barberId).toBe("senna");
  });
});
