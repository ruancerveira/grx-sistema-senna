import { describe, it, expect } from "vitest";
import { mapMercadoPagoStatus, asMoneyAmount } from "./status";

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
});
