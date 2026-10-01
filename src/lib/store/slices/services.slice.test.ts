import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { type ServiceInput } from "@/lib/validation";
import { createServicesSlice, type ServicesSlice } from "./services.slice";

const mockRunRemote = vi.fn().mockImplementation(async (remote, rollback) => {
  return { ok: true };
});

describe("Store - Services Slice", () => {
  let store: any;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createStore<ServicesSlice & { runRemote: any, audit: any, session: any, appointments: any }>((set, get, api) => ({
      ...createServicesSlice(set as any, get as any, api as any),
      runRemote: mockRunRemote,
      audit: [],
      appointments: [],
      session: { id: "123", name: "Tester" }
    }));
  });

  it("should have initial state", () => {
    const state = store.getState();
    expect(state.services).toEqual([]);
  });

  it("createService updates state and calls runRemote", async () => {
    const input: ServiceInput = {
      name: "Corte",
      price: 50,
      durationMin: 30,
      active: true,
    };

    const result = await store.getState().createService(input);

    expect(result.ok).toBe(true);
    const state = store.getState();
    expect(state.services).toHaveLength(1);
    expect(state.services[0].name).toBe("Corte");
    expect(state.services[0].id).toBeDefined();
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("updateService updates state and calls runRemote", async () => {
    store.setState({
      services: [{
        id: "srv-1",
        name: "Corte",
        price: 50,
        durationMin: 30,
        active: true,
      }]
    });

    const result = await store.getState().updateService("srv-1", {
      name: "Corte",
      price: 60, // updated
      durationMin: 30,
      active: true,
    });
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.services[0].price).toBe(60);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("deleteService blocks if there are linked appointments", async () => {
    store.setState({
      services: [{
        id: "srv-1",
        name: "Corte",
        price: 50,
        durationMin: 30,
        active: true,
      }],
      appointments: [{
        id: "app-1",
        serviceId: "srv-1",
      }]
    });

    const result = await store.getState().deleteService("srv-1");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Cancele-os antes de excluir/);
    
    expect(mockRunRemote).not.toHaveBeenCalled();
    const state = store.getState();
    expect(state.services).toHaveLength(1);
  });

  it("deleteService removes service and calls runRemote", async () => {
    store.setState({
      services: [{
        id: "srv-1",
        name: "Corte",
        price: 50,
        durationMin: 30,
        active: true,
      }],
      appointments: []
    });

    const result = await store.getState().deleteService("srv-1");
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.services).toHaveLength(0);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });
});
