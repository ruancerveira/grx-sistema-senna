const fs = require('fs');

let idx = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Inject clients slice import
idx = idx.replace(/import \{ createSnapshotSlice, type SnapshotSlice \} from "\.\/slices\/snapshot\.slice";/, 
`import { createSnapshotSlice, type SnapshotSlice } from "./slices/snapshot.slice";
import { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";`);

// Make BarberState extend ClientsSlice
idx = idx.replace(/export interface BarberState extends SnapshotSlice \{/, 'export interface BarberState extends SnapshotSlice, ClientsSlice {');

// Remove clients functions from interface
idx = idx.replace(/\s+createClient: \(input: ClientInput\) => Promise<StoreResult>;\n/, '\n');
idx = idx.replace(/\s+updateClient: \(id: ID, input: ClientInput\) => Promise<StoreResult>;\n/, '\n');
idx = idx.replace(/\s+deleteClient: \(id: ID\) => Promise<StoreResult>;\n/, '\n');

// Inject createClientsSlice in the Zustand store creation
idx = idx.replace(/\.\.\.snapshotSlice,/, '...snapshotSlice,\n      ...createClientsSlice(...a),');

// Remove clients implementation block
idx = idx.replace(/\s+createClient: async \(input\) => \{[\s\S]*?deleteClient: async \(id\) => \{[\s\S]*?return \{ ok: true \};\n\s+\},/m, '');

// Remove utils
idx = idx.replace(/function auditEntry\([\s\S]*?const STAFF_DENIED: StoreResult = \{ ok: false, error: "N[^"]+" \};/m, '');
idx = idx.replace(/function denyAnonymous\([\s\S]*?\}/m, '');

// Re-export specific selectors in index.ts
idx += `\nexport const useClients = () => useBarberStore((s) => s.clients);\n`;

fs.writeFileSync('src/lib/store/index.ts', idx);
console.log('patched index with clients');
