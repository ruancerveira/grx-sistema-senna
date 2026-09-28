import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  mapAppointment,
  mapClosure,
  mapOccupancy,
  bookPublic,
  cancelCustomerAppointment,
  rescheduleCustomerAppointment,
  setAppointmentStatus,
  insertAgendaClosure,
} from "./appointments";
import * as core from "./core";

vi.mock("./core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => { throw new Error(msg); }),
  writeAudit: vi.fn(),
  safeNotify: vi.fn(),
}));

const makeChain = (data: any, error: any = null) => {
  const chain: any = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.in = vi.fn().mockReturnValue(chain);
  chain.update = vi.fn().mockReturnValue(chain);
  chain.delete = vi.fn().mockReturnValue(chain);
  chain.insert = vi.fn().mockResolvedValue({ data, error });
  chain.single = vi.fn().mockResolvedValue({ data, error });
  chain.maybeSingle = vi.fn().mockResolvedValue({ data, error });
  chain.then = (res: any) => Promise.resolve({ data, error }).then(res);
  return chain;
};

describe("Domain: Appointments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("bookPublic (Portal)", () => {
    it("deve bloquear o agendamento em caso de conflito no banco (unique constraint) e não enviar notificação", async () => {
      const chainWithConflict = makeChain(null, { message: "duplicate key violates unique constraint" });
      const clientChain = makeChain([{ id: "cli-1", phone: "11999999999", name: "Cliente" }]);
      const serviceChain = makeChain({ price: 50 });
      
      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          if (table === "appointments") return chainWithConflict;
        }
      } as any);

      const result = await bookPublic({ name: "Ruan", phone: "11999999999", serviceId: "srv-1", date: "2024-01-01", time: "10:00" });
      
      expect(result.ok).toBe(false);
      expect((result as any).error).toContain("Esse horário acabou de ser ocupado");
      expect(core.safeNotify).not.toHaveBeenCalled();
    });

    it("deve confirmar o agendamento e disparar notificações push/sms em caso de sucesso", async () => {
      const chainSuccess = makeChain(null, null);
      const clientChain = makeChain([{ id: "cli-1", phone: "11999999999", name: "Cliente" }]);
      const serviceChain = makeChain({ price: 50 });
      
      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          if (table === "appointments") return chainSuccess;
        }
      } as any);

      const result = await bookPublic({ name: "Ruan", phone: "11999999999", serviceId: "srv-1", date: "2024-01-01", time: "10:00" });
      
      expect(result.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledTimes(2);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ title: "🎉 Corte Agendado com Sucesso!" }));
    });
  });

  describe("cancelCustomerAppointment", () => {
    it("deve alterar status para cancelado e notificar a equipe gerencial", async () => {
      const apptChain = makeChain({ clients: { name: "Ruan", phone: "119" } });
      const updateChain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "appointments") {
            return {
              select: vi.fn().mockReturnValue(apptChain),
              update: vi.fn().mockReturnValue(updateChain)
            };
          }
        }
      } as any);

      const result = await cancelCustomerAppointment("app-123", "119");
      expect(result.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ category: "system", title: "❌ Cancelamento" }));
    });
  });

  describe("rescheduleCustomerAppointment", () => {
    it("deve remarcar a data/hora e notificar cliente e gerência", async () => {
      const selectChain = makeChain({ clients: { name: "Ruan", phone: "11999999999" } });
      const updateChain = makeChain(null, null);
      
      vi.mocked(core.admin).mockReturnValue({
        from: () => ({ select: vi.fn().mockReturnValue(selectChain), update: vi.fn().mockReturnValue(updateChain) })
      } as any);

      const result = await rescheduleCustomerAppointment({ appointmentId: "app-123", phone: "11999999999", date: "2024-02-02", time: "11:00", serviceId: "srv-1" });
      expect(result.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledTimes(2);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ title: "🔄 Horário Remarcado com Sucesso!" }));
    });
  });

  describe("setAppointmentStatus", () => {
    it("deve disparar safeNotify para o cliente somente quando o status for mudado para concluido", async () => {
      const updateChain = makeChain(null, null);
      
      vi.mocked(core.admin).mockImplementation(() => {
        return {
          from: (table: string) => {
            if (table === "payment_fees_config") return makeChain({ fee_percentage: 5 });
            if (table === "appointments") {
              return { 
                select: vi.fn().mockReturnValue(makeChain({ clients: { name: "Ruan", phone: "11999999999" } })), 
                update: vi.fn().mockReturnValue(updateChain) 
              };
            }
            return makeChain(null, null);
          }
        } as any;
      });

      await setAppointmentStatus("admin", "app-1", "concluido", "dinheiro");
      
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ title: "💈 Atendimento Concluído!", recipientId: "11999999999" }));
    });
  });
});
