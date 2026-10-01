const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// 1. Imports
code = code.replace(
  'import { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";',
  'import { createClientsSlice, type ClientsSlice } from "./slices/clients.slice";\nimport { createAppointmentsSlice, type AppointmentsSlice } from "./slices/appointments.slice";'
);

// 2. Interface
code = code.replace(
  'export interface BarberState extends SnapshotSlice, ClientsSlice {',
  'export interface BarberState extends SnapshotSlice, ClientsSlice, AppointmentsSlice {'
);

// 3. Remove fields from interface
code = code.replace(/\s+occupancy: SlotOccupancy\[\];\r?\n/, '\n');
code = code.replace(/\s+appointments: Appointment\[\];\r?\n/, '\n');
code = code.replace(/\s+createAppointment: \(input: AppointmentInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+bookPublicAppointment: \(input: PublicBookingInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+cancelPublicAppointment: \(appointmentId: ID, phone: string\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+reschedulePublicAppointment: \(input: CustomerRescheduleBookingInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+cancelCustomerPlan: \(phone: string\) => Promise<StoreResult>;\r?\n/, '\n');

// Multi-line fetchCustomerPortalData
const portalStart = code.indexOf('  fetchCustomerPortalData: (');
if (portalStart > -1) {
  const portalEnd = code.indexOf('  updateAppointment: (id: ID', portalStart);
  if (portalEnd > -1) {
    code = code.substring(0, portalStart) + code.substring(portalEnd);
  }
}

code = code.replace(/\s+updateAppointment: \(id: ID, input: AppointmentInput\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+setAppointmentStatus: \(id: ID, status: Appointment\["status"\], paymentMethod\?: string\) => Promise<StoreResult>;\r?\n/, '\n');
code = code.replace(/\s+deleteAppointment: \(id: ID\) => Promise<StoreResult>;\r?\n/, '\n');


// 4. Object insertion
code = code.replace(
  /...createClientsSlice\(...a\),/,
  '...createClientsSlice(...a),\n      ...createAppointmentsSlice(...a),'
);

// 5. Remove implementations
const startDelete = code.indexOf('      createAppointment: async (input) => {');
const endDelete = code.indexOf('      createProduct: async (input) => {');
if (startDelete > -1 && endDelete > -1) {
    code = code.substring(0, startDelete) + code.substring(endDelete);
}

// 6. Selectors
code += `\nexport const useAppointments = () => useBarberStore((s) => s.appointments);\n`;

// 7. Remove local imports that we moved (if any, like catalogPriceOf)
// Wait, catalogPriceOf was inside index.ts, let's remove it
const catalogPriceOfStart = code.indexOf('function catalogPriceOf(');
const catalogPriceOfEnd = code.indexOf('function withChargedPrice(');
if (catalogPriceOfStart > -1 && catalogPriceOfEnd > -1) {
    code = code.substring(0, catalogPriceOfStart) + code.substring(catalogPriceOfEnd);
}

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('appointments logic stripped from index.ts');
