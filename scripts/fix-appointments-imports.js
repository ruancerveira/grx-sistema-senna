const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

code = code.replace(
  'import { normalizePhone, todayISO } from "@/lib/format";',
  'import { normalizePhone } from "@/lib/phone";\nimport { todayISO, uid } from "@/lib/utils";'
);

// We should also replace `export const createAppointmentsSlice` if there are any other missing imports like `firstZodError`.
// Let's check `customerRescheduleBookingSchema`. It is in validation.ts

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('imports fixed');
