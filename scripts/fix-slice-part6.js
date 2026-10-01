const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Undo the duplicate replacements
code = code.replace(/id: uid\(\),\s*createdAt: nowISO\(\),\s*active: true,\s*createdAt: nowISO\(\),/g, 'id: uid(),\n          createdAt: nowISO(),');
code = code.replace(/id: uid\(\),\s*createdAt: nowISO\(\),\s*active: true,\s*name:/g, 'id: uid(),\n    name:');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed duplicate keys');
