const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Replace validateAppointmentSlot import
code = code.replace(
  'import { validateAppointmentSlot, withChargedPrice, toSlotOccupancy } from "@/lib/agenda";',
  'import { withChargedPrice, toSlotOccupancy, canStartServiceAt, resolveDuration } from "@/lib/agenda";'
);

// Insert validateAppointmentSlot definition
const insertIdx = code.indexOf('function catalogPriceOf');
if (insertIdx !== -1) {
  const funcDef = `function validateAppointmentSlot(
  input: AppointmentInput,
  appointments: Appointment[],
  services: Service[],
  ignoreAppointmentId?: ID,
) {
  const durationMin = resolveDuration(input.serviceId, services);
  if (durationMin === null) {
    return { ok: false, error: "Serviço não encontrado." };
  }
  return canStartServiceAt({
    date: input.date,
    time: input.time,
    durationMin,
    appointments,
    services,
    ignoreAppointmentId,
  });
}

`;
  code = code.substring(0, insertIdx) + funcDef + code.substring(insertIdx);
}

// Replace runRemote
code = code.replace(/return runRemote\(/g, 'return get().runRemote(');
code = code.replace(/runRemote\(\s*\(\) => remoteMutate/g, 'get().runRemote(\n            () => remoteMutate');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments slice');
