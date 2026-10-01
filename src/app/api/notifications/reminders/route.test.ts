import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, POST } from "./route";
import { NextRequest } from "next/server";
import * as staffCookie from "@/lib/auth/staff-cookie";
import * as remindersModule from "@/lib/notifications/reminders";

vi.mock("@/lib/auth/staff-cookie", () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock("@/lib/notifications/reminders", () => ({
  dispatchDailyReminders: vi.fn().mockResolvedValue({
    success: true,
    tomorrowRemindersSent: 2,
    todayRemindersSent: 1,
  }),
  dispatchBroadcastPromo: vi.fn().mockResolvedValue({
    success: true,
    sent: 5,
  }),
}));

describe("Route /api/notifications/reminders - Segurança e Autorização", () => {
  const originalEnv = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-secret-123";
  });

  describe("GET (Disparo Agendado do Vercel Cron)", () => {
    it("deve recusar se o header Authorization estiver ausente", async () => {
      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "GET",
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
    });

    it("deve recusar se o header Authorization tiver token incorreto", async () => {
      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "GET",
        headers: { authorization: "Bearer token-errado" },
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
    });

    it("deve recusar GET mesmo se houver sessão de staff (GET é exclusivo do Vercel Cron)", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
        id: "usr-1",
        name: "Caio Admin",
        email: "gestor@studiosenna.com.br",
        role: "admin",
      });

      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "GET",
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
    });

    it("deve aceitar GET quando o Bearer CRON_SECRET for válido", async () => {
      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "GET",
        headers: { authorization: "Bearer test-secret-123" },
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(remindersModule.dispatchDailyReminders).toHaveBeenCalled();
    });
  });

  describe("POST (Disparo Manual no Painel de Configurações)", () => {
    it("deve recusar POST se o usuário for role 'barbeiro' e não tiver CRON_SECRET", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
        id: "usr-will",
        name: "Will Senna",
        email: "willsenna7@gmail.com",
        role: "barbeiro",
        barberId: "barber-2",
      });

      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "remind" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it("deve aceitar POST pelo botão do painel quando o usuário for role 'admin'", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
        id: "usr-caio",
        name: "Caio Gestor",
        email: "gestor@studiosenna.com.br",
        role: "admin",
        barberId: "senna",
      });

      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "remind" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(remindersModule.dispatchDailyReminders).toHaveBeenCalled();
    });

    it("deve aceitar POST com Bearer CRON_SECRET mesmo sem sessão", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(null);

      const req = new NextRequest("http://localhost:3000/api/notifications/reminders", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer test-secret-123",
        },
        body: JSON.stringify({ action: "remind" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
    });
  });
});
