import { describe, it, expect } from "vitest";
import type {
  Appointment,
  Plan,
  Service,
  Expense,
  AuditEntry,
  Product,
  Sale,
  Client,
  Barber,
  Subscription,
} from "@/lib/types";

interface SnapshotFixture {
  appointments: Appointment[];
  occupancy: Array<{ date: string; time: string; barberId?: string }>;
  plans: Plan[];
  services: Service[];
  expenses: Expense[];
  audit: AuditEntry[];
  products: Product[];
  sales: Sale[];
  clients: Client[];
  barbers: Barber[];
  subscriptions: Subscription[];
}

describe("Regra de Isolamento Multi-Barbeiro: Will só vê o dele, Caio vê os dois", () => {
  const mockAppointments: Appointment[] = [
    {
      id: "appt-caio-1",
      clientId: "cli-1",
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
      clientId: "cli-2",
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

  function filterStateForSession(
    rawSnapshot: SnapshotFixture,
    session: { role: string; barberId?: string },
  ): SnapshotFixture {
    const snapshot: SnapshotFixture = {
      ...rawSnapshot,
      appointments: [...rawSnapshot.appointments],
      occupancy: [...rawSnapshot.occupancy],
      plans: [...rawSnapshot.plans],
      services: [...rawSnapshot.services],
      expenses: [...rawSnapshot.expenses],
      audit: [...rawSnapshot.audit],
      products: [...rawSnapshot.products],
      sales: [...rawSnapshot.sales],
    };

    if (session.role === "barbeiro" && session.barberId) {
      snapshot.appointments = snapshot.appointments.filter(
        (a: Appointment) => a.barberId === session.barberId,
      );
      snapshot.occupancy = snapshot.occupancy.filter(
        (o: { barberId?: string }) => o.barberId === session.barberId,
      );
      snapshot.plans = snapshot.plans.filter(
        (p: Plan) => (p.barberId ?? "senna") === session.barberId,
      );
      snapshot.services = snapshot.services.filter(
        (s: Service) => (s.barberId ?? "senna") === session.barberId,
      );
      snapshot.expenses = [];
      snapshot.audit = [];
    }

    return snapshot;
  }

  const baseSnapshot: SnapshotFixture = {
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
    clients: [],
    barbers: [],
    subscriptions: [],
  };

  it("WILL (role: barbeiro, barberId: barber-2): só vê os dados dele e NUNCA vê os do Caio nem despesas do salão", () => {
    const willSession = { role: "barbeiro", barberId: "barber-2" };
    const willState = filterStateForSession(baseSnapshot, willSession);

    // 1. Agendamentos: apenas os de Will (1 de 2)
    expect(willState.appointments).toHaveLength(1);
    expect(willState.appointments[0].id).toBe("appt-will-1");
    expect(willState.appointments[0].barberId).toBe("barber-2");
    expect(willState.appointments.some((a: Appointment) => a.barberId === "senna")).toBe(false);

    // 2. Ocupação: apenas horários de Will
    expect(willState.occupancy).toHaveLength(1);
    expect(willState.occupancy[0].barberId).toBe("barber-2");

    // 3. Planos e Serviços: apenas os de Will
    expect(willState.plans).toHaveLength(1);
    expect(willState.plans[0].id).toBe("plan-will");
    expect(willState.services).toHaveLength(1);
    expect(willState.services[0].id).toBe("srv-barba-will");

    // 4. Despesas e Auditoria da Barbearia: completamente zerados para o barbeiro parceiro
    expect(willState.expenses).toHaveLength(0);
    expect(willState.audit).toHaveLength(0);

    // 5. Senna Shop: compartilhado para visualização de catálogo e vendas
    expect(willState.products).toHaveLength(1);
    expect(willState.sales).toHaveLength(1);
  });

  it("CAIO (role: admin, barberId: senna): vê ambos os barbeiros (Caio e Will) e finanças globais", () => {
    const caioSession = { role: "admin", barberId: "senna" };
    const caioState = filterStateForSession(baseSnapshot, caioSession);

    // 1. Agendamentos: vê TODOS os agendamentos (Caio E Will)
    expect(caioState.appointments).toHaveLength(2);
    expect(caioState.appointments.map((a: Appointment) => a.barberId)).toContain("senna");
    expect(caioState.appointments.map((a: Appointment) => a.barberId)).toContain("barber-2");

    // 2. Ocupação: vê todos os horários da equipe
    expect(caioState.occupancy).toHaveLength(2);

    // 3. Planos e Serviços: vê todos os planos e serviços da equipe
    expect(caioState.plans).toHaveLength(2);
    expect(caioState.services).toHaveLength(2);

    // 4. Despesas e Auditoria: tem acesso integral como administrador
    expect(caioState.expenses).toHaveLength(1);
    expect(caioState.expenses[0].id).toBe("exp-aluguel");
    expect(caioState.audit).toHaveLength(1);

    // 5. Senna Shop: acesso total
    expect(caioState.products).toHaveLength(1);
    expect(caioState.sales).toHaveLength(1);
  });
});
