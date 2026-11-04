import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  mapAppointment,
  mapClosure,
  mapOccupancy,
  insertAppointment,
  bookPublic,
  listAvailableStarts,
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

vi.mock("./barbers", () => ({
  findBarber: vi.fn().mockImplementation((id: string) => {
    if (id === "inactive-barber") return Promise.resolve({ id: "inactive-barber", name: "Inativo", active: false });
    if (id === "non-existent") return Promise.resolve(null);
    return Promise.resolve({ id: id || "senna", name: "Barbeiro", active: true });
  }),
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
      expect(chainSuccess.insert).toHaveBeenCalledWith(expect.objectContaining({ barber_id: "senna" }));
      expect(core.safeNotify).toHaveBeenCalledTimes(2);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ title: "🎉 Corte Agendado com Sucesso!" }));
    });

    it("deve salvar barberId customizado quando informado no bookPublic", async () => {
      const chainSuccess = makeChain(null, null);
      const clientChain = makeChain([{ id: "cli-1", phone: "11999999999", name: "Cliente" }]);
      const serviceChain = makeChain({ price: 50, barber_id: "barber-2" });
      
      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          if (table === "appointments") return chainSuccess;
        }
      } as any);

      const result = await bookPublic({
        name: "Ruan",
        phone: "11999999999",
        serviceId: "srv-1",
        date: "2024-01-01",
        time: "10:00",
        barberId: "barber-2",
      });
      
      expect(result.ok).toBe(true);
      expect(chainSuccess.insert).toHaveBeenCalledWith(expect.objectContaining({ barber_id: "barber-2" }));
    });

    it("deve rejeitar agendamento se o barbeiro não existir ou estiver inativo", async () => {
      const result = await bookPublic({
        name: "Ruan",
        phone: "11999999999",
        serviceId: "srv-1",
        date: "2024-01-01",
        time: "10:00",
        barberId: "inactive-barber",
      });

      expect(result.ok).toBe(false);
      expect((result as any).error).toContain("Profissional não disponível");
    });

    it("deve rejeitar agendamento se o serviço não pertencer ao barbeiro selecionado", async () => {
      const clientChain = makeChain([{ id: "cli-1", phone: "11999999999", name: "Cliente" }]);
      const serviceChain = makeChain({ price: 50, barber_id: "barber-2", active: true });

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          return makeChain(null, null);
        },
      } as any);

      const result = await bookPublic({
        name: "Ruan",
        phone: "11999999999",
        serviceId: "srv-1",
        date: "2024-01-01",
        time: "10:00",
        barberId: "senna",
      });

      expect(result.ok).toBe(false);
      expect((result as any).error).toContain("não pertence ao profissional escolhido");
    });
  });

  describe("cancelCustomerAppointment", () => {
    it("deve alterar status para cancelado e notificar a equipe gerencial quando o telefone coincide", async () => {
      const apptChain = makeChain({ barber_id: "senna", clients: { name: "Ruan", phone: "11999999999" } });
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

      const result = await cancelCustomerAppointment("app-123", "11999999999");
      expect(result.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ category: "system", title: "❌ Cancelamento" }));
    });

    it("deve rejeitar cancelamento se o telefone informado divergir do telefone do cliente do agendamento", async () => {
      const apptChain = makeChain({ barber_id: "senna", clients: { name: "Ruan", phone: "11999999999" } });
      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "appointments") {
            return {
              select: vi.fn().mockReturnValue(apptChain),
              update: vi.fn().mockReturnValue(makeChain(null, null))
            };
          }
        }
      } as any);

      const result = await cancelCustomerAppointment("app-123", "11888888888");
      expect(result.ok).toBe(false);
      expect((result as any).error).toContain("não pertence ao cliente");
    });
  });

  describe("rescheduleCustomerAppointment", () => {
    it("deve remarcar a data/hora e notificar cliente e gerência quando o telefone coincide e horário está livre", async () => {
      const selectChain = makeChain({ barber_id: "senna", clients: { name: "Ruan", phone: "11999999999" } });
      const updateChain = makeChain(null, null);
      
      vi.mocked(core.admin).mockReturnValue({
        from: () => ({ select: vi.fn().mockReturnValue(selectChain), update: vi.fn().mockReturnValue(updateChain) })
      } as any);

      const result = await rescheduleCustomerAppointment({ appointmentId: "app-123", phone: "11999999999", date: "2024-02-02", time: "11:00", serviceId: "srv-1" });
      expect(result.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledTimes(2);
      expect(core.safeNotify).toHaveBeenCalledWith(expect.objectContaining({ title: "🔄 Horário Remarcado com Sucesso!" }));
    });

    it("deve rejeitar remarcação se o telefone informado divergir do agendamento", async () => {
      const selectChain = makeChain({ barber_id: "senna", clients: { name: "Ruan", phone: "11999999999" } });
      
      vi.mocked(core.admin).mockReturnValue({
        from: () => ({ select: vi.fn().mockReturnValue(selectChain) })
      } as any);

      const result = await rescheduleCustomerAppointment({ appointmentId: "app-123", phone: "11888888888", date: "2024-02-02", time: "11:00", serviceId: "srv-1" });
      expect(result.ok).toBe(false);
      expect((result as any).error).toContain("não pertence ao cliente");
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

    it("liquida agendamento e baixa estoque dos produtos selecionados em transação composta", async () => {
      const apptUpdateChain = makeChain(null, null);
      const productUpdateChain = makeChain(null, null);
      const salesInsertChain = makeChain(null, null);

      const mockProducts = [
        { id: "prod-pomada", name: "Pomada Modeladora", stock: 10, cost_price: 15, sale_price: 35 },
      ];

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "payment_fees_config") return makeChain({ fee_percentage: 0 });
          if (table === "products") {
            return {
              select: vi.fn().mockReturnValue({
                in: vi.fn().mockResolvedValue({ data: mockProducts, error: null }),
              }),
              update: vi.fn().mockReturnValue(productUpdateChain),
            };
          }
          if (table === "sales") {
            return salesInsertChain;
          }
          if (table === "appointments") {
            return {
              select: vi.fn().mockReturnValue(makeChain({ price: 50, list_price: 50, barber_id: "barber-2", clients: { name: "Pedro", phone: "11999999999" } })),
              update: vi.fn().mockReturnValue(apptUpdateChain),
            };
          }
          return makeChain(null, null);
        },
      } as any);

      await setAppointmentStatus("admin", "app-1", "concluido", "pix", [
        { productId: "prod-pomada", quantity: 2 },
      ]);

      // Verifica baixa no estoque (10 - 2 = 8)
      expect(productUpdateChain.eq).toHaveBeenCalledWith("id", "prod-pomada");
      // Verifica inserção da venda atribuída ao barbeiro do agendamento
      expect(salesInsertChain.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          product_id: "prod-pomada",
          quantity: 2,
          barber_id: "barber-2",
          payment_method: "pix",
          net_price: 70, // 35 * 2
        }),
      );
    });

    it("bloqueia fechamento com produto se estoque for insuficiente", async () => {
      const mockProducts = [
        { id: "prod-cerveja", name: "Cerveja Heineken", stock: 1, cost_price: 5, sale_price: 12 },
      ];

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "products") {
            return {
              select: vi.fn().mockReturnValue({
                in: vi.fn().mockResolvedValue({ data: mockProducts, error: null }),
              }),
            };
          }
          return makeChain(null, null);
        },
      } as any);

      await expect(
        setAppointmentStatus("admin", "app-1", "concluido", "pix", [
          { productId: "prod-cerveja", quantity: 3 },
        ]),
      ).rejects.toThrow(/Estoque insuficiente/);
    });
  });

  describe("insertAppointment", () => {
    it("deve atribuir barber_id 'senna' por padrão quando não especificado", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({
        from: () => chain,
      } as any);

      await insertAppointment("admin", {
        clientId: "cli-1",
        serviceId: "srv-1",
        date: "2024-05-10",
        time: "14:00",
        price: 50,
        status: "agendado",
        notes: null,
      });

      expect(chain.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          barber_id: "senna",
          client_id: "cli-1",
        })
      );
    });

    it("deve respeitar barberId customizado quando fornecido", async () => {
      const chain = makeChain(null, null);
      vi.mocked(core.admin).mockReturnValue({
        from: () => chain,
      } as any);

      await insertAppointment("admin", {
        clientId: "cli-1",
        serviceId: "srv-1",
        date: "2024-05-10",
        time: "14:00",
        price: 50,
        status: "agendado",
        notes: null,
        barberId: "barber-2",
      } as any);

      expect(chain.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          barber_id: "barber-2",
          client_id: "cli-1",
        })
      );
    });
  });

  describe("listAvailableStarts", () => {
    it("deve consultar agendamentos filtrando por barber_id 'senna' por padrão", async () => {
      const selectChain = makeChain([]);
      vi.mocked(core.admin).mockReturnValue({
        from: () => selectChain,
      } as any);

      await listAvailableStarts("2024-05-10");

      expect(selectChain.eq).toHaveBeenCalledWith("date", "2024-05-10");
      expect(selectChain.eq).toHaveBeenCalledWith("barber_id", "senna");
      expect(selectChain.in).toHaveBeenCalledWith("status", ["agendado", "confirmado"]);
    });

    it("deve consultar agendamentos filtrando pelo barberId customizado quando especificado", async () => {
      const selectChain = makeChain([]);
      vi.mocked(core.admin).mockReturnValue({
        from: () => selectChain,
      } as any);

      await listAvailableStarts("2024-05-10", "barber-2");

      expect(selectChain.eq).toHaveBeenCalledWith("date", "2024-05-10");
      expect(selectChain.eq).toHaveBeenCalledWith("barber_id", "barber-2");
    });
  });

  describe("Mappers", () => {
    it("deve mapear barber_id customizado corretamente", () => {
      const mapped = mapAppointment({
        id: "app-1",
        client_id: "cli-1",
        barber_id: "barber-2",
        service_id: "srv-1",
        date: "2024-05-10",
        time: "14:00",
        price: 50,
        list_price: 50,
        price_kind: "avulso",
        status: "agendado",
        notes: null,
        payment_method: null,
        fee_amount: null,
        net_price: null,
        created_at: "2024-05-10T10:00:00Z",
      });
      expect(mapped.barberId).toBe("barber-2");
    });

    it("deve aplicar fallback 'senna' quando barber_id for nulo ou indefinido", () => {
      const mapped = mapAppointment({
        id: "app-1",
        client_id: "cli-1",
        barber_id: null,
        service_id: "srv-1",
        date: "2024-05-10",
        time: "14:00",
        price: 50,
        list_price: 50,
        price_kind: "avulso",
        status: "agendado",
        notes: null,
        payment_method: null,
        fee_amount: null,
        net_price: null,
        created_at: "2024-05-10T10:00:00Z",
      });
      expect(mapped.barberId).toBe("senna");
    });
  });
});
