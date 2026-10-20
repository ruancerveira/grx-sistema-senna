import { describe, it, expect, vi, beforeEach } from "vitest";
import { sellPlan, cancelSubscriptionStaff, upsertSubscription, cancelCustomerPlan, listSubscriptions } from "./subscriptions";
import * as core from "./core";


vi.mock("./core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => { throw new Error(msg); }),
  writeAudit: vi.fn(),
safeNotify: vi.fn(),
}));

const makeChain = (data: any, error: any = null) => {
  const chain: any = {};
  chain.select = vi.fn().mockImplementation(() => {
    // Se a query terminar em select e receber await diretamente, simular retorno:
    const promise = Promise.resolve({ data, error });
    // Mas também suportar chaining:
    Object.assign(promise, chain);
    return promise;
  });
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.in = vi.fn().mockReturnValue(chain);
  chain.order = vi.fn().mockReturnValue(chain);
  chain.or = vi.fn().mockReturnValue(chain);
  chain.ilike = vi.fn().mockReturnValue(chain);
  chain.insert = vi.fn().mockResolvedValue({ data, error });
  chain.update = vi.fn().mockReturnValue(chain);
  chain.upsert = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockResolvedValue({ data, error });
  chain.maybeSingle = vi.fn().mockResolvedValue({ data, error });
  chain.then = (onFulfilled?: any, onRejected?: any) =>
    Promise.resolve({ data, error }).then(onFulfilled, onRejected);

  return chain;
};


