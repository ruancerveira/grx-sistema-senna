import { describe, it, expect } from "vitest";
import { resolveSubscriberStatus, calculatePlanQuotaUsage } from "@/lib/plans";
import type { Appointment, Plan } from "@/lib/types";

describe("Gestão de Recorrentistas - Regras de Direcionamento para Aba de Pagamentos Pendentes", () => {
  const planClub2x: Plan = {
    id: "plan-corte-2x",
    name: "Senna Club — 2x",
    description: "2 cortes por mês",
    price: 100,
    cutsPerMonth: 2,
    benefits: ["2 cortes"],
    active: true,
    customPrice: false,
    createdAt: "2026-01-01T00:00:00Z",
  };

  const appt1: Appointment = {
    id: "appt-1",
    clientId: "cli-10",
    serviceId: "srv-corte",
    date: "2026-10-05",
    time: "10:00",
    price: 0,
    listPrice: 50,
    priceKind: "cortesia",
    status: "concluido",
    notes: null,
    createdAt: "2026-10-05T09:00:00Z",
  };

  const appt2: Appointment = {
    id: "appt-2",
    clientId: "cli-10",
    serviceId: "srv-corte",
    date: "2026-10-18",
    time: "14:00",
    price: 0,
    listPrice: 50,
    priceKind: "cortesia",
    status: "concluido",
    notes: null,
    createdAt: "2026-10-18T09:00:00Z",
  };

  it("direciona para a aba de pendentes quando o cliente utilizou todos os serviços do plano, mesmo com vigência futura", () => {
    // 2 cortes de 2 realizados no ciclo
    const quota = calculatePlanQuotaUsage(planClub2x, [appt1, appt2], null, "2026-10-31", "2026-10-01", "2026-10-20");
    expect(quota.cutsRemaining).toBe(0);
    expect(quota.isCutsExhausted).toBe(true);

    const resolution = resolveSubscriberStatus({
      paymentMethod: "pix_manual",
      isCanceled: false,
      endDate: "2026-10-31", // Data no futuro
      cycleEndDate: "2026-10-31",
      quotaUsage: quota,
      today: "2026-10-20", // Hoje é dia 20, ou seja, faltam 11 dias
    });

    expect(resolution.status).toBe("pending");
    expect(resolution.pendingReason).toContain("Cota de 2/2 cortes utilizada");
  });

  it("direciona para a aba de pendentes quando o plano expirou por vencimento da data", () => {
    // Apenas 1 corte de 2 realizados, mas a data venceu há 3 dias
    const quota = calculatePlanQuotaUsage(planClub2x, [appt1], null, "2026-10-15", "2026-09-15", "2026-10-18");
    expect(quota.cutsRemaining).toBe(1);
    expect(quota.isCutsExhausted).toBe(false);

    const resolution = resolveSubscriberStatus({
      paymentMethod: "pix_manual",
      isCanceled: false,
      endDate: "2026-10-15",
      cycleEndDate: "2026-10-15",
      quotaUsage: quota,
      today: "2026-10-18",
    });

    expect(resolution.status).toBe("pending");
    expect(resolution.pendingReason).toContain("PIX vencido há 3 dias");
  });

  it("direciona para a aba de pendentes no dia exato do vencimento da data", () => {
    const quota = calculatePlanQuotaUsage(planClub2x, [appt1], null, "2026-10-20", "2026-09-20", "2026-10-20");

    const resolution = resolveSubscriberStatus({
      paymentMethod: "pix_manual",
      isCanceled: false,
      endDate: "2026-10-20",
      cycleEndDate: "2026-10-20",
      quotaUsage: quota,
      today: "2026-10-20",
    });

    expect(resolution.status).toBe("pending");
    expect(resolution.pendingReason).toBe("Vence hoje · Cobrar renovação");
  });

  it("direciona para a aba de pendentes quando ambos ocorreram: vigência vencida e serviços esgotados", () => {
    const apptWithinCycle: Appointment = {
      ...appt2,
      date: "2026-10-10",
    };
    const quota = calculatePlanQuotaUsage(
      planClub2x,
      [appt1, apptWithinCycle],
      null,
      "2026-10-15",
      "2026-09-15",
      "2026-10-18",
    );

    const resolution = resolveSubscriberStatus({
      paymentMethod: "pix_manual",
      isCanceled: false,
      endDate: "2026-10-15",
      cycleEndDate: "2026-10-15",
      quotaUsage: quota,
      today: "2026-10-18",
    });

    expect(resolution.status).toBe("pending");
    expect(resolution.pendingReason).toBe("Serviços utilizados e vigência vencida");
  });

  it("mantém na aba de ativos quando o cliente tem vigência válida e ainda possui cortes restantes", () => {
    const quota = calculatePlanQuotaUsage(planClub2x, [appt1], null, "2026-10-31", "2026-10-01", "2026-10-20");
    expect(quota.cutsRemaining).toBe(1);

    const resolution = resolveSubscriberStatus({
      paymentMethod: "pix_manual",
      isCanceled: false,
      endDate: "2026-10-31",
      cycleEndDate: "2026-10-31",
      quotaUsage: quota,
      today: "2026-10-20",
    });

    expect(resolution.status).toBe("active");
    expect(resolution.pendingReason).toBeUndefined();
    expect(resolution.daysRemaining).toBe(11);
  });

  it("direciona assinante do Mercado Pago para pendentes se utilizou toda a cota do ciclo", () => {
    const quota = calculatePlanQuotaUsage(planClub2x, [appt1, appt2], null, "2026-10-31", "2026-10-01", "2026-10-20");

    const resolution = resolveSubscriberStatus({
      paymentMethod: "mercadopago",
      mpStatus: "active",
      isCanceled: false,
      endDate: "2026-10-31",
      cycleEndDate: "2026-10-31",
      quotaUsage: quota,
      today: "2026-10-20",
    });

    expect(resolution.status).toBe("pending");
    expect(resolution.pendingReason).toContain("Cota de 2/2 cortes utilizada");
  });
});
