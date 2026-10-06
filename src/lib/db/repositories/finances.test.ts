import { describe, it, expect, vi, beforeEach } from "vitest";
import { savePaymentFeesConfig, insertExpense, insertPlan, listActivePlans } from "./finances";
import * as core from "./core";

vi.mock("./core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => { throw new Error(msg); }),
  writeAudit: vi.fn(),
}));

const makeChain = (data: any, error: any = null) => {
  const chain: any = {};
  chain.insert = vi.fn().mockResolvedValue({ data, error });
  chain.update = vi.fn().mockReturnValue(chain);
  chain.delete = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.neq = vi.fn().mockReturnValue(chain);
  chain.order = vi.fn().mockReturnValue(chain);
  chain.select = vi.fn().mockReturnValue(chain);
  chain.then = (fn: any) => Promise.resolve({ data, error }).then(fn);
  return chain;
};

describe("Domain: Finances", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("savePaymentFeesConfig", () => {
    it("deve deletar as taxas antigas e inserir as novas", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      const result = await savePaymentFeesConfig("admin", [
        { module: "shop", method: "credit", feePercentage: 5 }
      ]);
      
      expect(result.ok).toBe(true);
      expect(chain.delete).toHaveBeenCalled();
      expect(chain.insert).toHaveBeenCalledWith([{
        module: "shop", method: "credit", fee_percentage: 5
      }]);
    });
  });

  describe("insertExpense", () => {
    it("deve inserir despesa", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      await insertExpense("admin", {
        description: "Conta de Luz", amount: 150, kind: "fixa", category: "contas", date: "2024-01-01", recurring: true
      });
      
      expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({
        description: "Conta de Luz", amount: 150
      }));
    });
  });

  describe("insertPlan", () => {
    it("deve inserir plano e mapear camelCase para snake_case corretamente", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      await insertPlan("admin", {
        name: "Premium", description: "", price: 100, cutsPerMonth: 4, customPrice: false, active: true, benefits: [], startDate: null, endDate: null
      });
      
      expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({
        cuts_per_month: 4, custom_price: false
      }));
    });
  });

  describe("listActivePlans", () => {
    it("deve filtrar por barber_id quando informado", async () => {
      const chain = makeChain([{ id: "p1", name: "Plano Will", price: 100, benefits: [], active: true, custom_price: false, barber_id: "barber-2" }]);
      chain.order = vi.fn().mockReturnValue(chain);
      chain.select = vi.fn().mockReturnValue(chain);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);

      const plans = await listActivePlans("barber-2");
      expect(chain.eq).toHaveBeenCalledWith("barber_id", "barber-2");
      expect(plans).toHaveLength(1);
      expect(plans[0]?.name).toBe("Plano Will");
    });
  });
});
