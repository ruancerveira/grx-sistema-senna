const fs = require('fs');

let idx = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Import utils in index.ts
idx = idx.replace(/import \{ createSnapshotSlice/, "import { STAFF_DENIED, pushAudit, auditEntry, actorOf, denyAnonymous } from './utils';\nimport { createSnapshotSlice");

// Add runRemote to BarberState interface
idx = idx.replace(/export interface BarberState extends SnapshotSlice, ClientsSlice \{/, "export interface BarberState extends SnapshotSlice, ClientsSlice {\n  runRemote: (op: () => Promise<StoreResult>, rollback?: () => void) => Promise<StoreResult>;");

// Make runRemote part of the state object
idx = idx.replace(/const runRemote = async \(/, 'const runRemote: BarberState["runRemote"] = async (');
idx = idx.replace(/\.\.\.snapshotSlice,/, "...snapshotSlice,\n      runRemote,");

// Remove if (get().syncMode === "remote") from index.ts completely!
idx = idx.replace(/\s*if \(get\(\)\.syncMode === "remote"\) \{\s*return runRemote\(/g, '\n        return runRemote(');
idx = idx.replace(/\s*\);\s*\}\s*return \{ ok: true \};/g, '\n        );');

// Fix syncReady in index.ts
idx = idx.replace(/\s*syncReady: true,/g, '');
idx = idx.replace(/if \(!get\(\)\.syncReady\) return;/g, '');

fs.writeFileSync('src/lib/store/index.ts', idx);
console.log('Fixed index.ts');
