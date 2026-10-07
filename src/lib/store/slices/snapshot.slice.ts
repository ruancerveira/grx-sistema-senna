import type { StateCreator } from "zustand";
import type { BarberState } from "../index";
import type { SessionUser, StoreResult } from "@/lib/types";
import {
  fetchStaffState,
  postLogin,
  postLogout,
  fetchHealth,
  fetchMe,
  fetchPublicAgenda,
} from "@/lib/store-remote";
import { sortPlansStable } from "@/lib/plans";
import { toSlotOccupancy } from "@/lib/agenda";

export interface SnapshotSlice {
  barbers: import("@/lib/types").Barber[];
  session: SessionUser | null;
  syncReady: boolean;

  pullStaffState: (fresh?: boolean) => Promise<void>;
  login: (email: string, password: string) => Promise<StoreResult>;
  logout: () => Promise<void>;
  updateSessionProfile: (partial: Partial<SessionUser>) => void;

  bootstrap: (publicOnly?: boolean) => Promise<void>;
  pullPublicCatalog: () => Promise<void>;
}

export const createSnapshotSlice: StateCreator<
  BarberState,
  [],
  [],
  SnapshotSlice
> = (set, get) => ({
  barbers: [],
  session: null,
  syncReady: false,

  pullStaffState: async (fresh = false) => {
    const snapshot = await fetchStaffState(fresh);
    if (snapshot === null) return;
    set({
      barbers: snapshot.barbers || [],
      clients: snapshot.clients,
      plans: sortPlansStable(snapshot.plans),
      services: snapshot.services,
      appointments: snapshot.appointments,
      products: snapshot.products,
      sales: snapshot.sales,
      expenses: snapshot.expenses,
      agendaClosures: snapshot.agendaClosures,
      audit: snapshot.audit,
      occupancy: snapshot.appointments.map(toSlotOccupancy),
    });
  },

  login: async (email: string, password: string) => {
    const res = await postLogin(email, password);
    if (res.ok && res.data) {
      const data = res.data as Record<string, unknown>;
      const user = (data.user as Record<string, unknown> | undefined) ?? data;
      if (user && typeof user.email === "string") {
        const sessionUser: SessionUser = {
          id: typeof user.id === "string" ? user.id : "session",
          email: user.email,
          name: typeof user.name === "string" ? user.name : "Gestor",
          role:
            user.role === "admin" || user.role === "barbeiro" || user.role === "gerente"
              ? user.role
              : "admin",
          ...(typeof user.barberId === "string" ? { barberId: user.barberId } : {}),
          ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl as string | null } : {}),
          ...(user.phone !== undefined ? { phone: user.phone as string | null } : {}),
        };
        set({ session: sessionUser });
        await get().pullStaffState();
      }
    }
    return res;
  },

  logout: async () => {
    await postLogout();
    set({ session: null });
  },

  updateSessionProfile: (partial) => {
    set((state) => ({
      session: state.session ? { ...state.session, ...partial } : null,
      barbers: state.barbers.map((b) =>
        state.session?.barberId && b.id === state.session.barberId
          ? {
              ...b,
              name: partial.name ?? b.name,
              avatarUrl: partial.avatarUrl !== undefined ? partial.avatarUrl : b.avatarUrl,
              phone: partial.phone !== undefined ? partial.phone : b.phone,
            }
          : b,
      ),
    }));
  },

  pullPublicCatalog: async () => {
    const catalog = await fetchPublicAgenda();
    if (catalog === null) return;
    set({
      barbers: catalog.barbers || [],
      services: catalog.services,
      occupancy: catalog.occupancy,
      agendaClosures: catalog.agendaClosures || [],
      syncReady: true,
    });
  },

  bootstrap: async (publicOnly = false) => {
    try {
      if (publicOnly) {
        await get().pullPublicCatalog();
        set({ session: null, syncReady: true });
        return;
      }
      const database = await fetchHealth();
      if (!database) {
        set({ syncReady: true });
        return;
      }
      const me = await fetchMe();
      if (me === null) {
        await get().pullPublicCatalog();
        set({ session: null, syncReady: true });
        return;
      }
      await get().pullStaffState();
      set({ session: me, syncReady: true });
    } catch (error) {
      console.error("[Store] Erro no bootstrap remoto:", error);
      set({ syncReady: true });
    }
  },
});
