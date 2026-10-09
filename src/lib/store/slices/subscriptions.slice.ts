import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type Plan, type StoreResult, type ID } from "@/lib/types";
import { type PlanInput } from "@/lib/validation";
import { nowISO } from "@/lib/utils";
import { auditEntry, actorOf, pushAudit } from "../utils";
import { remoteMutate } from "@/lib/store-remote";
import { planIdForLine, sortPlansStable } from "@/lib/plans";
import { SEED_PLANS } from "@/lib/seed";

export interface SubscriptionsSlice {
  plans: Plan[];
  createPlan: (input: PlanInput) => Promise<StoreResult>;
  updatePlan: (id: ID, input: PlanInput) => Promise<StoreResult>;
  deletePlan: (id: ID) => Promise<StoreResult>;
  sellPlan: (clientId: ID, planId: ID, paymentMethod: string) => Promise<StoreResult>;
}

export const createSubscriptionsSlice: StateCreator<
  BarberState,
  [],
  [],
  SubscriptionsSlice
> = (set, get) => ({
  plans: SEED_PLANS,

  createPlan: async (input) => {
    const prevPlans = get().plans;
    const prevAudit = get().audit;
    const barberId = input.barberId || get().session?.barberId || "senna";
    const planInput = { ...input, barberId };
    const plan: Plan = {
      id: planIdForLine(input.line),
      barberId,
      createdAt: nowISO(),
      ...input,
    };

    set((state) => ({
      plans: sortPlansStable([plan, ...state.plans]),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "criar",
          "plano",
          plan.id,
          `Plano "${plan.name}" criado.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.createPlan(planInput),
      () => set({ plans: prevPlans, audit: prevAudit })
    );
  },

  updatePlan: async (id, input) => {
    const prevPlans = get().plans;
    const prevAudit = get().audit;

    set((state) => ({
      plans: sortPlansStable(state.plans.map((p) => (p.id === id ? { ...p, ...input } : p))),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "editar",
          "plano",
          id,
          `Plano "${input.name}" atualizado.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.updatePlan(id, input),
      () => set({ plans: prevPlans, audit: prevAudit })
    );
  },

  deletePlan: async (id) => {
    const prevPlans = get().plans;
    const prevClients = get().clients;
    const prevAudit = get().audit;
    const plan = prevPlans.find((p) => p.id === id);

    set((state) => ({
      plans: state.plans.filter((p) => p.id !== id),
      clients: state.clients.map((c) => (c.planId === id ? { ...c, planId: null } : c)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "excluir",
          "plano",
          id,
          `Plano "${plan?.name ?? id}" removido; clientes desvinculados.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.deletePlan(id),
      () => set({ plans: prevPlans, clients: prevClients, audit: prevAudit })
    );
  },

  sellPlan: async (clientId, planId, paymentMethod) => {
    return get().runRemote(
      () => remoteMutate.sellPlan(clientId, planId, paymentMethod),
      () => {}
    ).then(async (res) => {
      if (res.ok) {
        await get().pullStaffState();
      }
      return res;
    });
  },
});
