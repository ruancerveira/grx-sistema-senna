import { describe, it, expect, vi, beforeEach } from "vitest";
import { customerPreferredBarberSchema, customerPortalLookupSchema } from "./validation";
import { mapClient } from "./db/repositories/clients";
import type { RawClient } from "./db/repositories/core";

describe("Customer Preferred Barber Feature", () => {
  describe("Validation Schemas", () => {
    it("deve validar payload correto para seleção de barbeiro favorito", () => {
      const parsed = customerPreferredBarberSchema.safeParse({
        phone: "61999998888",
        barberId: "senna",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.phone).toBe("61999998888");
        expect(parsed.data.barberId).toBe("senna");
      }
    });

    it("deve rejeitar telefone inválido na seleção de barbeiro favorito", () => {
      const parsed = customerPreferredBarberSchema.safeParse({
        phone: "123",
        barberId: "senna",
      });
      expect(parsed.success).toBe(false);
    });

    it("deve rejeitar barberId vazio", () => {
      const parsed = customerPreferredBarberSchema.safeParse({
        phone: "61999998888",
        barberId: "   ",
      });
      expect(parsed.success).toBe(false);
    });

    it("deve aceitar preferredBarberId opcional no login do portal", () => {
      const parsed = customerPortalLookupSchema.safeParse({
        phone: "61999998888",
        name: "Cliente Teste",
        email: "teste@example.com",
        preferredBarberId: "barber-2",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.preferredBarberId).toBe("barber-2");
      }
    });
  });

  describe("Repository Mapping", () => {
    it("deve mapear preferredBarberId de RawClient corretamente", () => {
      const mockRaw: RawClient = {
        id: "cli-123",
        name: "Cliente VIP",
        phone: "61988887777",
        address: "Rua A",
        email: "vip@example.com",
        plan_id: null,
        default_price: 50,
        notes: null,
        custom_cuts: null,
        custom_beards: null,
        custom_eyebrows: null,
        plan_start_date: null,
        plan_end_date: null,
        plan_canceled_at: null,
        payment_method: null,
        fee_amount: null,
        net_price: null,
        preferred_barber_id: "barber-2",
        active: true,
        created_at: new Date().toISOString(),
      };

      const mapped = mapClient(mockRaw);
      expect(mapped.preferredBarberId).toBe("barber-2");
    });

    it("deve mapear preferredBarberId como null quando não preenchido", () => {
      const mockRaw: RawClient = {
        id: "cli-124",
        name: "Cliente Novo",
        phone: "61988886666",
        address: null,
        email: null,
        plan_id: null,
        default_price: 0,
        notes: null,
        custom_cuts: null,
        custom_beards: null,
        custom_eyebrows: null,
        plan_start_date: null,
        plan_end_date: null,
        plan_canceled_at: null,
        payment_method: null,
        fee_amount: null,
        net_price: null,
        preferred_barber_id: null,
        active: true,
        created_at: new Date().toISOString(),
      };

      const mapped = mapClient(mockRaw);
      expect(mapped.preferredBarberId).toBeNull();
    });
  });
});
