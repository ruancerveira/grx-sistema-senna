const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// 1. Remove all pullAgendaFromStorage calls
code = code.replace(/.*pullAgendaFromStorage.*\n/g, '');

// 2. Fix postCustomerBooking
code = code.replace(/postCustomerBooking,/g, 'postPublicBook,');
code = code.replace(/postCustomerBooking\(/g, 'postPublicBook(');

// 3. Fix customerBookingSchema
code = code.replace(/, customerBookingSchema /g, ' ');

// 4. Fix SlotOccupancy missing
code = code.replace('import { type Appointment, type SlotOccupancy, type ID, type Service, type StoreResult, type Client } from "@/lib/types";', 'import { type Appointment, type ID, type Service, type StoreResult, type Client } from "@/lib/types";\nimport { type SlotOccupancy } from "@/lib/agenda";');

// 5. Fix `since` in buildPublicClient
code = code.replace(/\s*since: todayISO\(\),/g, '');

// 6. Fix fetchCustomerPortalData return type in interface
code = code.replace(
  /fetchCustomerPortalData:\s*\([\s\S]*?\)\s*=>\s*Promise<\{[\s\S]*?\}>;/,
  'fetchCustomerPortalData: (phone: string, name?: string) => Promise<CustomerPortalResponse | null>;'
);

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments slice part 3');
