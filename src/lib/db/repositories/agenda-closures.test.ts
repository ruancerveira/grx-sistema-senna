import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  insertAgendaClosure,
  removeAgendaClosure,
} from "./agenda-closures";
import * as core from "./core";

vi.mock("./core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err: unknown, msg: string) => {
    throw new Error(msg);
  }),
  writeAudit: vi.fn(),
  safeNotify: vi.fn(),
}));

interface MockChain {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
}

const makeChain = (data: unknown = null, error: unknown = null): MockChain => {
  const chain = {} as MockChain;
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.in = vi.fn().mockReturnValue(chain);
  chain.insert = vi.fn().mockResolvedValue({ data, error });
  chain.update = vi.fn().mockReturnValue(chain);
  chain.delete = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockResolvedValue({ data, error });
  return chain;
};

describe("agenda-closures repository (Batch insert otimizado)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("insere slots de 30 minutos em lote único quando não há conflitos", async () => {
    const closuresChain = makeChain();
    const apptsChain = makeChain([]);

    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "agenda_closures") return closuresChain;
        if (table === "appointments") return apptsChain;
        return makeChain();
      }),
    };
    vi.mocked(core.admin).mockReturnValue(db as unknown as ReturnType<typeof core.admin>);

    await insertAgendaClosure("Gestor", {
      date: "2026-11-10",
      startTime: "14:00",
      endTime: "15:30",
      reason: "Almoço da equipe",
    });

    expect(db.from).toHaveBeenCalledWith("agenda_closures");
    // 14:00 às 15:30 = 3 slots de 30 min (14:00-14:30, 14:30-15:00, 15:00-15:30)
    expect(closuresChain.insert).toHaveBeenCalledTimes(1);
    const insertedRows = closuresChain.insert.mock.calls[0][0];
    expect(insertedRows).toHaveLength(3);
    expect(insertedRows[0]).toEqual({
      date: "2026-11-10",
      start_time: "14:00",
      end_time: "14:30",
      reason: "Almoço da equipe",
    });
    expect(insertedRows[2]).toEqual({
      date: "2026-11-10",
      start_time: "15:00",
      end_time: "15:30",
      reason: "Almoço da equipe",
    });

    expect(core.writeAudit).toHaveBeenCalledWith(
      "Gestor",
      "criar",
      "agenda_closure",
      null,
      "Agenda fechada em 2026-11-10 das 14:00 às 15:30.",
    );
  });

  it("ignora e não insere se o intervalo for nulo ou inválido", async () => {
    const closuresChain = makeChain();
    const db = {
      from: vi.fn().mockReturnValue(closuresChain),
    };
    vi.mocked(core.admin).mockReturnValue(db as unknown as ReturnType<typeof core.admin>);

    await insertAgendaClosure("Gestor", {
      date: "2026-11-10",
      startTime: "15:00",
      endTime: "14:00",
      reason: "Inválido",
    });

    expect(closuresChain.insert).not.toHaveBeenCalled();
  });

  it("cancela agendamentos conflitantes em batch update único e dispara notificações paralelas", async () => {
    const closuresChain = makeChain();
    const mockAppointments = [
      {
        id: "appt-1",
        time: "14:00",
        date: "2026-11-10",
        clients: { name: "Carlos", phone: "11999999999" },
      },
      {
        id: "appt-2",
        time: "14:30",
        date: "2026-11-10",
        clients: { name: "Marcos", phone: "11888888888" },
      },
      {
        id: "appt-3",
        time: "16:00", // fora do horário fechado (14:00 - 15:00)
        date: "2026-11-10",
        clients: { name: "João", phone: "11777777777" },
      },
    ];

    const apptsChain = makeChain();
    // mock query returning appointments
    apptsChain.in = vi.fn().mockImplementation((col: string, values: unknown[]) => {
      if (col === "status") {
        return Promise.resolve({ data: mockAppointments, error: null });
      }
      if (col === "id") {
        // Chamada de batch update `.in("id", conflictIds)`
        expect(values).toEqual(["appt-1", "appt-2"]);
        return Promise.resolve({ data: null, error: null });
      }
      return apptsChain;
    });

    const db = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "agenda_closures") return closuresChain;
        if (table === "appointments") return apptsChain;
        return makeChain();
      }),
    };
    vi.mocked(core.admin).mockReturnValue(db as unknown as ReturnType<typeof core.admin>);

    await insertAgendaClosure("Gestor", {
      date: "2026-11-10",
      startTime: "14:00",
      endTime: "15:00",
      reason: "Reunião de emergência",
    });

    // 1 batch update para cancelar
    expect(apptsChain.update).toHaveBeenCalledWith({ status: "cancelado" });
    expect(core.safeNotify).toHaveBeenCalledTimes(2);
    expect(core.safeNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientType: "client",
        recipientId: "11999999999",
        title: "Agendamento Cancelado",
      }),
    );
    expect(core.safeNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientType: "client",
        recipientId: "11888888888",
        title: "Agendamento Cancelado",
      }),
    );
  });

  it("remove fechamento de agenda e registra auditoria", async () => {
    const chain = makeChain({ date: "2026-11-10", created_at: "2026-11-03T10:00:00Z" });
    const db = {
      from: vi.fn().mockReturnValue(chain),
    };
    vi.mocked(core.admin).mockReturnValue(db as unknown as ReturnType<typeof core.admin>);

    await removeAgendaClosure("Gestor", "closure-123");

    expect(db.from).toHaveBeenCalledWith("agenda_closures");
    expect(chain.delete).toHaveBeenCalled();
    expect(core.writeAudit).toHaveBeenCalledWith(
      "Gestor",
      "excluir",
      "agenda_closure",
      "closure-123",
      "Agenda reaberta (fechamento cancelado).",
    );
  });
});
