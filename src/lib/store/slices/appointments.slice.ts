import { type StateCreator } from "zustand";
import { type BarberState } from "../index";
import { remoteMutate, postPublicBook, postCustomerCancel, postCustomerReschedule, postCustomerCancelPlan, fetchCustomerPortal } from "@/lib/store-remote";
import { type Appointment, type ID, type Service, type StoreResult, type Client } from "@/lib/types";
import { type SlotOccupancy } from "@/lib/agenda";
import { type AppointmentInput, type PublicBookingInput, type CustomerRescheduleBookingInput, customerRescheduleBookingSchema, publicBookingSchema, firstZodError } from "@/lib/validation";
import { actorOf, auditEntry, denyAnonymous, pushAudit, STAFF_DENIED } from "../utils";
import { toSlotOccupancy, canStartServiceAt, resolveDuration } from "@/lib/agenda";
import { resolvePriceKind, snapshotListPrice } from "@/lib/pricing";
import { normalizePhone } from "@/lib/phone";
import { uid, nowISO } from "@/lib/utils";
import { type CustomerPortalResponse } from "@/lib/store-remote";
import { isServiceCoveredByPlan } from "@/lib/plans";

export interface AppointmentsSlice {
  occupancy: SlotOccupancy[];
  appointments: Appointment[];
  agendaClosures: import("@/lib/types").AgendaClosure[];
  createAppointment: (input: AppointmentInput) => Promise<StoreResult>;
  bookPublicAppointment: (input: PublicBookingInput) => Promise<StoreResult>;
  cancelPublicAppointment: (appointmentId: ID, phone: string) => Promise<StoreResult>;
  reschedulePublicAppointment: (input: CustomerRescheduleBookingInput) => Promise<StoreResult>;
  cancelCustomerPlan: (phone: string) => Promise<StoreResult>;
  fetchCustomerPortalData: (phone: string, name?: string, email?: string, preferredBarberId?: string | null) => Promise<CustomerPortalResponse | null>;
  updateAppointment: (id: ID, input: AppointmentInput) => Promise<StoreResult>;
  setAppointmentStatus: (id: ID, status: Appointment["status"], paymentMethod?: string) => Promise<StoreResult>;
  deleteAppointment: (id: ID) => Promise<StoreResult>;
}

const PUBLIC_BOOKING_ACTOR = "Cliente (online)";

function withChargedPrice(
  input: AppointmentInput,
  listPrice: number,
): Pick<Appointment, "listPrice" | "priceKind"> {
  return {
    listPrice,
    priceKind: resolvePriceKind(listPrice, input.price),
  };
}

function findClientByPhone(clients: Client[], phone: string): Client | undefined {
  const key = normalizePhone(phone);
  return clients.find((client) => normalizePhone(client.phone) === key);
}

