import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import * as staffCookie from "@/lib/auth/staff-cookie";
import * as repo from "@/lib/db/repo";

vi.mock("@/lib/auth/staff-cookie", () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock("@/lib/db/repo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/repo")>();
  return {
    ...actual,
    insertClient: vi.fn(),
    patchClient: vi.fn(),
    removeClient: vi.fn(),
    archiveClient: vi.fn(),
    canBarberAccessClient: vi.fn().mockResolvedValue(true),
    insertAppointment: vi.fn(),
    patchAppointment: vi.fn(),
    removeAppointment: vi.fn(),
    setAppointmentStatus: vi.fn(),
    canBarberAccessAppointment: vi.fn().mockResolvedValue(true),
    insertPlan: vi.fn(),
    patchPlan: vi.fn(),
    removePlan: vi.fn(),
    canBarberAccessPlan: vi.fn().mockResolvedValue(true),
    insertService: vi.fn(),
    patchService: vi.fn(),
    removeService: vi.fn(),
    canBarberAccessService: vi.fn().mockResolvedValue(true),
    insertExpense: vi.fn(),
    patchExpense: vi.fn(),
    removeExpense: vi.fn(),
    canBarberAccessExpense: vi.fn().mockResolvedValue(true),
    resetOperational: vi.fn(),
    clearAuditOnly: vi.fn(),
    sellPlan: vi.fn().mockResolvedValue({ ok: true }),
  };
});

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

  describe("createAppointment / updateAppointment / deleteAppointment", () => {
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

      expect(repo.insertAppointment).toHaveBeenCalledWith(
        "Will Senna",
        expect.objectContaining({
          barberId: "barber-2",
        })
      );
    });

    it("deve neutralizar barberId forjado no updateAppointment e forçar o barberId da sessão do barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessAppointment).mockResolvedValue(true);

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

    it("deve rejeitar (403) quando barbeiro tentar alterar agendamento de outro profissional", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessAppointment).mockResolvedValue(false);

      const payload = {
        op: "updateAppointment",
        id: "appt-caio-999",
        input: { notes: "Tentando alterar agendamento do Caio" },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toContain("outro profissional");
      expect(repo.patchAppointment).not.toHaveBeenCalled();
    });

    it("deve rejeitar (403) quando barbeiro tentar deletar agendamento de outro profissional", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessAppointment).mockResolvedValue(false);

      const payload = {
        op: "deleteAppointment",
        id: "appt-caio-999",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.removeAppointment).not.toHaveBeenCalled();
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

  describe("createPlan / updatePlan / deletePlan", () => {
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
      vi.mocked(repo.canBarberAccessPlan).mockResolvedValue(true);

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

    it("deve rejeitar (403) quando Will tentar alterar plano do Caio", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessPlan).mockResolvedValue(false);

      const payload = {
        op: "updatePlan",
        id: "plan-caio",
        input: { name: "Plano Roubado" },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.patchPlan).not.toHaveBeenCalled();
    });

    it("deve rejeitar (403) quando Will tentar deletar plano do Caio", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessPlan).mockResolvedValue(false);

      const payload = {
        op: "deletePlan",
        id: "plan-caio",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.removePlan).not.toHaveBeenCalled();
    });
  });

  describe("Serviços: updateService / deleteService", () => {
    it("deve rejeitar (403) quando barbeiro tentar editar serviço de outro barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessService).mockResolvedValue(false);

      const payload = {
        op: "updateService",
        id: "srv-caio",
        input: { name: "Corte do Will" },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.patchService).not.toHaveBeenCalled();
    });

    it("deve rejeitar (403) quando barbeiro tentar deletar serviço de outro barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessService).mockResolvedValue(false);

      const payload = {
        op: "deleteService",
        id: "srv-caio",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.removeService).not.toHaveBeenCalled();
    });
  });

  describe("Clientes: createClient / updateClient / deleteClient / archiveClient", () => {
    it("deve atribuir preferredBarberId da sessão ao criar cliente", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const payload = {
        op: "createClient",
        input: { name: "Novo Cliente Will", phone: "11999991111" },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);
      expect(repo.insertClient).toHaveBeenCalledWith(
        "Will Senna",
        expect.objectContaining({ preferredBarberId: "barber-2" }),
        undefined
      );
    });

    it("deve rejeitar (403) quando barbeiro tentar alterar cliente de outro barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessClient).mockResolvedValue(false);

      const payload = {
        op: "updateClient",
        id: "cli-caio",
        input: { name: "Nome Alterado" },
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.patchClient).not.toHaveBeenCalled();
    });

    it("deve rejeitar (403) quando barbeiro tentar deletar cliente de outro barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessClient).mockResolvedValue(false);

      const payload = {
        op: "deleteClient",
        id: "cli-caio",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.removeClient).not.toHaveBeenCalled();
    });

    it("deve rejeitar (403) quando barbeiro tentar arquivar cliente de outro barbeiro", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessClient).mockResolvedValue(false);

      const payload = {
        op: "archiveClient",
        id: "cli-caio",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      expect(repo.archiveClient).not.toHaveBeenCalled();
    });
  });

  describe("sellPlan - Isolamento de Vendas de Planos", () => {
    it("deve rejeitar (403) quando Will tentar vender plano do Caio", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessPlan).mockResolvedValue(false);

      const payload = {
        op: "sellPlan",
        clientId: "cli-1",
        planId: "plano-caio",
        paymentMethod: "pix",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("Você não tem permissão para vender planos de outro profissional.");
      expect(repo.sellPlan).not.toHaveBeenCalled();
    });

    it("deve autorizar (200) quando Will vender plano pertencente a ele", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessPlan).mockResolvedValue(true);
      vi.mocked(repo.sellPlan).mockResolvedValue({ ok: true });

      const payload = {
        op: "sellPlan",
        clientId: "cli-1",
        planId: "plano-will",
        paymentMethod: "dinheiro",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);
      expect(repo.sellPlan).toHaveBeenCalledWith("Will Senna", "cli-1", "plano-will", "dinheiro");
    });

    it("deve autorizar (200) quando administrador vender qualquer plano", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(adminSession);
      vi.mocked(repo.sellPlan).mockResolvedValue({ ok: true });

      const payload = {
        op: "sellPlan",
        clientId: "cli-1",
        planId: "plano-qualquer",
        paymentMethod: "cartao_credito",
      };

      const res = await POST(makePostRequest(payload));
      expect(res.status).toBe(200);
      expect(repo.canBarberAccessPlan).not.toHaveBeenCalled();
      expect(repo.sellPlan).toHaveBeenCalledWith("Gestor Geral", "cli-1", "plano-qualquer", "cartao_credito");
    });
  });

  describe("Despesas por barbeiro", () => {
    it("força o barberId da sessão ao barbeiro criar despesa (ignora dono forjado)", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const res = await POST(
        makePostRequest({
          op: "createExpense",
          input: { description: "Conta de luz", amount: 100, category: "Barbearia / Geral", barberId: "senna" },
        })
      );

      expect(res.status).toBe(200);
      expect(repo.insertExpense).toHaveBeenCalledWith(
        "Will Senna",
        expect.objectContaining({ barberId: "barber-2" })
      );
    });

    it("rejeita (403) barbeiro lançando despesa do Senna Shop", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);

      const res = await POST(
        makePostRequest({
          op: "createExpense",
          input: { description: "Reposição", amount: 100, category: "Senna Shop / Bebidas" },
        })
      );

      expect(res.status).toBe(403);
      expect(repo.insertExpense).not.toHaveBeenCalled();
    });

    it("rejeita (403) Will atualizando despesa de outro profissional", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessExpense).mockResolvedValueOnce(false);

      const res = await POST(
        makePostRequest({
          op: "updateExpense",
          id: "exp-caio",
          input: { description: "Aluguel", amount: 200, category: "Barbearia / Aluguel" },
        })
      );

      expect(res.status).toBe(403);
      expect(repo.patchExpense).not.toHaveBeenCalled();
    });

    it("rejeita (403) Will removendo despesa de outro profissional", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessExpense).mockResolvedValueOnce(false);

      const res = await POST(makePostRequest({ op: "deleteExpense", id: "exp-caio" }));

      expect(res.status).toBe(403);
      expect(repo.removeExpense).not.toHaveBeenCalled();
    });

    it("permite Will atualizar e remover a própria despesa", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(willBarberSession);
      vi.mocked(repo.canBarberAccessExpense).mockResolvedValue(true);

      const upd = await POST(
        makePostRequest({
          op: "updateExpense",
          id: "exp-will",
          input: { description: "Navalhas", amount: 80, category: "Barbearia / Insumos" },
        })
      );
      expect(upd.status).toBe(200);
      expect(repo.patchExpense).toHaveBeenCalledWith(
        "Will Senna",
        "exp-will",
        expect.objectContaining({ barberId: "barber-2" })
      );

      const del = await POST(makePostRequest({ op: "deleteExpense", id: "exp-will" }));
      expect(del.status).toBe(200);
      expect(repo.removeExpense).toHaveBeenCalledWith("Will Senna", "exp-will");
    });

    it("deve permitir que admin crie despesas sem checagem de posse", async () => {
      vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(adminSession);

      const res = await POST(
        makePostRequest({
          op: "createExpense",
          input: { description: "Luz", amount: 150 },
        })
      );

      expect(res.status).toBe(200);
      expect(repo.canBarberAccessExpense).not.toHaveBeenCalled();
      expect(repo.insertExpense).toHaveBeenCalledWith("Gestor Geral", {
        description: "Luz",
        amount: 150,
      });
    });
  });
});

