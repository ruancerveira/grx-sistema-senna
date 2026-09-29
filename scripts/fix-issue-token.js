const fs = require('fs');
let c = fs.readFileSync('src/lib/auth/staff-cookie.ts', 'utf8');
c = c.replace(
  '  phone?: string | null,\n): string | null {',
  '  phone?: string | null,\n  barberId?: string,\n): string | null {'
);
fs.writeFileSync('src/lib/auth/staff-cookie.ts', c);
