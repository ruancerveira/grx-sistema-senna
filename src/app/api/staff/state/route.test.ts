import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";
import * as staffCookie from "@/lib/auth/staff-cookie";
import * as repo from "@/lib/db/repo";
import type { StoreSnapshot } from "@/lib/db/repo";

vi.mock("@/lib/auth/staff-cookie", () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock("@/lib/db/repo", () => ({
  loadSnapshot: vi.fn(),
}));

vi.mock("@/lib/notifications/reminders", () => ({
  autoRunRemindersBackground: vi.fn(),
}));

describe("API: GET /api/staff/state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockSnapshot: StoreSnapshot = {
    barbers: [
      { id: "senna", name: "Studio Senna", slug: "senna", email: "senna@studiosenna.com.br", phone: null, avatarUrl: null, active: true },
      { id: "barber-2", name: "Will Senna", slug: "barber-2", email: "will@studiosenna.com.br", phone: null, avatarUrl: null, active: true },
    ],
    clients: [],
    appointments: [
      {
        id: "app-1",
        clientId: "cli-1",
        barberId: "senna",
        serviceId: "srv-1",
        date: "2024-05-10",
        time: "10:00",
        price: 50,
        listPrice: 50,
        priceKind: "tabela",
        status: "agendado",
        notes: null,
        createdAt: "2024-05-10T10:00:00Z",
      },
      {
        id: "app-2",
        clientId: "cli-2",
        barberId: "barber-2",
        serviceId: "srv-1",
        date: "2024-05-10",
        time: "11:00",
        price: 60,
        listPrice: 60,
        priceKind: "tabela",
        status: "agendado",
        notes: null,
        createdAt: "2024-05-10T11:00:00Z",
      },
    ],
    services: [],
    plans: [],
    products: [],
    sales: [],
    expenses: [
      {
        id: "exp-1",
        description: "Conta de Luz",
        amount: 250,
        kind: "fixa",
        category: "energia",
        date: "2024-05-01",
        recurring: false,
        barberId: null,
        createdAt: "2024-05-01T10:00:00Z",
      },
    ],
    audit: [],
    occupancy: [
      { id: "app-1", barberId: "senna", date: "2024-05-10", time: "10:00", serviceId: "srv-1", status: "agendado" },
      { id: "app-2", barberId: "barber-2", date: "2024-05-10", time: "11:00", serviceId: "srv-1", status: "agendado" },
    ],
    agendaClosures: [],
  };

  function createRequest(): NextRequest {
    return new NextRequest(new URL("http://localhost:3000/api/staff/state"), {
      method: "GET",
    });
  }

  it("deve retornar 401 quando não houver sessão ativa", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue(null);

    const res = await GET(createRequest());
    expect(res.status).toBe(401);
  });

  it("deve retornar snapshot completo consolidado para sessão com role 'admin'", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
      id: "admin-id",
      email: "gestor@studiosenna.com.br",
      name: "Gestor",
      role: "admin",
      avatarUrl: null,
      phone: null,
    });
    vi.mocked(repo.loadSnapshot).mockResolvedValue(JSON.parse(JSON.stringify(mockSnapshot)));

    const res = await GET(createRequest());
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.appointments).toHaveLength(2);
    expect(json.expenses).toHaveLength(1);
    expect(json.occupancy).toHaveLength(2);
  });

  it("deve filtrar agendamentos e despesas para sessão de barbeiro (role 'barbeiro')", async () => {
    vi.mocked(staffCookie.requireStaffSession).mockResolvedValue({
      id: "barber-2-id",
      email: "will@studiosenna.com.br",
      name: "Will Senna",
      role: "barbeiro",
      avatarUrl: null,
      phone: null,
      barberId: "barber-2",
    });
    vi.mocked(repo.loadSnapshot).mockResolvedValue(JSON.parse(JSON.stringify(mockSnapshot)));

    const res = await GET(createRequest());
    expect(res.status).toBe(200);

    const json = await res.json();
    // Apenas o agendamento do barber-2 deve ser entregue
    expect(json.appointments).toHaveLength(1);
    expect(json.appointments[0].id).toBe("app-2");
    expect(json.appointments[0].barberId).toBe("barber-2");

    // Despesas corporativas da barbearia devem ser ocultadas
    expect(json.expenses).toHaveLength(0);

    // Ocupação filtrada para o barbeiro
    expect(json.occupancy).toHaveLength(1);
    expect(json.occupancy[0].id).toBe("app-2");
  });
});
