import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type StoreResult, type AuditEntry } from "@/lib/types";
import { type BackupPayload } from "@/lib/validation";
import { remoteMutate, fetchBackupPayload, postRestoreBackup } from "@/lib/store-remote";
import { denyAnonymous, STAFF_DENIED } from "../utils";

export interface SystemSlice {
  audit: AuditEntry[];
  resetDemoData: () => Promise<StoreResult>;
  clearAuditOnly: () => Promise<StoreResult>;
  exportBackup: () => Promise<BackupPayload | null>;
  restoreBackup: (payload: BackupPayload, mode: "merge" | "replace") => Promise<StoreResult>;
}

export const createSystemSlice: StateCreator<
  BarberState,
  [],
  [],
  SystemSlice
> = (set, get) => ({
  audit: [],
  resetDemoData: async () => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.resetOperational());
  },

  clearAuditOnly: async () => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.clearAuditOnly());
  },

  exportBackup: async () => {
    if (denyAnonymous(get().session)) throw new Error("Acesso negado");
    return fetchBackupPayload();
  },

  restoreBackup: async (payload, mode) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    
    return postRestoreBackup(payload, mode).then((res) => {
      if (res.ok) {
        get().pullStaffState();
      }
      return res;
    });
  },
});
