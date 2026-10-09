import { describe, it, expect, vi, beforeEach } from "vitest";
import { mapService, insertService, patchService, removeService } from "./services";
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
  chain.eq = vi.fn().mockResolvedValue({ data, error });
  return chain;
};

describe("Domain: Services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("mapService", () => {
    it("deve mapear os campos e converter tipos numéricos", () => {
      const raw = { id: "srv-1", barber_id: "senna", name: "Corte", price: "50.00", duration_min: "30", active: true };
      const srv = mapService(raw);
      expect(srv.price).toBe(50);
      expect(srv.durationMin).toBe(30);
      expect(srv.active).toBe(true);
    });
  });

  describe("insertService", () => {
    it("deve inserir o serviço mapeando camelCase para snake_case corretamente", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      await insertService("admin", { name: "Corte", price: 50, durationMin: 30, active: true, barberId: 'senna' });
      expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({ duration_min: 30 }));
      expect(chain.insert).toHaveBeenCalledWith(
        expect.objectContaining({ id: expect.stringMatching(/^srv-/), barber_id: "senna" }),
      );
      expect(core.writeAudit).toHaveBeenCalledWith("admin", "criar", "servico", null, expect.any(String));
    });
  });

  describe("patchService", () => {
    it("deve atualizar serviço chamando eq() corretamente e propagar barber_id se fornecido", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      await patchService("admin", "srv-1", { name: "Corte2", price: 55, durationMin: 40, active: true, barberId: "barber-2" });
      expect(chain.update).toHaveBeenCalledWith(expect.objectContaining({ name: "Corte2", barber_id: "barber-2" }));
      expect(chain.eq).toHaveBeenCalledWith("id", "srv-1");
    });
  });

  describe("removeService", () => {
    it("deve excluir o serviço pela api DB e logar auditoria", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({ from: () => chain } as any);
      
      await removeService("admin", "srv-1");
      expect(chain.delete).toHaveBeenCalled();
      expect(chain.eq).toHaveBeenCalledWith("id", "srv-1");
      expect(core.writeAudit).toHaveBeenCalledWith("admin", "excluir", "servico", "srv-1", "Serviço removido.");
    });
  });
});
