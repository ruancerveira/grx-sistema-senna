import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { type Plan } from "@/lib/types";
import { type PlanInput } from "@/lib/validation";

import { createSubscriptionsSlice, type SubscriptionsSlice } from "./subscriptions.slice";

const mockRunRemote = vi.fn().mockImplementation(async (remote, rollback) => {
  return { ok: true };
});

const mockPullStaffState = vi.fn().mockResolvedValue({ ok: true });

describe("Store - Subscriptions Slice", () => {
  let store: any;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createStore<SubscriptionsSlice & { runRemote: any, audit: any, session: any, clients: any, pullStaffState: any }>((set, get, api) => ({
      ...createSubscriptionsSlice(set as any, get as any, api as any),
      runRemote: mockRunRemote,
      pullStaffState: mockPullStaffState,
      audit: [],
      clients: [],
      session: { id: "123", name: "Tester" }
    }));
  });

  it("should have initial state", () => {
    const state = store.getState();
    expect(state.plans.length).toBeGreaterThan(0); // SEED_PLANS
  });

  it("createPlan updates state and calls runRemote", async () => {
    const input: PlanInput = {
      name: "Plano Basico",
      price: 100,
      line: "club",
      active: true,
      description: "Test",
      cutsPerMonth: 1,
      benefits: [],
      customPrice: false,
      startDate: null,
      endDate: null,
      
    };

    const result = await store.getState().createPlan(input);

    expect(result.ok).toBe(true);
    const state = store.getState();
    expect(state.plans).toHaveLength(11);
    const created = state.plans.find((p: any) => p.name === "Plano Basico");
    expect(created).toBeDefined();
    expect(created.id).toBeDefined();
    expect(created.createdAt).toBeDefined();
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("updatePlan updates state and calls runRemote", async () => {
    store.setState({
      plans: [{
        id: "plan-1",
        name: "Plano Basico",
        price: 100,
        line: "club",
      active: true,
      description: "Test",
      cutsPerMonth: 1,
      benefits: [],
      customPrice: false,
      startDate: null,
      endDate: null,
        
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().updatePlan("plan-1", {
      name: "Plano Basico",
      price: 120, // updated
      line: "club",
      active: true,
      description: "Test",
      cutsPerMonth: 1,
      benefits: [],
      customPrice: false,
      startDate: null,
      endDate: null,
      
    });
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.plans[0].price).toBe(120);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("deletePlan updates state, cascades to clients and calls runRemote", async () => {
    store.setState({
      plans: [{
        id: "plan-1",
        name: "Plano Basico",
        price: 100,
        line: "club",
      active: true,
      description: "Test",
      cutsPerMonth: 1,
      benefits: [],
      customPrice: false,
      startDate: null,
      endDate: null,
        
        createdAt: "2026-09-01T00:00:00Z"
      }],
      clients: [{
        id: "cli-1",
        name: "João",
        phone: "11999999999",
        planId: "plan-1",
        createdAt: "2026-09-01T00:00:00Z"
      }, {
        id: "cli-2",
        name: "Maria",
        phone: "11888888888",
        planId: "other-plan",
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().deletePlan("plan-1");
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.plans).toHaveLength(0);
    
    // Cascades
    expect(state.clients.find((c: any) => c.id === "cli-1").planId).toBeNull();
    expect(state.clients.find((c: any) => c.id === "cli-2").planId).toBe("other-plan"); // unchanged
    
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("sellPlan calls runRemote and then pullStaffState", async () => {
    const result = await store.getState().sellPlan("cli-1", "plan-1", "pix");
    expect(result.ok).toBe(true);
    
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
    expect(mockPullStaffState).toHaveBeenCalledTimes(1);
  });
});
