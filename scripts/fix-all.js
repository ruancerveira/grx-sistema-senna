const fs = require('fs');

let t = fs.readFileSync('src/lib/store/slices/subscriptions.slice.test.ts', 'utf8');
t = t.replace(/line: "club",\n\s*active: true,/g, 'line: "club",\n      active: true,\n      description: "Test",\n      cutsPerMonth: 1,\n      benefits: [],\n      customPrice: false,\n      startDate: null,\n      endDate: null,');
fs.writeFileSync('src/lib/store/slices/subscriptions.slice.test.ts', t);

let s = fs.readFileSync('src/lib/store/slices/system.slice.ts', 'utf8');
s = s.replace(/import { type StoreResult } from "@\/lib\/types";/, 'import { type StoreResult, type AuditEntry } from "@/lib/types";');
fs.writeFileSync('src/lib/store/slices/system.slice.ts', s);

let a = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// For updateAppointment
let updateStart = a.indexOf('updateAppointment: async (id, input) => {');
let setStatusStart = a.indexOf('setAppointmentStatus: async (id, status, paymentMethod) => {');
if (updateStart !== -1 && setStatusStart !== -1) {
  let oldUpdate = a.substring(updateStart, setStatusStart);
  let newUpdate = `updateAppointment: async (id, input) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.updateAppointment(id, input));
  },
  `;
  a = a.replace(oldUpdate, newUpdate);
}

// For setAppointmentStatus
let deleteStart = a.indexOf('deleteAppointment: async (id) => {');
if (setStatusStart !== -1 && deleteStart !== -1) {
  let oldSetStatus = a.substring(setStatusStart, deleteStart);
  let newSetStatus = `setAppointmentStatus: async (id, status, paymentMethod) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.updateAppointmentStatus(id, status, paymentMethod));
  },
  `;
  a = a.replace(oldSetStatus, newSetStatus);
}

// For deleteAppointment
let endBlock = a.indexOf('};', deleteStart);
if (deleteStart !== -1 && endBlock !== -1) {
  let oldDelete = a.substring(deleteStart, endBlock);
  let newDelete = `deleteAppointment: async (id) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.deleteAppointment(id));
  }
`;
  a = a.replace(oldDelete, newDelete);
}

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', a);
