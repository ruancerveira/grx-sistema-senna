"use client";

import { create } from "zustand";
import { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";
import { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";
import { createAppointmentsSlice, type AppointmentsSlice } from "./slices/appointments.slice";
import { createFinancesSlice, type FinancesSlice } from "./slices/finances.slice";
import { createProductsSlice, type ProductsSlice } from "./slices/products.slice";
import { createSubscriptionsSlice, type SubscriptionsSlice } from "./slices/subscriptions.slice";
import { createServicesSlice, type ServicesSlice } from "./slices/services.slice";
import { createSystemSlice, type SystemSlice } from "./slices/system.slice";
import type { StoreResult } from "@/lib/types";

export interface BarberState extends 
  SnapshotSlice, 
  ClientsSlice, 
  AppointmentsSlice, 
  FinancesSlice, 
  ProductsSlice, 
  SubscriptionsSlice, 
  ServicesSlice, 
  SystemSlice 
{
  runRemote: (op: () => Promise<StoreResult>, rollback?: () => void) => Promise<StoreResult>;
}

export const useBarberStore = create<BarberState>()(
  (...a) => {
    const [set, get] = a;

    const runRemote: BarberState["runRemote"] = async (
      op: () => Promise<StoreResult>,
      rollback?: () => void,
    ): Promise<StoreResult> => {
      const result = await op();
      if (!result.ok) {
        if (rollback) rollback();
        return result;
      }
      void get().pullStaffState(true);
      return result;
    };

    return {
      ...createSnapshotSlice(...a),
      ...createClientsSlice(...a),
      ...createAppointmentsSlice(...a),
      ...createFinancesSlice(...a),
      ...createProductsSlice(...a),
      ...createSubscriptionsSlice(...a),
      ...createServicesSlice(...a),
      ...createSystemSlice(...a),
      runRemote,
    };
  }
);

export function useStoreReady(): boolean { return useBarberStore((state) => state.syncReady); }
