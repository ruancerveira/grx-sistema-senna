import { describe, it, expect, vi, beforeEach } from "vitest";
import { bookPublic, cancelCustomerAppointment, rescheduleCustomerAppointment } from "@/lib/db/repositories/appointments";
import * as core from "@/lib/db/repositories/core";
import * as barbersRepo from "@/lib/db/repositories/barbers";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import * as repo from "@/lib/db/repo";
import * as supabaseAdmin from "@/lib/supabase/admin";

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: vi.fn(),
}));

vi.mock("@/lib/db/repositories/core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => { throw new Error(msg); }),
  writeAudit: vi.fn(),
  safeNotify: vi.fn(),
}));

vi.mock("@/lib/db/repositories/barbers", () => ({
  findBarber: vi.fn(),
  listBarbers: vi.fn(),
}));

vi.mock("@/lib/db/repo", () => ({
  loadSnapshot: vi.fn(),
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

describe("Fase 7: Notificações, Web Push e Lembretes por Barbeiro, AXON", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Web Push e Notificações por Barbeiro em Agendamentos", () => {
    it("deve direcionar notificação push ao Will Senna quando o agendamento for para ele", async () => {
      vi.mocked(barbersRepo.findBarber).mockImplementation(async (id: string) => {
        if (id === "barber-2") {
          return { id: "barber-2", name: "Will Senna", slug: "will-senna", email: "willsenna7@gmail.com", phone: null, avatarUrl: null, active: true };
        }
        return { id: "senna", name: "Studio Senna", slug: "senna", email: "caiomiranda979@gmail.com", phone: null, avatarUrl: null, active: true };
      });

      const clientChain = makeChain([{ id: "cli-1", phone: "11999999999", name: "Carlos Cliente" }]);
      const serviceChain = makeChain({ price: 60, barber_id: "barber-2" });
      const insertApptChain = makeChain(null, null);

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          if (table === "appointments") return insertApptChain;
          return makeChain(null, null);
        },
      } as any);

      const res = await bookPublic({
        name: "Carlos Cliente",
        phone: "11999999999",
        serviceId: "srv-1",
        date: "2026-10-01",
        time: "14:00",
        barberId: "barber-2",
      });

      expect(res.ok).toBe(true);
      expect(core.safeNotify).toHaveBeenCalledTimes(2);

      // Notificação do staff deve ser direcionada ao email do Will Senna
      expect(core.safeNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientType: "manager",
          recipientId: "willsenna7@gmail.com",
          title: "✂️ Novo Agendamento!",
          body: expect.stringContaining("Will Senna"),
        }),
      );

      // Notificação do cliente deve mencionar o nome do Will Senna
      expect(core.safeNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientType: "client",
          recipientId: "11999999999",
          title: "🎉 Corte Agendado com Sucesso!",
          body: expect.stringContaining("com Will Senna foi confirmado"),
        }),
      );
    });

    it("deve direcionar notificação push ao Caio (Studio Senna) quando o agendamento for para ele", async () => {
      vi.mocked(barbersRepo.findBarber).mockImplementation(async (id: string) => {
        if (id === "barber-2") {
          return { id: "barber-2", name: "Will Senna", slug: "will-senna", email: "willsenna7@gmail.com", phone: null, avatarUrl: null, active: true };
        }
        return { id: "senna", name: "Studio Senna", slug: "senna", email: "caiomiranda979@gmail.com", phone: null, avatarUrl: null, active: true };
      });

      const clientChain = makeChain([{ id: "cli-2", phone: "11988888888", name: "Marcos Cliente" }]);
      const serviceChain = makeChain({ price: 40 });
      const insertApptChain = makeChain(null, null);

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "clients") return clientChain;
          if (table === "services") return serviceChain;
          if (table === "appointments") return insertApptChain;
          return makeChain(null, null);
        },
      } as any);

      const res = await bookPublic({
        name: "Marcos Cliente",
        phone: "11988888888",
        serviceId: "srv-2",
        date: "2026-10-01",
        time: "15:00",
        barberId: "senna",
      });

      expect(res.ok).toBe(true);

      // Staff Caio
      expect(core.safeNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientType: "manager",
          recipientId: "caiomiranda979@gmail.com",
          body: expect.stringContaining("Studio Senna"),
        }),
      );

      // Cliente
      expect(core.safeNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientType: "client",
          body: expect.stringContaining("com Studio Senna foi confirmado"),
        }),
      );
    });

    it("deve notificar o barbeiro correto ao cancelar agendamento", async () => {
      vi.mocked(barbersRepo.findBarber).mockResolvedValue({
        id: "barber-2",
        name: "Will Senna",
        slug: "will-senna",
        email: "willsenna7@gmail.com",
        phone: null,
        avatarUrl: null,
        active: true,
      });

      const apptSelectChain = makeChain({ barber_id: "barber-2", clients: { name: "Pedro Silva" } });
      const updateChain = makeChain(null, null);

      vi.mocked(core.admin).mockReturnValue({
        from: (table: string) => {
          if (table === "appointments") {
            return {
              select: vi.fn().mockReturnValue(apptSelectChain),
              update: vi.fn().mockReturnValue(updateChain),
            };
          }
          return makeChain(null, null);
        },
      } as any);

      const res = await cancelCustomerAppointment("appt-999");
      expect(res.ok).toBe(true);

      expect(core.safeNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientType: "manager",
          recipientId: "willsenna7@gmail.com",
          title: "❌ Cancelamento",
          body: expect.stringContaining("Will Senna"),
        }),
      );
    });
  });

  describe("AXON IA: Isolamento de Fatos por Barbeiro", () => {
    // Esse teste aciona o modelo de IA e pode demorar, aumentamos o timeout para 30s
    it("deve isolar receita e atendimentos exclusivamente do Will Senna quando barberId for barber-2", async () => {
      vi.mocked(repo.loadSnapshot).mockResolvedValue({
        barbers: [],
        clients: [],
        services: [{ id: "srv-1", name: "Corte Social", price: 50, durationMin: 30, active: true, barberId: 'senna' }],
        plans: [],
        products: [],
        sales: [],
        expenses: [],
        audit: [],
        occupancy: [],
        agendaClosures: [],
        appointments: [
          { id: "a1", clientId: "c1", serviceId: "srv-1", date: "2026-09-01", time: "10:00", price: 50, listPrice: 50, priceKind: "tabela", status: "concluido", barberId: "senna", notes: null, createdAt: "2026-09-01T10:00:00Z" },
          { id: "a2", clientId: "c2", serviceId: "srv-1", date: "2026-09-02", time: "11:00", price: 70, listPrice: 70, priceKind: "tabela", status: "concluido", barberId: "barber-2", notes: null, createdAt: "2026-09-02T11:00:00Z" },
          { id: "a3", clientId: "c3", serviceId: "srv-1", date: "2026-09-03", time: "12:00", price: 80, listPrice: 80, priceKind: "tabela", status: "concluido", barberId: "barber-2", notes: null, createdAt: "2026-09-03T12:00:00Z" },
        ],
      });

      const factsWill = await buildBarberFacts("senna", "barber-2");

      // Will Senna deve ver apenas a2 e a3 (70 + 80 = 150)
      expect(factsWill.kpis.revenueCuts).toBe(150);
      expect(factsWill.kpis.completedAppointments).toBe(2);

      const factsCaio = await buildBarberFacts("senna", "senna");

      // Caio deve ver apenas a1 (50)
      expect(factsCaio.kpis.revenueCuts).toBe(50);
      expect(factsCaio.kpis.completedAppointments).toBe(1);
    }, 30000);
  });
});