function buildPublicClient(input: PublicBookingInput, servicePrice: number): Client {
  return {
    id: uid(),
    createdAt: nowISO(),
    name: input.name,
    phone: input.phone,
    address: "",
    email: null,
    planId: null,
    defaultPrice: servicePrice,
    notes: "",
    active: true,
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

function validateAppointmentSlot(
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
    agendaClosures: [],
    occupancy: [],

    createAppointment: async (input) => {
      if (denyAnonymous(get().session)) return STAFF_DENIED;
      
      const current = get();
      const slot = validateAppointmentSlot(input, current.appointments, current.services);
      if (!slot.ok) return slot;
      const catalogPrice = catalogPriceOf(current.services, input.serviceId);
      if (catalogPrice === null) {
        return { ok: false, error: "Serviço não encontrado." };
      }
      const priced = withChargedPrice(input, catalogPrice);
      const appointment: Appointment = {
        id: uid(),
        createdAt: nowISO(),
        ...input,
        ...priced,
      };
      const clientName = current.clients.find((c) => c.id === input.clientId)?.name ?? "cliente";
      const prevAppointments = current.appointments;
      const prevOccupancy = current.occupancy;
      const prevAudit = current.audit;
      set((state) => {
        const nextAppointments = [appointment, ...state.appointments];
        return {
          appointments: nextAppointments,
          occupancy: nextAppointments.map(toSlotOccupancy),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "agendamento",
              appointment.id,
              `Agendamento de ${clientName} em ${input.date} às ${input.time} · cobrado R$ ${input.price.toFixed(2)} (${appointment.priceKind}).`,
            ),
          ),
        };
      });
      notifyAgendaUpdated();
      return get().runRemote(
          () => remoteMutate.createAppointment(input),
          () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
      );
    },

    bookPublicAppointment: async (rawInput): Promise<StoreResult> => {
      const parsed = publicBookingSchema.safeParse({
        ...rawInput,
        notes: rawInput.notes ?? "",
      });
      if (!parsed.success) {
        return { ok: false, error: firstZodError(parsed.error) };
      }
      const result = await postPublicBook(parsed.data);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },

    cancelPublicAppointment: async (appointmentId: ID, phone: string): Promise<StoreResult> => {
      const result = await postCustomerCancel(appointmentId, phone);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },

    reschedulePublicAppointment: async (input): Promise<StoreResult> => {
      const parsed = customerRescheduleBookingSchema.safeParse(input);
      if (!parsed.success) return { ok: false, error: firstZodError(parsed.error) };
      const result = await postCustomerReschedule(parsed.data);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },

    cancelCustomerPlan: async (phone: string): Promise<StoreResult> => {
      return postCustomerCancelPlan(phone);
    },

    fetchCustomerPortalData: async (phone: string, name?: string, email?: string, preferredBarberId?: string | null): Promise<CustomerPortalResponse | null> => {
      return fetchCustomerPortal(phone, name, email, preferredBarberId);
    },

    updateAppointment: async (id, input) => {
      if (denyAnonymous(get().session)) return STAFF_DENIED;
      const current = get();
      const existing = current.appointments.find((item) => item.id === id);
      if (existing === undefined) {
        return { ok: false, error: "Agendamento não encontrado." };
      }
      if (input.status !== "cancelado") {
        const slot = validateAppointmentSlot(input, current.appointments, current.services, id);
        if (!slot.ok) return slot;
      }
      const catalogPrice = catalogPriceOf(current.services, input.serviceId);
      if (catalogPrice === null) {
        return { ok: false, error: "Serviço não encontrado." };
      }
      const listPrice = snapshotListPrice(
        existing.listPrice,
        existing.serviceId,
        input.serviceId,
        catalogPrice,
      );
      const priced = withChargedPrice(input, listPrice);
      const prevAppointments = current.appointments;
      const prevOccupancy = current.occupancy;
      const prevAudit = current.audit;
      set((state) => {
        const nextAppointments = state.appointments.map((a) =>
          a.id === id ? { ...a, ...input, ...priced } : a,
        );
        return {
          appointments: nextAppointments,
          occupancy: nextAppointments.map(toSlotOccupancy),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "agendamento",
              id,
              `Agendamento atualizado para ${input.date} às ${input.time} · cobrado R$ ${input.price.toFixed(2)} (${priced.priceKind}).`,
            ),
          ),
        };
      });
      notifyAgendaUpdated();
      return get().runRemote(
        () => remoteMutate.updateAppointment(id, input),
        () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
      );
    },

    setAppointmentStatus: async (id, status, paymentMethod) => {
      if (denyAnonymous(get().session)) return STAFF_DENIED;
      const current = get();
      const prevAppointments = current.appointments;
      const prevOccupancy = current.occupancy;
      const prevAudit = current.audit;
      set((state) => {
        const nextAppointments = state.appointments.map((a) =>
          a.id === id ? { ...a, status } : a,
        );
        return {
          appointments: nextAppointments,
          occupancy: nextAppointments.map(toSlotOccupancy),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "agendamento",
              id,
              `Status do agendamento alterado para ${status}.`,
            ),
          ),
        };
      });
      notifyAgendaUpdated();
      return get().runRemote(
        () => remoteMutate.setAppointmentStatus(id, status, paymentMethod),
        () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
      );
    },

    deleteAppointment: async (id) => {
      if (denyAnonymous(get().session)) return STAFF_DENIED;
      const prevAppointments = get().appointments;
      const prevOccupancy = get().occupancy;
      const prevAudit = get().audit;
      set((state) => {
        const nextAppointments = state.appointments.filter((a) => a.id !== id);
        return {
          appointments: nextAppointments,
          occupancy: nextAppointments.map(toSlotOccupancy),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "agendamento",
              id,
              "Agendamento removido.",
            ),
          ),
        };
      });
      notifyAgendaUpdated();
      return get().runRemote(
        () => remoteMutate.deleteAppointment(id),
        () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
      );
    }
  };
};
