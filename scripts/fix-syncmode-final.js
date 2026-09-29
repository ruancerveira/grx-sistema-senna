const fs = require('fs');

let a = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Replace all remaining syncMode branches with direct execution
a = a.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerCancel\(appointmentId, phone\);\s*if \(result\.ok\) await get\(\)\.pullPublicCatalog\(\);\s*return result;\s*\}/g, 'const result = await postCustomerCancel(appointmentId, phone);\nif (result.ok) await get().pullPublicCatalog();\nreturn result;');
a = a.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerReschedule\(parsed\.data\);\s*if \(result\.ok\) await get\(\)\.pullPublicCatalog\(\);\s*return result;\s*\}/g, 'const result = await postCustomerReschedule(parsed.data);\nif (result.ok) await get().pullPublicCatalog();\nreturn result;');
a = a.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerCancelPlan\(phone\);\s*return result;\s*\}/g, 'return postCustomerCancelPlan(phone);');
a = a.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return fetchCustomerPortal\(phone, name\);\s*\}/g, 'return fetchCustomerPortal(phone, name);');

// Just generic replace if there's any left
a = a.replace(/if \(get\(\)\.syncMode === "remote"\) \{/g, '');
a = a.replace(/if \(get\(\)\.syncMode === "local"\) \{[\s\S]*?\}/g, '');
a = a.replace(/syncMode: "remote",/g, '');

// updateAppointmentStatus -> setAppointmentStatus
a = a.replace(/remoteMutate\.updateAppointmentStatus/g, 'remoteMutate.setAppointmentStatus');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', a);

let s = fs.readFileSync('src/lib/store/slices/system.slice.ts', 'utf8');
s = s.replace(/import { type StoreResult, type AuditEntry } from "@\/lib\/types";/g, 'import { type StoreResult, type AuditEntry } from "@/lib/types";\nimport { type BackupPayload } from "@/lib/validation";');
s = s.replace(/import { type BackupPayload } from "@\/lib\/validation";\s*import { type BackupPayload } from "@\/lib\/validation";/g, 'import { type BackupPayload } from "@/lib/validation";'); // dedupe
fs.writeFileSync('src/lib/store/slices/system.slice.ts', s);
