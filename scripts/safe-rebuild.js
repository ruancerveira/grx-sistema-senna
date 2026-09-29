const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// IMPORTS
code = code.replace(
  'import { create } from "zustand";',
  'import { create } from "zustand";\nimport { STAFF_DENIED, pushAudit, auditEntry, actorOf, denyAnonymous } from "./utils";\nimport { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";\nimport { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";'
);

// INTERFACE
code = code.replace(
  'export interface BarberState {',
  'export interface BarberState extends SnapshotSlice, ClientsSlice {\n  runRemote: (op: () => Promise<StoreResult>, rollback?: () => void) => Promise<StoreResult>;'
);

// REMOVE FIELDS FROM INTERFACE
const fieldsToRemove = [
  '  session: SessionUser | null;',
  '  syncMode: SyncMode;',
  '  syncReady: boolean;',
  '  pullStaffState: (fresh?: boolean) => Promise<void>;',
  '  login: (email: string, password: string) => Promise<StoreResult>;',
  '  logout: () => Promise<void>;',
  '  updateSessionProfile: (partial: Partial<SessionUser>) => void;',
  '  createClient: (input: ClientInput) => Promise<StoreResult>;',
  '  updateClient: (id: ID, input: ClientInput) => Promise<StoreResult>;',
  '  deleteClient: (id: ID) => Promise<StoreResult>;'
];
fieldsToRemove.forEach(f => {
  code = code.replace(f + '\n', '');
});

code = code.replace(/export type SyncMode = "unknown" \| "local" \| "remote";\n\n/, '');

// ZUSTAND CREATE
code = code.replace(
  'export const useBarberStore = create<BarberState>()(\n  (set, get) => {\n    const runRemote = async (',
  'export const useBarberStore = create<BarberState>()(\n  (...a) => {\n    const [set, get] = a;\n    const runRemote: BarberState["runRemote"] = async ('
);

// INITIAL STATE
code = code.replace(
  '    return {\n      session: null,\n      syncMode: "unknown",\n      syncReady: false,\n',
  '    return {\n      ...createSnapshotSlice(...a),\n      ...createClientsSlice(...a),\n      runRemote,\n'
);

// REMOVE IMPLEMENTATIONS
// 1. pullStaffState to updateSessionProfile
const s1 = '      pullStaffState: async (fresh = false) => {';
const e1 = '      pullPublicCatalog: async () => {';
code = code.substring(0, code.indexOf(s1)) + code.substring(code.indexOf(e1));

// 2. login/logout
const s2 = '      login: async (email, password) => {';
const e2 = '      createClient: async (input) => {';
code = code.substring(0, code.indexOf(s2)) + code.substring(code.indexOf(e2));

// 3. create/update/delete Client
const s3 = '      createClient: async (input) => {';
const e3 = '      createPlan: async (input) => {';
code = code.substring(0, code.indexOf(s3)) + code.substring(code.indexOf(e3));

// REMOVE UTILS AT BOTTOM
const s4 = 'function auditEntry(';
const e4 = 'function isRecord(';
code = code.substring(0, code.indexOf(s4)) + code.substring(code.indexOf(e4));
code = code.replace(/const STAFF_DENIED: StoreResult[^;]+;\n/g, '');

// REPLACE SYNC MODE CONDITIONS CAREFULLY
code = code.replace(/        if \(get\(\)\.syncMode === "remote"\) \{\n          return runRemote\(\n            \(\) => remoteMutate\.([^\n]+),\n            \(\) => (set\([^)]+\)),\n          \);\n        \}\n        return \{ ok: true \};/g, '        return runRemote(\n            () => remoteMutate.$1,\n            () => $2,\n          );');

code = code.replace(/        if \(get\(\)\.syncMode === "remote"\) \{\n          return runRemote\(\n            \(\) => remoteMutate\.([^\n]+),\n            \(\) => \{\},\n          \)\.then\(\(res\) => \{\n            if \(!res\.ok\) \{\n              \/\/[^\n]+\n              (set\([^)]+\));\n            \}\n            return res;\n          \}\);\n        \}\n        return \{ ok: true \};/g, '        return runRemote(\n            () => remoteMutate.$1,\n            () => {}\n          ).then((res) => {\n            if (!res.ok) {\n              $2;\n            }\n            return res;\n          });');

// Add specific replacements for ok: true as const
code = code.replace(/        if \(get\(\)\.syncMode === "remote"\) \{\n          return runRemote\(\n            \(\) => remoteMutate\.([^\n]+),\n            \(\) => (set\([^)]+\)),\n          \);\n        \}\n        return \{ ok: true as const \};/g, '        return runRemote(\n            () => remoteMutate.$1,\n            () => $2,\n          );');

// Generic replacements for the remaining `if (get().syncMode === "remote")`
code = code.replace(/if \(get\(\)\.syncMode === "remote"\) /g, '');

// Re-export selectors
code += `\nexport const useClients = () => useBarberStore((s) => s.clients);\n`;

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Done cleanly');
