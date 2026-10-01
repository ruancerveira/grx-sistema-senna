const fs = require('fs');
let c = fs.readFileSync('src/app/api/auth/me/route.ts', 'utf8');
c = c.replace(
  '    phone,\n  });\n}',
  '    phone,\n    barberId: session.barberId,\n  });\n}'
);
fs.writeFileSync('src/app/api/auth/me/route.ts', c);
