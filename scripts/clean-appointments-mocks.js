const fs = require('fs');
let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postPublicBook\(parsed\.data\);\s*if \(result\.ok\) await get\(\)\.pullPublicCatalog\(\);\s*return result;\s*\}/g, 'const result = await postPublicBook(parsed.data);\nif (result.ok) await get().pullPublicCatalog();\nreturn result;');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerCancel\(appointmentId, phone\);\s*if \(result\.ok\) await get\(\)\.pullPublicCatalog\(\);\s*return result;\s*\}/g, 'const result = await postCustomerCancel(appointmentId, phone);\nif (result.ok) await get().pullPublicCatalog();\nreturn result;');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerReschedule\(parsed\.data\);\s*if \(result\.ok\) await get\(\)\.pullPublicCatalog\(\);\s*return result;\s*\}/g, 'const result = await postCustomerReschedule(parsed.data);\nif (result.ok) await get().pullPublicCatalog();\nreturn result;');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*const result = await postCustomerCancelPlan\(phone\);\s*return result;\s*\}/g, 'return postCustomerCancelPlan(phone);');
c = c.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return fetchCustomerPortal\(phone, name\);\s*\}/g, 'return fetchCustomerPortal(phone, name);');

// The rest of bookPublicAppointment was the local mock logic! We can just drop it!
c = c.replace(/const input = parsed\.data;[\s\S]*?(?=cancelPublicAppointment:)/g, '');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);
