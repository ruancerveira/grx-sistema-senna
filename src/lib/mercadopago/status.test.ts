import { describe, it, expect } from "vitest";
import { mapMercadoPagoStatus, asMoneyAmount } from "./status";
import { getMercadoPagoLink, MERCADOPAGO_PLAN_LINKS } from "./plan-links";

describe("mapMercadoPagoStatus", () => {
  it("mapeia status 'authorized' para 'active'", () => {
    expect(mapMercadoPagoStatus("authorized")).toBe("active");
  });

  it("mapeia status 'pending' para 'past_due' garantindo visibilidade na aba de pendentes", () => {
    expect(mapMercadoPagoStatus("pending")).toBe("past_due");
  });

  it("mapeia status 'paused' para 'past_due'", () => {
    expect(mapMercadoPagoStatus("paused")).toBe("past_due");
  });

  it("mapeia status 'cancelled' para 'canceled'", () => {
    expect(mapMercadoPagoStatus("cancelled")).toBe("canceled");
  });

  it("retorna 'incomplete' para status desconhecido ou indefinido", () => {
    expect(mapMercadoPagoStatus(undefined)).toBe("incomplete");
    expect(mapMercadoPagoStatus("unknown")).toBe("incomplete");
  });

  it("converte valores monetários com precisão via asMoneyAmount", () => {
    expect(asMoneyAmount(120.5)).toBe(120.5);
    expect(asMoneyAmount("99.90")).toBe(99.9);
    expect(asMoneyAmount("invalid")).toBe(0);
    expect(asMoneyAmount(null)).toBe(0);
  });

  it("resolve links diretos da InfinitePay prioritariamente pelo paymentLink do banco ou fallback do mapa", () => {
    expect(
      getMercadoPagoLink({
        id: "plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073",
        paymentLink: "https://invoice.infinitepay.io/plans/studiosennaa/XbioUilZzU",
      }),
    ).toBe("https://invoice.infinitepay.io/plans/studiosennaa/XbioUilZzU");

    expect(
      getMercadoPagoLink("plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073"),
    ).toBe(MERCADOPAGO_PLAN_LINKS["plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073"]);
    expect(
      MERCADOPAGO_PLAN_LINKS["plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073"],
    ).toContain("infinitepay.io");
  });
});
