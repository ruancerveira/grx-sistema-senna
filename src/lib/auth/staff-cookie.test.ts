import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  issueStaffToken,
  readStaffToken,
  requireStaffSession,
  STAFF_COOKIE,
} from "./staff-cookie";

const mockCookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

describe("Auth: staff-cookie", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      STAFF_SESSION_SECRET: "test-secret-at-least-32-chars-long-123456",
      STAFF_EMAIL: "admin@studiosenna.com.br",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("issueStaffToken & readStaffToken", () => {
    it("deve gravar barberId no payload do token quando fornecido", () => {
      const token = issueStaffToken(
        "barbeiro@studiosenna.com.br",
        "Barbeiro 2",
        "barbeiro",
        null,
        null,
        "barber-2",
      );

      expect(token).not.toBeNull();
      const payload = readStaffToken(token!);

      expect(payload).not.toBeNull();
      expect(payload?.email).toBe("barbeiro@studiosenna.com.br");
      expect(payload?.role).toBe("barbeiro");
      expect(payload?.barberId).toBe("barber-2");
    });

    it("deve emitir token para admin sem barberId", () => {
      const token = issueStaffToken(
        "admin@studiosenna.com.br",
        "Admin",
        "admin",
      );

      expect(token).not.toBeNull();
      const payload = readStaffToken(token!);

      expect(payload).not.toBeNull();
      expect(payload?.email).toBe("admin@studiosenna.com.br");
      expect(payload?.role).toBe("admin");
      expect(payload?.barberId).toBeUndefined();
    });

    it("deve retornar null ao tentar ler token corrompido ou adulterado", () => {
      const token = issueStaffToken(
        "admin@studiosenna.com.br",
        "Admin",
        "admin",
      );
      expect(token).not.toBeNull();

      const [body, mac] = token!.split(".");
      const tamperedToken = `${body}.invalidMac12345`;

      expect(readStaffToken(tamperedToken)).toBeNull();
    });
  });

  describe("requireStaffSession", () => {
    it("deve retornar sessão válida para barbeiro com seu respectivo barberId", async () => {
      const token = issueStaffToken(
        "barbeiro@studiosenna.com.br",
        "Barbeiro 2",
        "barbeiro",
        null,
        "11999999999",
        "barber-2",
      );

      mockCookieStore.get.mockReturnValue({
        name: STAFF_COOKIE,
        value: token!,
      });

      const session = await requireStaffSession();

      expect(session).not.toBeNull();
      expect(session?.email).toBe("barbeiro@studiosenna.com.br");
      expect(session?.role).toBe("barbeiro");
      expect(session?.barberId).toBe("barber-2");
      expect(session?.name).toBe("Barbeiro 2");
    });

    it("deve retornar sessão válida para o admin", async () => {
      const token = issueStaffToken(
        "admin@studiosenna.com.br",
        "Gestor Master",
        "admin",
      );

      mockCookieStore.get.mockReturnValue({
        name: STAFF_COOKIE,
        value: token!,
      });

      const session = await requireStaffSession();

      expect(session).not.toBeNull();
      expect(session?.email).toBe("admin@studiosenna.com.br");
      expect(session?.role).toBe("admin");
      expect(session?.barberId).toBeUndefined();
    });

    it("deve retornar null quando o cookie não estiver presente", async () => {
      mockCookieStore.get.mockReturnValue(undefined);

      const session = await requireStaffSession();
      expect(session).toBeNull();
    });

    it("deve retornar null quando o cookie contiver token inválido", async () => {
      mockCookieStore.get.mockReturnValue({
        name: STAFF_COOKIE,
        value: "token.invalido.corrompido",
      });

      const session = await requireStaffSession();
      expect(session).toBeNull();
    });
  });
});
