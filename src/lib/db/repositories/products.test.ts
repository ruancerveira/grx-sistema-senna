import { describe, it, expect, vi, beforeEach } from "vitest";
import { mapProduct, mapSale, sellProduct, insertProduct, removeProduct } from "./products";
import * as core from "./core";

vi.mock("./core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => { throw new Error(msg); }),
  writeAudit: vi.fn(),
}));

const makeChain = (data: any, error: any = null) => {
  const chain: any = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.insert = vi.fn().mockResolvedValue({ data, error });
  chain.update = vi.fn().mockReturnValue(chain);
  chain.delete = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockResolvedValue({ data, error });
  chain.rpc = vi.fn().mockResolvedValue({ data, error });
  return chain;
};

describe("Domain: Products & Sales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Mappers", () => {
    it("deve mapear Product convertendo os tipos do banco", () => {
      const raw = { id: "p-1", name: "Pomada", category: "produto", cost_price: "20.00", sale_price: "40.00", stock: "10", min_stock: "2", active: true, created_at: "2023-01-01" };
      const prod = mapProduct(raw as any);
      expect(prod.stock).toBe(10);
      expect(prod.salePrice).toBe(40);
    });

    it("deve mapear Sale resolvendo timestamps fallback", () => {
      const raw = { id: "s-1", product_id: "p-1", quantity: "2", unit_cost: "20", unit_price: "40", payment_method: null, fee_amount: null, net_price: "80", sold_at: null, created_at: "2023-01-01" };
      const sale = mapSale(raw);
      expect(sale.paymentMethod).toBe("balcao"); // Default
      expect(sale.soldAt).toBe("2023-01-01");
      expect(sale.netPrice).toBe(80);
    });
  });

  describe("sellProduct", () => {
    it("deve estourar erro (fail) se o estoque for insuficiente e não chamar RPC", async () => {
      const chain = makeChain({ name: "Pomada", sale_price: 40, cost_price: 20, stock: 2 });
      vi.mocked(core.admin).mockReturnValue({
        from: () => chain,
        rpc: chain.rpc
      } as any);

      await expect(sellProduct("admin", "p-1", 5, "dinheiro"))
        .rejects.toThrow("Estoque insuficiente: restam 2 unidade(s).");
      
      expect(chain.rpc).not.toHaveBeenCalled();
    });

    it("deve processar venda com RPC se houver estoque e logar em auditoria", async () => {
      const chain = makeChain({ name: "Pomada", sale_price: 40, cost_price: 20, stock: 10 });
      vi.mocked(core.admin).mockReturnValue({
        from: () => chain,
        rpc: chain.rpc
      } as any);

      const res = await sellProduct("admin", "p-1", 2, "dinheiro");
      expect(res.ok).toBe(true);
      expect(chain.rpc).toHaveBeenCalledWith("sell_product_stock", expect.objectContaining({
        p_id: "p-1", p_qty: 2
      }));
      expect(core.writeAudit).toHaveBeenCalledWith("admin", "criar", "venda", "p-1", expect.any(String));
    });

    it("deve executar o fallback (update + insert manual) se a RPC falhar por qualquer motivo", async () => {
      const chain = makeChain({ name: "Pomada", sale_price: 40, cost_price: 20, stock: 10 });
      chain.rpc = vi.fn().mockResolvedValue({ error: new Error("RPC Error Fake") });
      // update eq
      const updateChain = makeChain(null);
      chain.update = vi.fn().mockReturnValue(updateChain);
      
      vi.mocked(core.admin).mockReturnValue({
        from: () => chain,
        rpc: chain.rpc
      } as any);

      // Bloquear console.warn temporariamente
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const res = await sellProduct("admin", "p-1", 2, "pix");
      
      expect(res.ok).toBe(true);
      expect(warnSpy).toHaveBeenCalledWith("[sellProduct] RPC falhou, executando fallback direto:", expect.any(Error));
      
      // Fallback disparado:
      expect(chain.update).toHaveBeenCalledWith({ stock: 8 });
      expect(updateChain.eq).toHaveBeenCalledWith("id", "p-1");
      expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({ quantity: 2, payment_method: "pix", net_price: 80 }));

      warnSpy.mockRestore();
    });
  });

  describe("removeProduct", () => {
    it("deve deletar o produto diretamente se não houver histórico de vendas", async () => {
      const salesChain: any = {};
      salesChain.select = vi.fn().mockReturnValue(salesChain);
      salesChain.eq = vi.fn().mockReturnValue(salesChain);
      salesChain.limit = vi.fn().mockResolvedValue({ data: [], error: null });

      const productsChain: any = {};
      const eqDelete = vi.fn().mockResolvedValue({ error: null });
      productsChain.delete = vi.fn().mockReturnValue({ eq: eqDelete });

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "sales") return salesChain;
          return productsChain;
        }),
      } as any);

      await removeProduct("admin", "p-sem-vendas");

      expect(productsChain.delete).toHaveBeenCalled();
      expect(eqDelete).toHaveBeenCalledWith("id", "p-sem-vendas");
      expect(core.writeAudit).toHaveBeenCalledWith("admin", "excluir", "produto", "p-sem-vendas", "Produto removido.");
    });

    it("deve desativar o produto (active: false) se houver histórico de vendas para preservar integridade contábil", async () => {
      const salesChain: any = {};
      salesChain.select = vi.fn().mockReturnValue(salesChain);
      salesChain.eq = vi.fn().mockReturnValue(salesChain);
      salesChain.limit = vi.fn().mockResolvedValue({ data: [{ id: "sale-1" }], error: null });

      const productsChain: any = {};
      const eqUpdate = vi.fn().mockResolvedValue({ error: null });
      productsChain.update = vi.fn().mockReturnValue({ eq: eqUpdate });

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "sales") return salesChain;
          return productsChain;
        }),
      } as any);

      await removeProduct("admin", "p-com-vendas");

      expect(productsChain.update).toHaveBeenCalledWith({ active: false });
      expect(eqUpdate).toHaveBeenCalledWith("id", "p-com-vendas");
      expect(core.writeAudit).toHaveBeenCalledWith(
        "admin",
        "excluir",
        "produto",
        "p-com-vendas",
        "Produto desativado (histórico de vendas preservado).",
      );
    });
  });
});
