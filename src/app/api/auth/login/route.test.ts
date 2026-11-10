import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import * as repo from "@/lib/db/repo";
import * as supabaseAdmin from "@/lib/supabase/admin";
import * as staffCredentials from "@/lib/auth/staff-credentials";
import { readStaffToken, STAFF_COOKIE } from "@/lib/auth/staff-cookie";
import type { Barber } from "@/lib/types";

vi.mock("@/lib/api/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/http")>();
  return {
    ...actual,
    rateLimitLogin: vi.fn(() => true),
    clientIp: vi.fn(() => "127.0.0.1"),
  };
});

vi.mock("@/lib/db/repo", () => ({
  listBarbers: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  isSupabaseAdminConfigured: vi.fn(() => true),
  getSupabaseAdmin: vi.fn(),
}));

describe("API: POST /api/auth/login", () => {
  const originalEnv = process.env;
  const mockBarbers: Barber[] = [
    {
      id: "senna",
      name: "Studio Senna",
      slug: "senna",
      email: "senna@studiosenna.com.br",
      phone: "11999999999",
      avatarUrl: null,
      active: true,
    },
    {
      id: "barber-2",
      name: "Barbeiro 2",
      slug: "barber-2",
      email: "barber2@studiosenna.com.br",
      phone: "11888888888",
      avatarUrl: null,
      active: true,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      STAFF_EMAIL: "admin@studiosenna.com.br",
      STAFF_PASSWORD: "Password123",
      STAFF_SESSION_SECRET: "test-secret-at-least-32-chars-long-123456",
    };
    vi.mocked(repo.listBarbers).mockResolvedValue(mockBarbers);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function createRequest(body: Record<string, unknown>): NextRequest {
    return new NextRequest(new URL("http://localhost:3000/api/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("deve recusar login de gestor/admin após exclusão de acessos → 401", async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null },
          error: new Error("Invalid login credentials"),
        }),
      },
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const req = createRequest({
      email: "gestor@studiosenna.com.br",
      password: "Password123",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("deve autenticar barbeiro via Supabase Auth → 200, role 'barbeiro', barberId correto", async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: { email: "barber2@studiosenna.com.br" } },
          error: null,
        }),
      },
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const req = createRequest({
      email: "barber2@studiosenna.com.br",
      password: "StrongPassword123",
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.email).toBe("barber2@studiosenna.com.br");
    expect(json.role).toBe("barbeiro");
    expect(json.barberId).toBe("barber-2");

    const cookie = res.cookies.get(STAFF_COOKIE);
    expect(cookie).toBeDefined();
    const tokenPayload = readStaffToken(cookie!.value);
    expect(tokenPayload?.role).toBe("barbeiro");
    expect(tokenPayload?.barberId).toBe("barber-2");
  });

    // Admin login test
    it("deve autenticar admin via Supabase Auth → 200, role 'admin'", async () => {
      const mockSupabase = {
        auth: {
          signInWithPassword: vi.fn().mockResolvedValue({
            data: { user: { email: "admin@studiosenna.com.br" } },
            error: null,
          }),
        },
      };
      vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

      const req = createRequest({
        email: "admin@studiosenna.com.br",
        password: "StrongPassword123",
      });

      const res = await POST(req);
      expect(res.status).toBe(200);

      const json = await res.json();
      expect(json.email).toBe("admin@studiosenna.com.br");
      expect(json.role).toBe("admin");

      const cookie = res.cookies.get(STAFF_COOKIE);
      expect(cookie).toBeDefined();
      const tokenPayload = readStaffToken(cookie!.value);
      expect(tokenPayload?.role).toBe("admin");
    });

  it("deve retornar 401 para usuário autenticado no Supabase mas não cadastrado como barbeiro nem admin", async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: { email: "desconhecido@cliente.com" } },
          error: null,
        }),
      },
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const req = createRequest({
      email: "desconhecido@cliente.com",
      password: "Password123",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe("Acesso restrito à equipe.");
    expect(res.cookies.get(STAFF_COOKIE)).toBeUndefined();
  });

  it("deve retornar 401 quando as credenciais forem inválidas tanto no Supabase quanto no .env", async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null },
          error: new Error("Invalid login credentials"),
        }),
      },
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const req = createRequest({
      email: "admin@studiosenna.com.br",
      password: "SenhaErrada999",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe("E-mail ou senha inválidos.");
    expect(res.cookies.get(STAFF_COOKIE)).toBeUndefined();
  });

  it("deve retornar 401 de forma defensiva se resolveStaffRole lançar erro", async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: { email: "usuario@teste.com" } },
          error: null,
        }),
      },
    };
    vi.mocked(supabaseAdmin.getSupabaseAdmin).mockReturnValue(mockSupabase as any);

    const spy = vi.spyOn(staffCredentials, "resolveStaffRole").mockImplementation(() => {
      throw new Error("Perfil de staff não reconhecido");
    });

    const req = createRequest({
      email: "usuario@teste.com",
      password: "Password123",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe("Acesso restrito à equipe.");

    spy.mockRestore();
  });
});
