import { describe, it, expect } from "vitest";
import {
  calculatePlanQuotaUsage,
  getSubscriptionCycle,
  getServiceConsumption,
  resolveSubscriberStatus,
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

  describe("resolveSubscriberStatus - Classificação estrita para aba de Pendentes de Pagamento", () => {
    const mockActiveQuota = {
      cutsUsed: 1,
      cutsLimit: 3,
      cutsRemaining: 2,
      beardsUsed: 0,
      beardsLimit: 0,
      beardsRemaining: 0,
      eyebrowsUsed: 0,
      eyebrowsLimit: 0,
      eyebrowsRemaining: 0,
      isCutsExhausted: false,
      isCycleExpired: false,
      isFullyExhausted: false,
    };

    const mockExhaustedQuota = {
      cutsUsed: 3,
      cutsLimit: 3,
      cutsRemaining: 0,
      beardsUsed: 0,
      beardsLimit: 0,
      beardsRemaining: 0,
      eyebrowsUsed: 0,
      eyebrowsLimit: 0,
      eyebrowsRemaining: 0,
      isCutsExhausted: true,
      isCycleExpired: false,
      isFullyExhausted: true,
    };

    it("vai para 'pending' quando a data de vencimento expirou no passado", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: false,
        endDate: "2026-10-20",
        quotaUsage: mockActiveQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
      expect(res.pendingReason).toContain("PIX vencido há 5 dias");
    });

    it("vai para 'pending' quando a data vence hoje", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: false,
        endDate: "2026-10-25",
        quotaUsage: mockActiveQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
      expect(res.pendingReason).toBe("Vence hoje · Cobrar renovação");
    });

    it("vai para 'pending' quando os serviços foram utilizados (cota esgotada), mesmo com data futura", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: false,
        endDate: "2026-11-15", // data ainda válida no futuro!
        quotaUsage: mockExhaustedQuota, // cota esgotada
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
      expect(res.pendingReason).toContain("Cota de 3/3 cortes utilizada");
    });

    it("vai para 'pending' quando o ciclo expirou mesmo sem endDate explícito", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: false,
        endDate: null,
        cycleEndDate: "2026-10-20",
        quotaUsage: { ...mockActiveQuota, isCycleExpired: true },
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
    });

    it("vai para 'pending' quando assinatura do Mercado Pago está com status 'past_due'", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "mercadopago",
        mpStatus: "past_due",
        isCanceled: false,
        endDate: "2026-11-10",
        quotaUsage: mockActiveQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
      expect(res.pendingReason).toBe("Pagamento pendente no Mercado Pago");
    });

    it("vai para 'pending' para assinatura do Mercado Pago quando utilizou todos os serviços do ciclo", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "mercadopago",
        mpStatus: "active",
        isCanceled: false,
        endDate: "2026-11-10",
        quotaUsage: mockExhaustedQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("pending");
      expect(res.pendingReason).toContain("Cota de 3/3 cortes utilizada");
    });

    it("vai para 'active' apenas quando a vigência é futura E ainda há cotas de serviços restantes", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: false,
        endDate: "2026-11-04",
        quotaUsage: mockActiveQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("active");
      expect(res.pendingReason).toBeUndefined();
      expect(res.daysRemaining).toBe(10);
    });

    it("vai para 'canceled' quando cancelado, sem período de fruição se as cotas já acabaram", () => {
      const res = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: true,
        endDate: "2026-11-10",
        quotaUsage: mockExhaustedQuota,
        today: "2026-10-25",
      });
      expect(res.status).toBe("canceled");
      expect(res.isGracePeriod).toBe(false);
      expect(res.pendingReason).toBe("Cancelado · Serviços esgotados");
    });
  });
});
