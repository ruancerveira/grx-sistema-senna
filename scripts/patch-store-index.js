const fs = require('fs');
let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Inject imports
code = code.replace(/import \{ create \} from "zustand";/, 'import { create } from "zustand";\nimport { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";');

// Make BarberState extend SnapshotSlice
code = code.replace(/export interface BarberState \{/, 'export interface BarberState extends SnapshotSlice {');
code = code.replace(/\s+session: SessionUser \| null;\n\s+syncMode: SyncMode;\n\s+syncReady: boolean;\n/, '\n');
code = code.replace(/\s+pullStaffState: \(fresh\?: boolean\) => Promise<void>;\n/, '\n');
code = code.replace(/\s+login: \(email: string, password: string\) => Promise<StoreResult>;\n\s+logout: \(\) => Promise<void>;\n/, '\n');
code = code.replace(/\s+updateSessionProfile: \(partial: Partial<SessionUser>\) => void;\n/, '\n');

// Update create call
code = code.replace(/export const useBarberStore = create<BarberState>\(\)\(\(set, get\) => \(\{/, 'export const useBarberStore = create<BarberState>()((set, get, store) => ({\n  ...createSnapshotSlice(set, get, store),');

// Remove implementations inside store
code = code.replace(/\s+session: null,\n\s+syncMode: "unknown",\n\s+syncReady: false,\n/, '\n');
code = code.replace(/\s+pullStaffState: async \(fresh = false\) => \{[\s\S]*?\},/m, '');
code = code.replace(/\s+login: async \(email, password\) => \{[\s\S]*?\},/m, '');
code = code.replace(/\s+logout: async \(\) => \{[\s\S]*?\},/m, '');
code = code.replace(/\s+updateSessionProfile: \(partial\) => \{[\s\S]*?\},/m, '');

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('index.ts patched.');
