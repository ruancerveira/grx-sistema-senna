const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// 1. Remove pullAgendaFromStorage blocks
code = code.replace(/if\s*\(\s*get\(\)\.syncMode\s*===\s*"local"\s*\)\s*\{\s*pullAgendaFromStorage\(\s*get\s*,\s*set\s*\);\s*\}/g, '');
// Also without braces if it exists
code = code.replace(/if\s*\(\s*get\(\)\.syncMode\s*===\s*"local"\s*\)\s*pullAgendaFromStorage\(\s*get\s*,\s*set\s*\);/g, '');

// 2. Fix buildPublicClient
code = code.replace(/ltv: servicePrice,\s*appointmentCount: 1,\s*notes: "",\s*isRecorrentista: false,\s*activePlanId: null,/g, 'address: "",\n    email: null,\n    planId: null,\n    defaultPrice: servicePrice,\n    notes: "",');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments slice part 4');
