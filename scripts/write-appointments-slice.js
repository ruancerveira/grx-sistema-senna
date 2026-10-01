const fs = require('fs');
let code = fs.readFileSync('temp_appointments_logic.ts', 'utf8');

let out = `import { type StateCreator } from "zustand";
import { type BarberState, type StoreResult } from "../index";
import { remoteMutate, postCustomerBooking, postCustomerCancel, postCustomerReschedule, postCustomerCancelPlan, fetchCustomerPortal } from "@/lib/store-remote";
import { type Appointment, type SlotOccupancy, type ID, type Service } from "@/lib/types";
import { type AppointmentInput, type PublicBookingInput, type CustomerRescheduleBookingInput, customerRescheduleBookingSchema, firstZodError, customerBookingSchema } from "@/lib/validation";
import { actorOf, auditEntry, denyAnonymous, pushAudit, STAFF_DENIED } from "../utils";
import { validateAppointmentSlot, withChargedPrice, toSlotOccupancy } from "@/lib/agenda";
import { normalizePhone, todayISO } from "@/lib/format";

export interface AppointmentsSlice {
  occupancy: SlotOccupancy[];
  appointments: Appointment[];
  createAppointment: (input: AppointmentInput) => Promise<StoreResult>;
  bookPublicAppointment: (input: PublicBookingInput) => Promise<StoreResult>;
  cancelPublicAppointment: (appointmentId: ID, phone: string) => Promise<StoreResult>;
  reschedulePublicAppointment: (input: CustomerRescheduleBookingInput) => Promise<StoreResult>;
  cancelCustomerPlan: (phone: string) => Promise<StoreResult>;
  fetchCustomerPortalData: (
    phone: string,
    name?: string,
  ) => Promise<{ ok: boolean; error?: string; client?: any; appointments?: any; plans?: any; occupancy?: any }>;
  updateAppointment: (id: ID, input: AppointmentInput) => Promise<StoreResult>;
  setAppointmentStatus: (id: ID, status: Appointment["status"], paymentMethod?: string) => Promise<StoreResult>;
  deleteAppointment: (id: ID) => Promise<StoreResult>;
}

function catalogPriceOf(services: Service[], serviceId: ID): number | null {
  const service = services.find((item) => item.id === serviceId);
  return service === undefined ? null : service.price;
}

export const createAppointmentsSlice: StateCreator<
  BarberState,
  [],
  [],
  AppointmentsSlice
> = (set, get) => {
  const notifyAgendaUpdated = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("agenda-updated"));
    }
  };

  return {
    appointments: [],
    occupancy: [],
` + code + `
  };
};
`;

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', out);
console.log('appointments.slice.ts created');
