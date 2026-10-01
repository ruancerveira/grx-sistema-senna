const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// 1. Just replace `pullAgendaFromStorage` function call with `undefined` or remove it entirely
code = code.replace(/pullAgendaFromStorage\([^)]*\);/g, '');
code = code.replace(/if\s*\(\s*get\(\)\.syncMode\s*===\s*"local"\s*\)\s*\{\s*\}/g, '');

// 2. Fix buildPublicClient missing fields
code = code.replace(/id: uid\(\),/g, 'id: uid(),\n    createdAt: nowISO(),\n    active: true,');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments slice part 5');
