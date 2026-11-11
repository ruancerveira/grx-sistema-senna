import { describe, it, expect, vi, beforeEach } from "vitest";
import { startInfinitePayCheckout } from "./client";
import { getInfinitePayLink, INFINITEPAY_PLAN_LINKS } from "./plan-links";

describe("InfinitePay Integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("getInfinitePayLink", () => {
    it("deve retornar o paymentLink direto do objeto quando existir", () => {
      const link = getInfinitePayLink({
        id: "plan-custom",
        paymentLink: "https://invoice.infinitepay.io/plans/studiosennaa/custom123",
      });
      expect(link).toBe("https://invoice.infinitepay.io/plans/studiosennaa/custom123");
    });

    it("deve resolver pelo mapa padrão para planos do catálogo", () => {
      const link = getInfinitePayLink("plan-corte-barba-2x");
      expect(link).toBe(INFINITEPAY_PLAN_LINKS["plan-corte-barba-2x"]);
      expect(link).toContain("infinitepay.io");
    });

    it("deve retornar null para plano desconhecido sem paymentLink", () => {
      const link = getInfinitePayLink("plan-inexistente");
      expect(link).toBeNull();
    });
  });

  describe("startInfinitePayCheckout", () => {
    it("deve chamar /api/infinitepay/create-checkout e retornar URL em caso de sucesso", async () => {
      const fakeUrl = "https://invoice.infinitepay.io/plans/studiosennaa/test";
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ url: fakeUrl }),
      } as unknown as Response);

      const result = await startInfinitePayCheckout({
        plan: { id: "plan-corte-barba-2x" },
        customerEmail: "cliente@teste.com",
        customerName: "João Silva",
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.url).toBe(fakeUrl);
      }
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/infinitepay/create-checkout",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    it("deve tratar erro retornado pela API", async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Plano inativo" }),
      } as unknown as Response);

      const result = await startInfinitePayCheckout({
        plan: { id: "plan-corte-barba-2x" },
        customerEmail: "cliente@teste.com",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe("Plano inativo");
      }
    });

    it("deve capturar falha de rede defensivamente", async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error("Network offline"));

      const result = await startInfinitePayCheckout({
        plan: { id: "plan-corte-barba-2x" },
        customerEmail: "cliente@teste.com",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("Falha de rede");
      }
    });
  });
});
