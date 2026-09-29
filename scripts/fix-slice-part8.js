const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Replace duplicate createdAt: nowISO()
code = code.replace(/createdAt:\s*nowISO\(\),\s*createdAt:\s*nowISO\(\),/g, 'createdAt: nowISO(),');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed duplicate createdAt');
