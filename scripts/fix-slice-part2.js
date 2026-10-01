const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// 1. imports
code = code.replace(
  'import { type BarberState, type StoreResult } from "../index";',
  'import { type BarberState } from "../index";'
);
code = code.replace(
  'import { type Appointment, type SlotOccupancy, type ID, type Service } from "@/lib/types";',
  'import { type Appointment, type SlotOccupancy, type ID, type Service, type StoreResult, type Client } from "@/lib/types";'
);
code = code.replace(
  'import { todayISO, uid } from "@/lib/utils";',
  'import { todayISO, uid, nowISO } from "@/lib/utils";\nimport { publicBookingSchema } from "@/lib/validation";\nimport { isServiceCoveredByPlan } from "@/lib/plans";\nimport { type CustomerPortalResponse } from "@/lib/store-remote";'
);

// 2. inject constants and functions
const injection = `
const PUBLIC_BOOKING_ACTOR = "Cliente (online)";

function findClientByPhone(clients: Client[], phone: string): Client | undefined {
  const key = normalizePhone(phone);
  return clients.find((client) => normalizePhone(client.phone) === key);
}

function buildPublicClient(input: PublicBookingInput, servicePrice: number): Client {
  return {
    id: uid(),
    name: input.name,
    phone: input.phone,
    since: todayISO(),
    // Auto-calculates first LTV based on the booking
    ltv: servicePrice,
    appointmentCount: 1,
    notes: "",
    isRecorrentista: false,
    activePlanId: null,
  };
}

function validatePublicBookingSlot(
  input: PublicBookingInput,
  appointments: Appointment[],
  services: Service[],
): StoreResult {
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
  });
}
`;

code = code.replace(
  'function validateAppointmentSlot(',
  injection + '\nfunction validateAppointmentSlot('
);

// 3. remove pullAgendaFromStorage entirely
// Just remove the code blocks since it's dead
code = code.replace(/if \(get\(\)\.syncMode === "local"\) \{\s*await pullAgendaFromStorage\(set, get\);\s*\}/g, '');

// Also fix postPublicBook if it was named postCustomerBooking
code = code.replace(/remoteMutate\.postPublicBook/g, 'postCustomerBooking');
code = code.replace(/postPublicBook\(/g, 'postCustomerBooking(');


fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments.slice.ts part 2');
