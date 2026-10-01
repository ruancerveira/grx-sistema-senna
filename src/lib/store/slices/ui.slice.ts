import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type SessionUser } from "@/lib/types";

export interface UISlice {
  session: SessionUser | null;
  syncReady: boolean;
  updateSessionProfile: (partial: Partial<SessionUser>) => void;
}

export const createUISlice: StateCreator<
  BarberState,
  [],
  [],
  UISlice
> = (set, get) => ({
  session: null,
  syncReady: false,

  updateSessionProfile: (partial) => {
    set((state) => {
      if (!state.session) return {};
      return {
        session: {
          ...state.session,
          ...partial,
        },
      };
    });
  },
});
