const fs = require('fs');

let backup = fs.readFileSync('src/lib/store_backup.ts', 'utf8');
let a = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Extract updateAppointment from backup
let upStart = backup.indexOf('updateAppointment: async (id, input) => {');
let setStatusStart = backup.indexOf('setAppointmentStatus: async (id, status, paymentMethod) => {');
let delStart = backup.indexOf('deleteAppointment: async (id) => {');
let bookPublicStart = backup.indexOf('bookPublicAppointment: async (rawInput): Promise<StoreResult> => {'); // It's after them or before them?
let deleteEnd = backup.indexOf('},', delStart) + 2; // Rough end of deleteAppointment

let updateFn = backup.substring(upStart, setStatusStart);
let setStatusFn = backup.substring(setStatusStart, delStart);
let delFn = backup.substring(delStart, backup.indexOf('},', delStart) + 2); // Might not be perfect end, so we will use regex or careful indexOf

function cleanSync(str) {
  str = str.replace(/if \(get\(\)\.syncMode === "local"\) \{\s*pullAgendaFromStorage\(get, set\);\s*\}/g, '');
  str = str.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return runRemote\(([\s\S]*?)\);\s*\}/g, 'return get().runRemote($1);');
  str = str.replace(/return \{ ok: true \};\s*\},\n/g, '  },\n');
  return str;
}

updateFn = cleanSync(updateFn);
setStatusFn = cleanSync(setStatusFn);

// Delete function is small, let's see what it was
let delEnd = backup.indexOf('resetDemoData: async () => {', delStart); // It was near the end
let delCode = backup.substring(delStart, delEnd);
delCode = delCode.substring(0, delCode.lastIndexOf('},') + 2);
delCode = cleanSync(delCode);


// Now replace them in a
let currentUpdateStart = a.indexOf('updateAppointment: async (id, input) => {');
let endOfAppointments = a.lastIndexOf('};');

if (currentUpdateStart !== -1) {
  let goodCode = a.substring(0, currentUpdateStart);
  a = goodCode + updateFn + setStatusFn + delCode + '\n  };\n};\n';
  fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', a);
}