describe("Domain: Subscriptions & MP", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("sellPlan (Atribuição de Plano via Painel Staff)", () => {
    it("deve vincular o plano ao cliente calculando as taxas baseado no payment config ativo", async () => {
      // Mock do plano e config de taxas (fee)
      const planChain = makeChain({ price: 100 });
      const feeChain = makeChain({ fee_percentage: 10 });
      const clientChain = makeChain(null, null);

      vi.mocked(core.admin).mockImplementation(() => {
        return {
          from: (table: string) => {
            if (table === "plans") return planChain;
            if (table === "payment_fees_config") return feeChain;
            if (table === "clients") return clientChain;
            return makeChain(null, null);
          }
        } as any;
      });

      const res = await sellPlan("admin", "cli-123", "plan-456", "credit");
      
      expect(res.ok).toBe(true);
      expect(clientChain.update).toHaveBeenCalledWith(expect.objectContaining({
        plan_id: "plan-456",
        payment_method: "credit",
        fee_amount: 10, // 10% de 100 = 10
        net_price: 90,  // 100 - 10 = 90
        plan_canceled_at: null,
        plan_start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        plan_end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }));
      expect(clientChain.eq).toHaveBeenCalledWith("id", "cli-123");
    });
  });

  describe("upsertSubscription (Receptor de Webhook MP)", () => {
    it("deve inserir ou atualizar dados da assinatura vindo do webhook mapeando corretamente para snake_case e inserindo histórico", async () => {
      const chain = makeChain(null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);

      // Simulamos um payload complexo do webhook
      await upsertSubscription({
        barberId: "b-1", 
        planId: "p-1", 
        mpPreapprovalId: "pre-1234", 
        status: "authorized", 
        amount: 199.90,
        customerEmail: "cliente@mercado.com",
        customerPhone: "11999999999",
        mpPayerId: "payer-01",
        nextPaymentDate: "2024-12-01T00:00:00Z",
        startDate: "2024-11-01T00:00:00Z"
      });

      expect(chain.upsert).toHaveBeenCalledWith(expect.objectContaining({
        barber_id: "b-1",
        plan_id: "p-1",
        mp_preapproval_id: "pre-1234",
        status: "authorized",
        amount: 199.90,
        customer_email: "cliente@mercado.com",
        customer_phone: "11999999999",
        mp_payer_id: "payer-01",
        next_payment_date: "2024-12-01T00:00:00Z",
        start_date: "2024-11-01T00:00:00Z"
      }), { onConflict: "mp_preapproval_id" });
    });
  });

  describe("cancelCustomerPlan (Autoatendimento)", () => {
    it("deve rejeitar cancelamento se o cliente fornecer numero inexistente", async () => {
      const clientChain = makeChain([{ id: "cli-1", phone: "11988887777" }]); // Digitos corretos: 7777
      vi.mocked(core.admin).mockReturnValue({ from: () => clientChain } as any);

      const res = await cancelCustomerPlan("21900000000");
      expect(res.ok).toBe(false);
      expect((res as any).error).toMatch(/Cliente não encontrado/);
      expect(clientChain.update).not.toHaveBeenCalled();
    });

    it("deve aplicar cancelamento e setar plan_canceled_at se o numero existir", async () => {
      const clientChain = makeChain([{ id: "cli-1", phone: "11988887777" }]);
      vi.mocked(core.admin).mockReturnValue({ from: () => clientChain } as any);

      const res = await cancelCustomerPlan("11988887777");
      expect(res.ok).toBe(true);
      expect(clientChain.update).toHaveBeenCalledWith(expect.objectContaining({
        plan_canceled_at: expect.any(String)
      }));
    });
  });

  describe("cancelSubscriptionStaff", () => {
    it("deve cancelar assinatura Mercado Pago marcando status canceled na tabela base", async () => {
      const subChain = makeChain({ id: "sub-1", customer_email: "ruan@test.com" });
      const clientChain = makeChain(null);

      vi.mocked(core.admin).mockImplementation(() => {
        return {
          from: (table: string) => {
            if (table === "subscriptions") return subChain;
            if (table === "clients") return clientChain;
            return makeChain(null);
          }
        } as any;
      });

      const res = await cancelSubscriptionStaff("admin", { type: "mercadopago", targetId: "preapproval_123" });
      
      expect(res.ok).toBe(true);
      expect(subChain.update).toHaveBeenCalledWith(expect.objectContaining({ status: "canceled" }));
      expect(clientChain.ilike).toHaveBeenCalledWith("email", "ruan@test.com"); 
    });

    it("deve rejeitar cancelamento quando barbeiro tentar cancelar assinatura de outro barbeiro", async () => {
      const subChain = makeChain({ id: "sub-caio", barber_id: "senna", customer_email: "caio_cliente@test.com" });
      vi.mocked(core.admin).mockImplementation(() => {
        return {
          from: (table: string) => {
            if (table === "subscriptions") return subChain;
            return makeChain(null);
          }
        } as any;
      });

      // Will tenta cancelar assinatura do Caio
      const res = await cancelSubscriptionStaff("Will Senna", { type: "mercadopago", targetId: "sub-caio" }, "barber-2");
      expect(res.ok).toBe(false);
      expect((res as any).error).toContain("outro profissional");
      expect(subChain.update).not.toHaveBeenCalled();
    });

    it("deve permitir Caio cancelar assinatura legada que tenha barber_id = barbearia-caio", async () => {
      const subChain = makeChain({ id: "sub-legada", barber_id: "barbearia-caio", customer_email: "legado@test.com" });
      const clientChain = makeChain(null);
      vi.mocked(core.admin).mockImplementation(() => {
        return {
          from: (table: string) => {
            if (table === "subscriptions") return subChain;
            if (table === "clients") return clientChain;
            return makeChain(null);
          }
        } as any;
      });

      const res = await cancelSubscriptionStaff("Caio Miranda", { type: "mercadopago", targetId: "sub-legada" }, "senna");
      expect(res.ok).toBe(true);
      expect(subChain.update).toHaveBeenCalledWith(expect.objectContaining({ status: "canceled" }));
    });
  });

  describe("listSubscriptions com Alias", () => {
    it("deve buscar assinaturas com alias in('senna', 'barbearia-caio') quando barberId for 'senna' e normalizar barberId para 'senna'", async () => {
      const mockRows = [
        { id: "sub-1", barber_id: "barbearia-caio", plan_id: "p-1", amount: 100, status: "active", created_at: "2026-01-01", customer_phone: "11999999999" },
        { id: "sub-2", barber_id: "senna", plan_id: "p-2", amount: 150, status: "active", created_at: "2026-02-01" },
      ];
      const chain = makeChain(mockRows);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);

      const result = await listSubscriptions("senna");

      expect(chain.in).toHaveBeenCalledWith("barber_id", ["senna", "barbearia-caio"]);
      expect(result).toHaveLength(2);
      expect(result[0].barberId).toBe("senna"); // Normalizado de 'barbearia-caio' para 'senna'
      expect(result[0].customerPhone).toBe("11999999999");
      expect(result[1].barberId).toBe("senna");
    });
  });
});

