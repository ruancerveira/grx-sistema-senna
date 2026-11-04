import { describe, expect, it } from "vitest";
import {
  computeBarberMonthlyFinance,
  computeMonthlyFinance,
  computeRevenueSummary,
} from "./finance";
import type { Appointment, Client, Expense, Plan, Sale, Subscription } from "./types";

describe("Finance Logic - Multi-Barber Scoping", () => {
  const currentMonth = "2026-09";
  const today = "2026-09-29";

  const client1: Client = {
    id: "cli-1",
    name: "Cliente Caio",
    phone: "11999990001",
    address: "",
    email: null,
    planId: null,
    defaultPrice: 0,
    notes: null,
    createdAt: today,
    active: true,
  };

  const client2: Client = {
    id: "cli-2",
    name: "Cliente Will",
    phone: "11999990002",
    address: "",
    email: null,
    planId: null,
    defaultPrice: 0,
    notes: null,
    createdAt: today,
    active: true,
  };

  const planCaio: Plan = {
    id: "plan-caio",
    name: "Plano Caio",
    description: "Plano do Caio",
    price: 150,
    cutsPerMonth: 4,
    benefits: [],
    customPrice: false,
    active: true,
    barberId: "senna",
    createdAt: today,
  };

  const planWill: Plan = {
    id: "plan-will",
    name: "Plano Will VIP",
    description: "Plano do Will",
    price: 180,
    cutsPerMonth: 4,
    benefits: [],
    customPrice: false,
    active: true,
    barberId: "barber-2",
    createdAt: today,
  };

  const apptCaio: Appointment = {
    id: "apt-1",
    clientId: "cli-1",
    serviceId: "srv-1",
    barberId: "senna",
    date: today,
    time: "10:00",
    status: "concluido",
    price: 45,
    listPrice: 45,
    priceKind: "tabela",
    notes: null,
    createdAt: today,
  };

  const apptWill: Appointment = {
    id: "apt-2",
    clientId: "cli-2",
    serviceId: "srv-1",
    barberId: "barber-2",
    date: today,
    time: "11:00",
    status: "concluido",
    price: 55,
    listPrice: 55,
    priceKind: "tabela",
    notes: null,
    createdAt: today,
  };

  const expenseStudio: Expense = {
    id: "exp-1",
    description: "Aluguel Salão",
    amount: 1500,
    kind: "fixa",
    category: "Barbearia / Aluguel",
    date: today,
    recurring: true,
    createdAt: today,
  };

  it("calcula faturamento isolado para Will Senna (sem despesas corporativas)", () => {
    // Escopo do Will Senna: somente seus agendamentos, seus planos e zero despesas
    const willAppointments = [apptWill];
    const willPlans = [planWill];
    const willExpenses: Expense[] = [];

    const willFinance = computeBarberMonthlyFinance(
      {
        appointments: willAppointments,
        sales: [],
        expenses: willExpenses,
        clients: [client2],
        plans: willPlans,
      },
      currentMonth,
    );

    expect(willFinance.completedCuts).toBe(1);
    expect(willFinance.serviceRevenue).toBe(55);
    expect(willFinance.fixedExpenses).toBe(0);
    expect(willFinance.variableExpenses).toBe(0);
    expect(willFinance.totalExpenses).toBe(0);
    expect(willFinance.netProfit).toBe(55); // 100% dos ganhos
  });

  it("não vaza receita de planos manuais de outro barbeiro mesmo se o cliente tiver defaultPrice > 0", () => {
    const clientCaioComPlano: Client = {
      ...client1,
      planId: "plan-caio",
      defaultPrice: 150,
    };

    // Cenário onde o Will calcula suas finanças mas a lista de clientes tem clientes do Caio
    const willFinance = computeBarberMonthlyFinance(
      {
        appointments: [apptWill],
        sales: [],
        expenses: [],
        clients: [clientCaioComPlano, client2],
        plans: [planWill], // apenas planos do Will
      },
      currentMonth,
    );

    // O plano do Caio (R$ 150) NÃO deve vazar para a receita do Will
    expect(willFinance.planRevenue).toBe(0);
    expect(willFinance.serviceRevenue).toBe(55);
    expect(willFinance.barberRevenue).toBe(55);
    expect(willFinance.netProfit).toBe(55);
  });

  it("atribui a receita do plano manual corretamente para o dono do plano", () => {
    const clientCaioComPlano: Client = {
      ...client1,
      planId: "plan-caio",
      defaultPrice: 150,
    };

    const caioFinance = computeBarberMonthlyFinance(
      {
        appointments: [apptCaio],
        sales: [],
        expenses: [],
        clients: [clientCaioComPlano, client2],
        plans: [planCaio], // plano do Caio
      },
      currentMonth,
    );

    expect(caioFinance.planRevenue).toBe(150);
    expect(caioFinance.serviceRevenue).toBe(45);
    expect(caioFinance.barberRevenue).toBe(45 + 150); // 195
    expect(caioFinance.netProfit).toBe(195);
  });

  it("calcula faturamento isolado para Caio Senna", () => {
    const caioAppointments = [apptCaio];
    const caioPlans = [planCaio];
    const caioExpenses: Expense[] = [];

    const caioFinance = computeBarberMonthlyFinance(
      {
        appointments: caioAppointments,
        sales: [],
        expenses: caioExpenses,
        clients: [client1],
        plans: caioPlans,
      },
      currentMonth,
    );

    expect(caioFinance.completedCuts).toBe(1);
    expect(caioFinance.serviceRevenue).toBe(45);
    expect(caioFinance.netProfit).toBe(45);
  });

  it("visão do gestor consolida faturamento de ambos e aplica despesas da barbearia", () => {
    const allAppointments = [apptCaio, apptWill];
    const allPlans = [planCaio, planWill];
    const allExpenses = [expenseStudio];

    const consolidated = computeBarberMonthlyFinance(
      {
        appointments: allAppointments,
        sales: [],
        expenses: allExpenses,
        clients: [client1, client2],
        plans: allPlans,
      },
      currentMonth,
    );

    expect(consolidated.completedCuts).toBe(2);
    expect(consolidated.serviceRevenue).toBe(100); // 45 + 55
    expect(consolidated.fixedExpenses).toBe(1500);
    expect(consolidated.netProfit).toBe(100 - 1500); // -1400
  });

  it("revenueSummary do barbeiro ignora vendas da loja e foca em seus atendimentos", () => {
    const storeSale: Sale = {
      id: "sale-1",
      productId: "prod-1",
      quantity: 2,
      unitPrice: 30,
      unitCost: 15,
      soldAt: today + "T14:00:00Z",
    };

    // Para o barbeiro, sales=[]
    const willSummary = computeRevenueSummary(
      {
        appointments: [apptWill],
        sales: [], // barbeiro não contabiliza Senna Shop
        expenses: [],
        clients: [client2],
        plans: [planWill],
      },
      today,
    );

    expect(willSummary.daily).toBe(55);
    expect(willSummary.weekly).toBe(55);
    expect(willSummary.monthly).toBe(55);

    // Para o gestor, sales entram
    const managerSummary = computeRevenueSummary(
      {
        appointments: [apptCaio, apptWill],
        sales: [storeSale],
        expenses: [expenseStudio],
        clients: [client1, client2],
        plans: [planCaio, planWill],
      },
      today,
    );

    expect(managerSummary.daily).toBe(55 + 45 + 60); // 160
  });

  it("calcula 'Esta Semana' estritamente de Segunda a Domingo no fuso America/Sao_Paulo", () => {
    // 2026-11-04 é uma quarta-feira.
    // A semana estrita vai de Segunda (2026-11-02) a Domingo (2026-11-08).
    const wednesday = "2026-11-04";

    const apptPrevSunday: Appointment = {
      id: "a-prev-sun",
      clientId: "cli-1",
      serviceId: "srv-1",
      date: "2026-11-01", // Domingo da semana anterior
      time: "10:00",
      price: 50,
      listPrice: 50,
      priceKind: "tabela",
      status: "concluido",
      notes: null,
      createdAt: "2026-11-01T10:00:00Z",
    };

    const apptMonday: Appointment = {
      id: "a-mon",
      clientId: "cli-1",
      serviceId: "srv-1",
      date: "2026-11-02", // Segunda-feira desta semana
      time: "10:00",
      price: 60,
      listPrice: 60,
      priceKind: "tabela",
      status: "concluido",
      notes: null,
      createdAt: "2026-11-02T10:00:00Z",
    };

    const apptSunday: Appointment = {
      id: "a-sun",
      clientId: "cli-1",
      serviceId: "srv-1",
      date: "2026-11-08", // Domingo desta semana
      time: "14:00",
      price: 70,
      listPrice: 70,
      priceKind: "tabela",
      status: "concluido",
      notes: null,
      createdAt: "2026-11-08T14:00:00Z",
    };

    const apptNextMonday: Appointment = {
      id: "a-next-mon",
      clientId: "cli-1",
      serviceId: "srv-1",
      date: "2026-11-09", // Segunda da próxima semana
      time: "11:00",
      price: 80,
      listPrice: 80,
      priceKind: "tabela",
      status: "concluido",
      notes: null,
      createdAt: "2026-11-09T11:00:00Z",
    };

    const summary = computeRevenueSummary(
      {
        appointments: [apptPrevSunday, apptMonday, apptSunday, apptNextMonday],
        sales: [],
        expenses: [],
        clients: [],
        plans: [],
      },
      wednesday,
    );

    // Semanal deve incluir apenas apptMonday (60) e apptSunday (70) = 130
    // e ignorar domingo anterior (01/11) e próxima segunda (09/11)
    expect(summary.weekly).toBe(130);
  });
});
