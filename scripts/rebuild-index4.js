const fs = require('fs');

let code = fs.readFileSync('src/lib/store.ts', 'utf8');

// 1. Imports
code = code.replace(
  /import \{ create \} from "zustand";/,
  `import { create } from "zustand";\nimport { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";\nimport { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";\nimport { STAFF_DENIED, pushAudit, auditEntry, actorOf, denyAnonymous } from "./utils";`
);

// 2. Interface
code = code.replace(
  /export interface BarberState \{/,
  `export interface BarberState extends SnapshotSlice, ClientsSlice {\n  runRemote: (op: () => Promise<StoreResult>, rollback?: () => void) => Promise<StoreResult>;`
);

// 3. Remove snapshot/clients fields from interface
code = code.replace(/\s+session: SessionUser \| null;\r?\n\s+syncMode: SyncMode;\r?\n\s+syncReady: boolean;\r?\n/g, '\n');
code = code.replace(/\s+pullStaffState: \(fresh\?: boolean\) => Promise<void>;\r?\n/g, '\n');
code = code.replace(/\s+login: \(email: string, password: string\) => Promise<StoreResult>;\r?\n\s+logout: \(\) => Promise<void>;\r?\n/g, '\n');
code = code.replace(/\s+updateSessionProfile: \(partial: Partial<SessionUser>\) => void;\r?\n/g, '\n');
code = code.replace(/\s+createClient: \(input: ClientInput\) => Promise<StoreResult>;\r?\n/g, '\n');
code = code.replace(/\s+updateClient: \(id: ID, input: ClientInput\) => Promise<StoreResult>;\r?\n/g, '\n');
code = code.replace(/\s+deleteClient: \(id: ID\) => Promise<StoreResult>;\r?\n/g, '\n');
code = code.replace(/export type SyncMode = "unknown" \| "local" \| "remote";\r?\n\r?\n/, '');

// 4. Update create call and runRemote
code = code.replace(
  /export const useBarberStore = create<BarberState>\(\)\(\r?\n\s*\(set, get\) => \{/m,
  `export const useBarberStore = create<BarberState>()(\n  (...a) => {\n    const [set, get] = a;`
);

code = code.replace(
  /const runRemote = async \(/,
  `const runRemote: BarberState["runRemote"] = async (`
);

// REPLACE RETURN WITH SLICES
code = code.replace(
  /return \{\s*session: null,\s*syncMode: "remote",\s*syncReady: false,\s*/m,
  `return {\n      ...createSnapshotSlice(...a),\n      ...createClientsSlice(...a),\n      runRemote,\n`
);

// 5. Remove implementations
// Remove pullStaffState to updateSessionProfile
const pullStaffStateStart = code.indexOf('pullStaffState: async (fresh = false) => {');
const pullPublicCatalogStart = code.indexOf('pullPublicCatalog: async () => {');
if (pullStaffStateStart > -1 && pullPublicCatalogStart > -1) {
    code = code.substring(0, pullStaffStateStart) + code.substring(pullPublicCatalogStart);
}

// Remove login, logout, updateSessionProfile
const loginStart = code.indexOf('login: async (email, password) => {');
const createClientStart = code.indexOf('createClient: async (input) => {');
if (loginStart > -1 && createClientStart > -1) {
    code = code.substring(0, loginStart) + code.substring(createClientStart);
}

// Remove createClient to deleteClient
const createClientPos = code.indexOf('createClient: async (input) => {');
const createPlanPos = code.indexOf('createPlan: async (input) => {');
if (createClientPos > -1 && createPlanPos > -1) {
    code = code.substring(0, createClientPos) + code.substring(createPlanPos);
}

// Remove utils
const auditEntryStart = code.indexOf('function auditEntry(');
const isRecordStart = code.indexOf('function isRecord(');
if (auditEntryStart > -1 && isRecordStart > -1) {
    code = code.substring(0, auditEntryStart) + code.substring(isRecordStart);
}
code = code.replace(/const STAFF_DENIED[^;]+;\r?\n/g, '');

// Strip if (get().syncMode === 'remote')
code = code.replace(/\s*if \(get\(\)\.syncMode === "remote"\) \{\s*return runRemote\(/g, '\n        return runRemote(');
code = code.replace(/\s*\);\s*\}\s*return \{ ok: (true|true as const) \};/g, '\n        );');
code = code.replace(/\s*\)\.then\(\(res\) => \{\s*if \(!res\.ok\) \{\s*\/\/[^\n]+\s*(set\([^)]+\));\s*\}\s*return res;\s*\}\);\s*\}\s*return \{ ok: true \};/g, '\n        ).then((res) => {\n            if (!res.ok) {\n              $1;\n            }\n            return res;\n          });');


// Fix syncReady
code = code.replace(/\s*syncReady: true,/g, '');
code = code.replace(/if \(!get\(\)\.syncReady\) return;/g, '');

// Re-export selectors
code += `\nexport const useClients = () => useBarberStore((s) => s.clients);\n`;

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Index rebuilt cleanly.');
