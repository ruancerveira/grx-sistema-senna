const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// 1. Imports
code = code.replace(
  'import { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";',
  'import { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";\nimport { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";'
);

// 2. Interface
code = code.replace(
  'export interface BarberState extends SnapshotSlice {',
  'export interface BarberState extends SnapshotSlice, ClientsSlice {'
);

// 3. Interface fields
code = code.replace(/\s+createClient: \(input: ClientInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+updateClient: \(id: ID, input: ClientInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+deleteClient: \(id: ID\) => Promise<StoreResult>;\r?\n/, '\n');

// 4. Object insertion
code = code.replace(
  /...snapshotSlice,/,
  '...snapshotSlice,\n      ...createClientsSlice(...a),'
);

// 5. Implementations to remove
const startDelete = code.indexOf('      createClient: async (input) => {');
const endDelete = code.indexOf('      createPlan: async (input) => {');
if (startDelete > -1 && endDelete > -1) {
    code = code.substring(0, startDelete) + code.substring(endDelete);
}

// 6. Selectors
code += `\nexport const useClients = () => useBarberStore((s) => s.clients);\n`;

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Patched correctly');
