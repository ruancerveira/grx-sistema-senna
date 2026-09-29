const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// fix withChargedPrice
const withChargedPriceDef = `
import { resolvePriceKind, snapshotListPrice } from "@/lib/pricing";

function withChargedPrice(
  input: AppointmentInput,
  listPrice: number,
): Pick<Appointment, "listPrice" | "priceKind"> {
  return {
    listPrice,
    priceKind: resolvePriceKind(listPrice, input.price),
  };
}

`;

code = code.replace('import { withChargedPrice, toSlotOccupancy, canStartServiceAt, resolveDuration } from "@/lib/agenda";', 'import { toSlotOccupancy, canStartServiceAt, resolveDuration } from "@/lib/agenda";\n' + withChargedPriceDef);

// fix get().get().runRemote
code = code.replace(/get\(\)\.get\(\)\.runRemote/g, 'get().runRemote');

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed appointments.slice.ts missing stuff');
