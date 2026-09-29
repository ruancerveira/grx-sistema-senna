const fs = require('fs');

let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Replace local branches
c = c.replace(/if \(get\(\)\.syncMode === "local"\) \{\s*pullAgendaFromStorage\(get, set\);\s*\}/g, '');

c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return get\(\)\.runRemote\(/g, 'return get().runRemote(');

c = c.replace(/\n\s*\}\n\s*return \{ ok: true \};/g, '');
c = c.replace(/return \{ ok: true \};\n\s*\}/g, '}');

// It's safer to just replace 'syncMode' with something else or delete it manually.
let t = fs.readFileSync('src/lib/store/slices/subscriptions.slice.test.ts', 'utf8');
t = t.replace(/services: \[\],/g, '');
fs.writeFileSync('src/lib/store/slices/subscriptions.slice.test.ts', t);

let s = fs.readFileSync('src/lib/store/slices/system.slice.ts', 'utf8');
s = s.replace(/import { type StoreResult, type BackupPayload, type AuditEntry } from "@\/lib\/types";/, 'import { type StoreResult, type AuditEntry } from "@/lib/types";\nimport { type BackupPayload } from "@/lib/validation";');
fs.writeFileSync('src/lib/store/slices/system.slice.ts', s);
