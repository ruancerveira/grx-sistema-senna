import { describe, it, expect } from "vitest";
import { scopeSnapshotForSession, type SnapshotLike } from "@/lib/auth/state-scope";
import type {
  Appointment,
  Plan,
  Service,
  Expense,
  AuditEntry,
  Product,
  Sale,
  Client,
} from "@/lib/types";

describe("Regra de Isolamento Multi-Barbeiro: Caio e Will são barbeiros estritos, nenhum vê dados do outro", () => {
  const mockClients: Client[] = [
    {
      id: "cli-caio-legado",
      name: "Cliente Antigo do Caio",
      phone: "11911111111",
      address: "",
      email: null,
      planId: null,
      defaultPrice: 50,
      notes: null,
      active: true,
      createdAt: "2026-01-01T00:00:00Z",
      // preferredBarberId nulo (legado) -> pertence ao Caio por padrão
    },
    {
      id: "cli-caio-explicito",
      name: "Cliente Novo do Caio",
      phone: "11922222222",
      address: "",
      email: null,
      planId: null,
      defaultPrice: 50,
      notes: null,
      active: true,
      preferredBarberId: "senna",
      createdAt: "2026-02-01T00:00:00Z",
    },
    {
      id: "cli-will-explicito",
      name: "Cliente do Will",
      phone: "11933333333",
      address: "",
      email: null,
      planId: null,
      defaultPrice: 45,
      notes: null,
      active: true,
      preferredBarberId: "barber-2",
      createdAt: "2026-03-01T00:00:00Z",
    },
    {
      id: "cli-will-por-agendamento",
      name: "Cliente Neutro que agendou com Will",
      phone: "11944444444",
      address: "",
      email: null,
      planId: null,
      defaultPrice: 45,
      notes: null,
      active: true,
      preferredBarberId: null,
      createdAt: "2026-03-01T00:00:00Z",
    },

  ];

  const mockAppointments: Appointment[] = [
    {
      id: "appt-caio-1",
      clientId: "cli-caio-explicito",
      serviceId: "srv-corte-caio",
      date: "2026-10-01",
      time: "10:00",
      price: 50,
      listPrice: 50,
      priceKind: "tabela",
      status: "confirmado",
      notes: null,
      barberId: "senna",
      createdAt: "2026-10-01T09:00:00Z",
    },
    {
      id: "appt-will-1",
      clientId: "cli-will-por-agendamento",
      serviceId: "srv-barba-will",
      date: "2026-10-01",
      time: "11:00",
      price: 45,
      listPrice: 45,
      priceKind: "tabela",
      status: "confirmado",
      notes: null,
      barberId: "barber-2",
      createdAt: "2026-10-01T09:00:00Z",
    },
  ];

  const mockPlans: Plan[] = [
    {
      id: "plan-caio",
      name: "Plano Vip Caio",
      description: "Plano Caio",
      price: 150,
      cutsPerMonth: null,
      benefits: [],
      active: true,
      customPrice: false,
      barberId: "senna",
      createdAt: "2026-10-01T08:00:00Z",
    },
    {
      id: "plan-will",
      name: "Plano Will Barba",
      description: "Plano Will",
      price: 120,
      cutsPerMonth: null,
      benefits: [],
      active: true,
      customPrice: false,
      barberId: "barber-2",
      createdAt: "2026-10-01T08:00:00Z",
    },
  ];

  const mockServices: Service[] = [
    {
      id: "srv-corte-caio",
      name: "Corte do Caio",
      price: 50,
      durationMin: 30,
      active: true,
      barberId: "senna",
    },
    {
      id: "srv-barba-will",
      name: "Barba do Will",
      price: 45,
      durationMin: 30,
      active: true,
      barberId: "barber-2",
    },
  ];

  const mockExpenses: Expense[] = [
    {
      id: "exp-aluguel",
      description: "Aluguel Barbearia",
      amount: 1500,
      category: "aluguel",
      kind: "fixa",
      recurring: true,
      date: "2026-10-01",
      createdAt: "2026-10-01T08:00:00Z",
    },
  ];

  const mockAudit: AuditEntry[] = [
    {
      id: "aud-1",
      actor: "Sistema",
      action: "UPDATE",
      entity: "appointments",
      details: "Atualização",
      entityId: "appt-1",
      timestamp: "2026-10-01T08:00:00Z",
    },
  ];

  const mockProducts: Product[] = [
    {
      id: "prod-pomada",
      name: "Pomada Modeladora Senna",
      category: "produto",
      salePrice: 45,
      costPrice: 20,
      stock: 10,
      minStock: 2,
      active: true,
      createdAt: "2026-10-01T08:00:00Z",
    },
  ];

  const mockSales: Sale[] = [
    {
      id: "sale-1",
      productId: "prod-pomada",
      quantity: 1,
      unitCost: 20,
      unitPrice: 45,
      soldAt: "2026-10-01T12:00:00Z",
    },
  ];

  const baseSnapshot: SnapshotLike & {
    products: Product[];
    sales: Sale[];
    clients: Client[];
  } = {
    appointments: mockAppointments,
    occupancy: [
      { date: "2026-10-01", time: "10:00", barberId: "senna" },
      { date: "2026-10-01", time: "11:00", barberId: "barber-2" },
    ],
    plans: mockPlans,
    services: mockServices,
    expenses: mockExpenses,
    audit: mockAudit,
    products: mockProducts,
    sales: mockSales,
    clients: mockClients,
  };

  it("WILL (role: barbeiro, barberId: barber-2): só vê os dados dele e NUNCA vê dados ou clientes do Caio", () => {
    const willSession = { role: "barbeiro", barberId: "barber-2" };
    const willState = scopeSnapshotForSession(baseSnapshot, willSession);

    // 1. Agendamentos: apenas os de Will (1 de 2)
    expect(willState.appointments).toHaveLength(1);
    expect(willState.appointments?.[0].id).toBe("appt-will-1");
    expect(willState.appointments?.[0].barberId).toBe("barber-2");
    expect(willState.appointments?.some((a) => a.barberId === "senna")).toBe(false);

    // 2. Ocupação: apenas horários de Will
    expect(willState.occupancy).toHaveLength(1);
    expect(willState.occupancy?.[0].barberId).toBe("barber-2");

    // 3. Planos e Serviços: apenas os de Will
    expect(willState.plans).toHaveLength(1);
    expect(willState.plans?.[0].id).toBe("plan-will");
    expect(willState.services).toHaveLength(1);
    expect(willState.services?.[0].id).toBe("srv-barba-will");

    // 4. Clientes: apenas clientes do Will (preferredBarberId == barber-2 OU agendamento com Will)
    expect(willState.clients).toHaveLength(2);
    expect(willState.clients?.map((c) => c.id)).toEqual(
      expect.arrayContaining(["cli-will-explicito", "cli-will-por-agendamento"])
    );
    expect(willState.clients?.some((c) => c.id === "cli-caio-legado")).toBe(false);
    expect(willState.clients?.some((c) => c.id === "cli-caio-explicito")).toBe(false);

    // 5. Despesas e Auditoria: vazios
    expect(willState.expenses).toHaveLength(0);
    expect(willState.audit).toHaveLength(0);

    // 6. Senna Shop: compartilhado
    expect(willState.products).toHaveLength(1);
    expect(willState.sales).toHaveLength(1);
  });

  it("CAIO (role: barbeiro, barberId: senna): só vê os dados dele e NUNCA vê dados ou clientes do Will", () => {
    const caioSession = { role: "barbeiro", barberId: "senna" };
    const caioState = scopeSnapshotForSession(baseSnapshot, caioSession);

    // 1. Agendamentos: apenas os de Caio
    expect(caioState.appointments).toHaveLength(1);
    expect(caioState.appointments?.[0].id).toBe("appt-caio-1");
    expect(caioState.appointments?.[0].barberId).toBe("senna");
    expect(caioState.appointments?.some((a) => a.barberId === "barber-2")).toBe(false);

    // 2. Ocupação: apenas horários de Caio
    expect(caioState.occupancy).toHaveLength(1);
    expect(caioState.occupancy?.[0].barberId).toBe("senna");

    // 3. Planos e Serviços: apenas os de Caio
    expect(caioState.plans).toHaveLength(1);
    expect(caioState.plans?.[0].id).toBe("plan-caio");
    expect(caioState.services).toHaveLength(1);
    expect(caioState.services?.[0].id).toBe("srv-corte-caio");

    // 4. Clientes: apenas clientes do Caio (legados e explícitos do Caio)
    expect(caioState.clients).toHaveLength(2);
    expect(caioState.clients?.map((c) => c.id)).toEqual(
      expect.arrayContaining(["cli-caio-legado", "cli-caio-explicito"])
    );
    expect(caioState.clients?.some((c) => c.id === "cli-will-explicito")).toBe(false);
    expect(caioState.clients?.some((c) => c.id === "cli-will-por-agendamento")).toBe(false);

    // 5. Despesas e Auditoria: Caio vê sua própria despesa, Will não vê; auditoria vazia para barbeiro parceiro
    expect(caioState.expenses).toHaveLength(1);
    expect(caioState.expenses?.[0].id).toBe("exp-aluguel");
    expect(caioState.audit).toHaveLength(0);

    // 6. Senna Shop: compartilhado
    expect(caioState.products).toHaveLength(1);
    expect(caioState.sales).toHaveLength(1);
  });

  it("ADMIN TÉCNICO (role: admin): vê visão consolidada de ambos os barbeiros e despesas da barbearia", () => {
    const adminSession = { role: "admin" };
    const adminState = scopeSnapshotForSession(baseSnapshot, adminSession);

    // 1. Vê todos os agendamentos de ambos os barbeiros
    expect(adminState.appointments).toHaveLength(2);

    // 2. Vê todos os horários
    expect(adminState.occupancy).toHaveLength(2);

    // 3. Vê todos os planos e serviços
    expect(adminState.plans).toHaveLength(2);
    expect(adminState.services).toHaveLength(2);

    // 4. Vê todos os clientes
    expect(adminState.clients).toHaveLength(4);

    // 5. Vê despesas corporativas e auditoria
    expect(adminState.expenses).toHaveLength(1);
    expect(adminState.audit).toHaveLength(1);

    // 6. Senna Shop: acesso total
    expect(adminState.products).toHaveLength(1);
    expect(adminState.sales).toHaveLength(1);
  });
});
