const fs = require('fs');

let c = fs.readFileSync('src/lib/db/repositories/appointments.ts', 'utf8');

c = c.replace(
  'const payload = {',
  'const payload = {\n    barber_id: (input as any).barberId ?? "senna",'
);

c = c.replace(
  'const apptPayload = {',
  'const apptPayload = {\n    barber_id: input.barberId ? String(input.barberId) : "senna",'
);

fs.writeFileSync('src/lib/db/repositories/appointments.ts', c);
