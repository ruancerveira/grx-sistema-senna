import { describe, it, expect, vi, beforeEach } from "vitest";
import { loadPublicCatalog, loadCustomerPortalData } from "./repo";
import * as core from "./repositories/core";
import * as barbersRepo from "./repositories/barbers";

vi.mock("./repositories/core", () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => {
    throw new Error(msg);
  }),
  safeNotify: vi.fn().mockResolvedValue(undefined),
  writeAudit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./repositories/barbers", () => ({
  listBarbers: vi.fn(),
}));

function makeChain(data: unknown, error: unknown = null) {
  const chain: any = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
    single: vi.fn().mockResolvedValue({ data, error }),
    update: vi.fn().mockReturnThis(),
    then: (resolve: (v: unknown) => void) => resolve({ data, error }),
  };
  return chain;
}

describe("loadPublicCatalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve carregar barbeiros ativos, servicos, closures e occupancy com barber_id", async () => {
    vi.mocked(barbersRepo.listBarbers).mockResolvedValue([
      { id: "senna", name: "Studio Senna", slug: "senna", active: true },
      { id: "barber-2", name: "Will Senna", slug: "will-senna", active: true },
      { id: "inativo", name: "Barbeiro Inativo", slug: "inativo", active: false },
    ]);

    const fakeServices = makeChain([
      { id: "srv-1", name: "Corte Cabelo", price: 50, duration_min: 30, active: true },
    ]);
    const fakeClosures = makeChain([]);
    const fakeAppointments = makeChain([
      { id: "app-1", barber_id: "barber-2", date: "2026-09-30", time: "10:00", service_id: "srv-1", status: "agendado" },
    ]);

    vi.mocked(core.admin).mockReturnValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "services") return fakeServices;
        if (table === "agenda_closures") return fakeClosures;
        if (table === "appointments") return fakeAppointments;
        return makeChain([]);
      }),
    } as any);

    const catalog = await loadPublicCatalog();

    // Barbeiros ativos apenas
    expect(catalog.barbers).toHaveLength(2);
    expect(catalog.barbers.map((b) => b.id)).toEqual(["senna", "barber-2"]);

    // Occupancy deve preservar barberId mapeado
    expect(catalog.occupancy).toHaveLength(1);
    expect(catalog.occupancy[0]).toMatchObject({
      id: "app-1",
      barberId: "barber-2",
      date: "2026-09-30",
      time: "10:00",
    });

    // Serviços mapeados
    expect(catalog.services).toHaveLength(1);
    expect(catalog.services[0].id).toBe("srv-1");
  });
});

describe("loadCustomerPortalData", () => {
  it("deve sanitizar notes como null ao retornar cliente para o portal público", async () => {
    vi.mocked(barbersRepo.listBarbers).mockResolvedValue([
      { id: "senna", name: "Studio Senna", slug: "senna", active: true },
    ]);

    const fakeClients = makeChain([
      {
        id: "cli-1",
        name: "Cliente Secreto",
        phone: "11999999999",
        notes: "CLIENTE VIP - NOTA INTERNA CONFIDENCIAL",
        active: true,
      },
    ]);
    const fakeServices = makeChain([]);
    const fakePlans = makeChain([]);
    const fakeAppointments = makeChain([]);

    vi.mocked(core.admin).mockReturnValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "clients") return fakeClients;
        if (table === "services") return fakeServices;
        if (table === "plans") return fakePlans;
        if (table === "appointments") {
          const apptChain: any = {
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
          };
          return {
            select: vi.fn().mockReturnValue(apptChain),
          };
        }
        return makeChain([]);
      }),
    } as any);

    const data = await loadCustomerPortalData("11999999999");
    expect(data.client).not.toBeNull();
    expect(data.client?.notes).toBeNull();
  });
});
