const fs = require('fs');
let c = fs.readFileSync('src/components/booking/booking-wizard.tsx', 'utf8');

c = c.replace(
  'const result = await bookPublicAppointment({\n    name: draft.name,',
  'const result = await bookPublicAppointment({\n    barberId: "senna",\n    name: draft.name,'
);

fs.writeFileSync('src/components/booking/booking-wizard.tsx', c);
