const fs = require('fs');
let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Remove local mode branches entirely
c = c.replace(/if \(get\(\)\.syncMode === "local"\) \{\s*pullAgendaFromStorage\(get, set\);\s*\}/g, '');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return runRemote/g, 'return runRemote');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return get\(\)\.runRemote/g, 'return get().runRemote');

// Fix the return { ok: true } that was the fallback for local
// E.g.: return get().runRemote(...); } return { ok: true }; -> return get().runRemote(...);
c = c.replace(/return get\(\)\.runRemote\(([\s\S]*?)\);\s*\n\s*return \{ ok: true \};/g, 'return get().runRemote($1);');
c = c.replace(/\n\s*return \{ ok: true \};\n\s*\},\n/g, '\n  },\n');

// Also remove `syncMode: "remote", ` from initial states if any
c = c.replace(/syncMode: "remote",/g, '');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);

let t = fs.readFileSync('src/lib/store/slices/subscriptions.slice.test.ts', 'utf8');
t = t.replace(/services: \[\],/g, '');
fs.writeFileSync('src/lib/store/slices/subscriptions.slice.test.ts', t);

let s = fs.readFileSync('src/lib/store/slices/system.slice.ts', 'utf8');
s = s.replace(/BackupPayload/g, 'BackupPayload, AuditEntry');
s = s.replace(/from "@\/lib\/types"/, 'from "@/lib/validation"');
fs.writeFileSync('src/lib/store/slices/system.slice.ts', s);
