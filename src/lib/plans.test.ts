import { describe, it, expect } from "vitest";
import {
  calculatePlanQuotaUsage,
  getSubscriptionCycle,
  getServiceConsumption,
} from "./plans";
import type { Appointment, Plan } from "./types";

describe("plans.ts - Ciclos, Consumo e Saldo de Serviços", () => {
  it("getSubscriptionCycle prioriza startDate e endDate explícitos", () => {
    const cycle = getSubscriptionCycle({
      startDate: "2026-10-01",
      endDate: "2026-10-31",
    });
    expect(cycle.startDate).toBe("2026-10-01");
    expect(cycle.endDate).toBe("2026-10-31");
  });

  it("getSubscriptionCycle calcula 30 dias antes se apenas endDate for informado", () => {
    const cycle = getSubscriptionCycle({
      endDate: "2026-10-31",
    });
    expect(cycle.endDate).toBe("2026-10-31");
    expect(cycle.startDate).toBe("2026-10-01");
  });

  it("getServiceConsumption reconhece serviços padrão e fallback por palavra-chave", () => {
    expect(getServiceConsumption("srv-corte")).toEqual({ cuts: 1, beards: 0, eyebrows: 0 });
    expect(getServiceConsumption("srv-combo-full")).toEqual({ cuts: 1, beards: 1, eyebrows: 1 });
    expect(getServiceConsumption("custom-corte-degrade")).toEqual({ cuts: 1, beards: 0, eyebrows: 0 });
    expect(getServiceConsumption("custom-barboterapia")).toEqual({ cuts: 0, beards: 1, eyebrows: 0 });
  });

  it("calculatePlanQuotaUsage computa corretamente serviços restantes de corte", () => {
    const plan: Plan = {
      id: "plan-corte-3x",
      name: "Senna Club — 3x",
      description: "",
      price: 150,
      cutsPerMonth: 3,
      benefits: [],
      active: true,
      customPrice: false,
      createdAt: "2026-01-01T00:00:00Z",
    };

    const appointments: Appointment[] = [
      {
        id: "appt-1",
        clientId: "cli-1",
        serviceId: "srv-corte",
        date: "2026-10-05",
        time: "10:00",
        price: 0,
        listPrice: 60,
        priceKind: "cortesia",
        status: "concluido",
        notes: null,
        createdAt: "2026-10-05T09:00:00Z",
      },
    ];

    const quota = calculatePlanQuotaUsage(plan, appointments, null, "2026-10-31", "2026-10-01");
    expect(quota.cutsLimit).toBe(3);
    expect(quota.cutsUsed).toBe(1);
    expect(quota.cutsRemaining).toBe(2);
    expect(quota.isCutsExhausted).toBe(false);
  });

  it("calculatePlanQuotaUsage computa combo (corte + barba) e esgotamento", () => {
    const plan: Plan = {
      id: "plan-corte-barba-2x",
      name: "Senna Premium — 2x",
      description: "",
      price: 160,
      cutsPerMonth: 2,
      benefits: [],
      active: true,
      customPrice: false,
      createdAt: "2026-01-01T00:00:00Z",
    };

    const appointments: Appointment[] = [
      {
        id: "appt-1",
        clientId: "cli-1",
        serviceId: "srv-corte-barba",
        date: "2026-10-05",
        time: "10:00",
        price: 0,
        listPrice: 100,
        priceKind: "cortesia",
        status: "concluido",
        notes: null,
        createdAt: "2026-10-05T09:00:00Z",
      },
      {
        id: "appt-2",
        clientId: "cli-1",
        serviceId: "srv-corte-barba",
        date: "2026-10-15",
        time: "11:00",
        price: 0,
        listPrice: 100,
        priceKind: "cortesia",
        status: "confirmado",
        notes: null,
        createdAt: "2026-10-15T09:00:00Z",
      },
    ];

    const quota = calculatePlanQuotaUsage(plan, appointments, null, "2026-10-31", "2026-10-01");
    expect(quota.cutsLimit).toBe(2);
    expect(quota.cutsUsed).toBe(2);
    expect(quota.cutsRemaining).toBe(0);
    expect(quota.beardsLimit).toBe(2);
    expect(quota.beardsUsed).toBe(2);
    expect(quota.beardsRemaining).toBe(0);
    expect(quota.isCutsExhausted).toBe(true);
    expect(quota.isFullyExhausted).toBe(true);
  });
});
