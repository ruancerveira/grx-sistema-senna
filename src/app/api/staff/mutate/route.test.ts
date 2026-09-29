import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import * as staffCookie from "@/lib/auth/staff-cookie";
import * as repo from "@/lib/db/repo";

vi.mock("@/lib/auth/staff-cookie", () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock("@/lib/db/repo", () => ({
  insertAppointment: vi.fn(),
  patchAppointment: vi.fn(),
  insertPlan: vi.fn(),
  patchPlan: vi.fn(),
  insertExpense: vi.fn(),
  patchExpense: vi.fn(),
  removeExpense: vi.fn(),
  resetOperational: vi.fn(),
  clearAuditOnly: vi.fn(),
}));

describe("API: POST /api/staff/mutate - Segurança e Isolamento por Barbeiro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makePostRequest(body: unknown): NextRequest {
    return new NextRequest(new URL("http://localhost:3000/api/staff/mutate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  const willBarberSession = {
    id: "will-id",
    email: "Willsenna7@gmail.com",
    name: "Will Senna",
    role: "barbeiro" as const,
    barberId: "barber-2",
    avatarUrl: null,
    phone: null,
  };

  const caioBarberSession = {
    id: "caio-id",
    email: "caiomiranda979@gmail.com",
    name: "Caio Miranda",
    role: "barbeiro" as const,
    barberId: "senna",
    avatarUrl: null,
    phone: null,
  };

  const adminSession = {
    id: "admin-id",
    email: "gestor@studiosenna.com.br",
    name: "Gestor Geral",
    role: "admin" as const,
    avatarUrl: null,
    phone: null,
  };

  it("deve retornar 401 quando não houver sessão ativa", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(null);

    const req = makePostRequest({ op: "createAppointment", input: {} });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toBe("Não autorizado.");
  });

  describe("createAppointment / updateAppointment", () => {
    it("deve neutralizar barberId forjado no payload e forçar o barberId da sessão do barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const payload = {
        op: "createAppointment",
        input: {
          clientId: "cli-1",
          barberId: "senna", // Tentativa de forjar grade do Caio
          serviceId: "srv-1",
          date: "2026-10-01",
          time: "14:00",
        },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);

      // Deve ter chamado insertAppointment com barberId da sessão ('barber-2'), não o forjado ('senna')
      expect(repo.insertAppointment).toHaveBeenCalledWith(
        "Will Senna",
        expect.objectContaining({
          barberId: "barber-2",
        })
      );
    });

    it("deve neutralizar barberId forjado no updateAppointment e forçar o barberId da sessão do barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const payload = {
        op: "updateAppointment",
        id: "appt-123",
        input: {
          barberId: "senna", // Tentativa de transferir agendamento para grade alheia
          notes: "Atualizado",
        },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);

      expect(repo.patchAppointment).toHaveBeenCalledWith(
        "Will Senna",
        "appt-123",
        expect.objectContaining({
          barberId: "barber-2",
          notes: "Atualizado",
        })
      );
    });

    it("deve permitir que admin defina o barberId enviado no payload", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(adminSession);

      const payload = {
        op: "createAppointment",
        input: {
          clientId: "cli-1",
          barberId: "barber-2",
          serviceId: "srv-1",
          date: "2026-10-01",
          time: "14:00",
        },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);

      expect(repo.insertAppointment).toHaveBeenCalledWith(
        "Gestor Geral",
        expect.objectContaining({
          barberId: "barber-2",
        })
      );
    });
  });

  describe("createPlan / updatePlan", () => {
    it("deve forçar barberId da sessão ao criar plano", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(caioBarberSession);

      const payload = {
        op: "createPlan",
        id: "plan-1",
        input: {
          name: "Plano Premium",
          barberId: "barber-2", // Forjado
        },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);

      expect(repo.insertPlan).toHaveBeenCalledWith(
        "Caio Miranda",
        expect.objectContaining({
          barberId: "senna",
        }),
        "plan-1"
      );
    });

    it("deve forçar barberId da sessão ao atualizar plano", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(caioBarberSession);

      const payload = {
        op: "updatePlan",
        id: "plan-1",
        input: {
          name: "Plano Editado",
          barberId: "barber-2", // Forjado
        },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);

      expect(repo.patchPlan).toHaveBeenCalledWith(
        "Caio Miranda",
        "plan-1",
        expect.objectContaining({
          barberId: "senna",
        })
      );
    });
  });

  describe("Bloqueio de Despesas para Barbeiros", () => {
    it("deve retornar 403 quando barbeiro tentar criar despesa", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const res = await POST(
        makePostRequest({
          op: "createExpense",
          input: { description: "Conta", amount: 100 },
        })
      );

      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("Barbeiros não possuem permissão para gerenciar despesas.");
      expect(repo.insertExpense).not.toHaveBeenCalled();
    });

    it("deve retornar 403 quando barbeiro tentar atualizar despesa", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const res = await POST(
        makePostRequest({
          op: "updateExpense",
          id: "exp-1",
          input: { amount: 200 },
        })
      );

      expect(res.status).toBe(403);
      expect(repo.patchExpense).not.toHaveBeenCalled();
    });

    it("deve retornar 403 quando barbeiro tentar deletar despesa", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const res = await POST(
        makePostRequest({
          op: "deleteExpense",
          id: "exp-1",
        })
      );

      expect(res.status).toBe(403);
      expect(repo.removeExpense).not.toHaveBeenCalled();
    });

    it("deve permitir que admin crie despesas", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(adminSession);

      const res = await POST(
        makePostRequest({
          op: "createExpense",
          input: { description: "Luz", amount: 150 },
        })
      );

      expect(res.status).toBe(200);
      expect(repo.insertExpense).toHaveBeenCalledWith("Gestor Geral", {
        description: "Luz",
        amount: 150,
      });
    });
  });
});
