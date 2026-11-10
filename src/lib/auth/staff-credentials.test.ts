import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  normalizeEmail,
  isAllowedStaffEmail,
  verifyStaffLogin,
  isStaffLoginConfigured,
  resolveStaffRole,
  type ResolvedStaffAuth,
} from "./staff-credentials";
import type { Barber } from "@/lib/types";

describe("Auth: staff-credentials", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("resolveStaffRole (Pure RBAC Resolver)", () => {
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
        name: "Novo Barbeiro",
        slug: "novo-barbeiro",
        email: "barber2@studiosenna.com.br",
        phone: "11888888888",
        avatarUrl: null,
        active: true,
      },
    ];

    const adminEmail = "admin@studiosenna.com.br";

    it("deve atribuir role 'admin' para o gestor institucional", () => {
      const result: ResolvedStaffAuth = resolveStaffRole(
        "gestor@studiosenna.com.br",
        mockBarbers,
        adminEmail,
      );

      expect(result).toEqual({
        email: "gestor@studiosenna.com.br",
        role: "admin",
        barberId: undefined,
      });
    });

    it("deve atribuir role 'admin' e vincular barberId se o admin for também barbeiro cadastrado", () => {
      const result: ResolvedStaffAuth = resolveStaffRole(
        "senna@studiosenna.com.br",
        mockBarbers,
        "senna@studiosenna.com.br",
      );

      expect(result).toEqual({
        email: "senna@studiosenna.com.br",
        role: "admin",
        barberId: "senna",
      });
    });

    it("deve atribuir role 'admin' para o fundador Caio Miranda", () => {
      const result: ResolvedStaffAuth = resolveStaffRole(
        "caiomiranda979@gmail.com",
        [
          ...mockBarbers,
          {
            id: "senna",
            name: "Caio Miranda",
            slug: "senna",
            email: "caiomiranda979@gmail.com",
            phone: null,
            avatarUrl: null,
            active: true,
          },
        ],
        adminEmail,
      );

      expect(result).toEqual({
        email: "caiomiranda979@gmail.com",
        role: "admin",
        barberId: "senna",
      });
    });

    it("deve retornar role 'barbeiro' e barberId correto quando bater com barbeiro cadastrado não-admin", () => {
      const result: ResolvedStaffAuth = resolveStaffRole(
        "barber2@studiosenna.com.br",
        mockBarbers,
        adminEmail,
      );

      expect(result).toEqual({
        email: "barber2@studiosenna.com.br",
        role: "barbeiro",
        barberId: "barber-2",
      });
    });

    it("deve vincular ao barbeiro 1 ('senna') com role 'barbeiro' quando não for admin", () => {
      const result: ResolvedStaffAuth = resolveStaffRole(
        "SENNA@studiosenna.com.br",
        mockBarbers,
        "outro-admin@studiosenna.com.br",
      );

      expect(result).toEqual({
        email: "senna@studiosenna.com.br",
        role: "barbeiro",
        barberId: "senna",
      });
    });

    it("deve lançar erro quando o email for desconhecido", () => {
      expect(() => {
        resolveStaffRole(
          "desconhecido@outrodominio.com.br",
          mockBarbers,
          adminEmail,
        );
      }).toThrow("Perfil de staff não reconhecido");
    });
  });

  describe("verifyStaffLogin (Env-based Fallback)", () => {
    it("deve retornar true quando email e senha conferem com as variáveis de ambiente", () => {
      process.env.STAFF_EMAIL = "admin@studiosenna.com.br";
      process.env.STAFF_PASSWORD = "Password123";

      expect(isStaffLoginConfigured()).toBe(true);
      expect(
        verifyStaffLogin("admin@studiosenna.com.br", "Password123"),
      ).toBe(true);
    });

    it("deve retornar false em tempo constante quando a senha estiver errada", () => {
      process.env.STAFF_EMAIL = "admin@studiosenna.com.br";
      process.env.STAFF_PASSWORD = "Password123";

      expect(
        verifyStaffLogin("admin@studiosenna.com.br", "SenhaIncorreta999"),
      ).toBe(false);
    });

    it("deve retornar false sem lançar erro quando o email ou senha não estiverem configurados", () => {
      delete process.env.STAFF_EMAIL;
      delete process.env.STAFF_PASSWORD;

      expect(isStaffLoginConfigured()).toBe(false);
      expect(
        verifyStaffLogin("admin@studiosenna.com.br", "Password123"),
      ).toBe(false);
    });
  });
});
