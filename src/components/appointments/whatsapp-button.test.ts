import { describe, it, expect } from "vitest";
import {
  normalizePhoneForWhatsApp,
  buildAppointmentWhatsAppUrl,
} from "./whatsapp-button";

describe("whatsapp-button - Normalização e URL de Confirmação", () => {
  it("normaliza telefones com DDD brasileiro adicionando o DDI 55", () => {
    expect(normalizePhoneForWhatsApp("(11) 99999-8888")).toBe("5511999998888");
    expect(normalizePhoneForWhatsApp("11988887777")).toBe("5511988887777");
    expect(normalizePhoneForWhatsApp("1133334444")).toBe("551133334444");
  });

  it("mantém números que já possuem DDI 55", () => {
    expect(normalizePhoneForWhatsApp("+55 (11) 99999-8888")).toBe("5511999998888");
    expect(normalizePhoneForWhatsApp("5511988887777")).toBe("5511988887777");
  });

  it("retorna null para telefones inválidos ou vazios", () => {
    expect(normalizePhoneForWhatsApp(null)).toBeNull();
    expect(normalizePhoneForWhatsApp("")).toBeNull();
    expect(normalizePhoneForWhatsApp("1234")).toBeNull();
  });

  it("gera a URL oficial wa.me com mensagem personalizada amigável", () => {
    const url = buildAppointmentWhatsAppUrl({
      phone: "11999998888",
      clientName: "Carlos Cliente",
      date: "2026-11-10",
      time: "14:30",
      serviceName: "Corte & Barba",
    });

    expect(url).not.toBeNull();
    expect(url).toContain("https://wa.me/5511999998888?text=");
    const decoded = decodeURIComponent(url!);
    expect(decoded).toContain("Carlos Cliente");
    expect(decoded).toContain("10/11/2026");
    expect(decoded).toContain("14:30");
    expect(decoded).toContain("Corte & Barba");
  });
});
