"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useSyncExternalStore } from "react";
import { canStartServiceAt, resolveDuration, toSlotOccupancy } from "@/lib/agenda";
import type { SlotOccupancy } from "@/lib/agenda";
import { SEED_PLANS, SEED_SERVICES } from "@/lib/seed";
import { isPriceKind, resolvePriceKind, snapshotListPrice } from "@/lib/pricing";
import type {
  Appointment,
  AuditAction,
  AuditEntity,
  AuditEntry,
  Client,
  Expense,
  ID,
  Plan,
  Product,
  Sale,
  Service,
  SessionUser,
  StoreResult,
} from "@/lib/types";
import { isAppointmentStatus } from "@/lib/types";
import { notifyAgendaUpdated, STORE_PERSIST_KEY } from "@/lib/store-sync";
import {
  fetchHealth,
  fetchMe,
  fetchPublicAgenda,
  fetchStaffState,
  postLogin,
  postLogout,
  postPublicBook,
  fetchCustomerPortal,
  postCustomerCancel,
  postCustomerReschedule,
  postCustomerCancelPlan,
  type CustomerPortalResponse,
  remoteMutate,
  fetchBackupPayload,
  postRestoreBackup,
} from "@/lib/store-remote";
import { normalizePhone } from "@/lib/phone";
import { isServiceCoveredByPlan, planIdForLine, sortPlansStable } from "@/lib/plans";
import type {
  AppointmentInput,
  BackupPayload,
  ClientInput,
  CustomerRescheduleBookingInput,
  ExpenseInput,
  PlanInput,
  ProductInput,
  PublicBookingInput,
  ServiceInput,
} from "@/lib/validation";
import {
  customerRescheduleBookingSchema,
  firstZodError,
  planRowSchema,
  publicBookingSchema,
} from "@/lib/validation";
import { isFutureSlot, nowISO, todayISO, uid } from "@/lib/utils";

/**
 * Store da operação. Com SUPABASE_SERVICE_ROLE_KEY no servidor,
 * a fonte da verdade é o Postgres (dois aparelhos compartilham horário).
 * Sem banco, cai no localStorage só para desenvolvimento.
 */

export type SyncMode = "unknown" | "local" | "remote";

export interface BarberState {
  session: SessionUser | null;
  syncMode: SyncMode;
  syncReady: boolean;
  occupancy: SlotOccupancy[];
  clients: Client[];
  plans: Plan[];
  services: Service[];
  appointments: Appointment[];
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  audit: AuditEntry[];
  agendaClosures: import("@/lib/types").AgendaClosure[];

  bootstrap: (publicOnly?: boolean) => Promise<void>;
  pullStaffState: (fresh?: boolean) => Promise<void>;
  pullPublicCatalog: () => Promise<void>;

  login: (email: string, password: string) => Promise<StoreResult>;
  logout: () => Promise<void>;

  createClient: (input: ClientInput) => Promise<StoreResult>;
  updateClient: (id: ID, input: ClientInput) => Promise<StoreResult>;
  deleteClient: (id: ID) => Promise<StoreResult>;

  createPlan: (input: PlanInput) => Promise<StoreResult>;
  updatePlan: (id: ID, input: PlanInput) => Promise<StoreResult>;
  deletePlan: (id: ID) => Promise<StoreResult>;

  createService: (input: ServiceInput) => Promise<StoreResult>;
  updateService: (id: ID, input: ServiceInput) => Promise<StoreResult>;
  deleteService: (id: ID) => Promise<StoreResult>;

  createAppointment: (input: AppointmentInput) => Promise<StoreResult>;
  bookPublicAppointment: (input: PublicBookingInput) => Promise<StoreResult>;
  cancelPublicAppointment: (appointmentId: ID, phone: string) => Promise<StoreResult>;
  reschedulePublicAppointment: (input: CustomerRescheduleBookingInput) => Promise<StoreResult>;
  cancelCustomerPlan: (phone: string) => Promise<StoreResult>;
  fetchCustomerPortalData: (
    phone: string,
    name?: string,
    email?: string,
  ) => Promise<CustomerPortalResponse | null>;
  updateAppointment: (id: ID, input: AppointmentInput) => Promise<StoreResult>;
  setAppointmentStatus: (id: ID, status: Appointment["status"], paymentMethod?: string) => Promise<StoreResult>;
  deleteAppointment: (id: ID) => Promise<StoreResult>;

  createProduct: (input: ProductInput) => Promise<StoreResult>;
  updateProduct: (id: ID, input: ProductInput) => Promise<StoreResult>;
  deleteProduct: (id: ID) => Promise<StoreResult>;
  sellProduct: (productId: ID, quantity: number, paymentMethod?: string) => Promise<StoreResult>;
  sellPlan: (clientId: ID, planId: ID, paymentMethod: string) => Promise<StoreResult>;
  restockProduct: (
    productId: ID,
    quantity: number,
    customCostPrice?: number,
  ) => Promise<StoreResult>;

  createExpense: (input: ExpenseInput) => Promise<StoreResult>;
  updateExpense: (id: ID, input: ExpenseInput) => Promise<StoreResult>;
  deleteExpense: (id: ID) => Promise<StoreResult>;

  resetDemoData: () => Promise<StoreResult>;
  clearAuditOnly: () => Promise<StoreResult>;

  exportBackup: () => Promise<BackupPayload>;
  restoreBackup: (payload: BackupPayload, mode: "merge" | "replace") => Promise<StoreResult>;
  updateSessionProfile: (partial: Partial<SessionUser>) => void;
}

function auditEntry(
  actor: string,
  action: AuditAction,
  entity: AuditEntity,
  entityId: ID | null,
  details: string,
): AuditEntry {
  return { id: uid(), actor, action, entity, entityId, details, timestamp: nowISO() };
}

const MAX_AUDIT_ENTRIES = 500;

function pushAudit(audit: AuditEntry[], entry: AuditEntry): AuditEntry[] {
  return [entry, ...audit].slice(0, MAX_AUDIT_ENTRIES);
}

function actorOf(session: SessionUser | null): string {
  return session?.name ?? "Sistema";
}

function displayNameFromEmail(email: string): string {
  const raw = email.split("@")[0]?.replace(/[._-]/g, " ") ?? "Gestor";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function denyAnonymous(session: SessionUser | null): boolean {
  return session === null;
}

const STAFF_DENIED: StoreResult = { ok: false, error: "Não autorizado." };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAppointmentRecord(value: unknown): value is Appointment {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string") return false;
  if (typeof value.clientId !== "string") return false;
  if (typeof value.serviceId !== "string") return false;
  if (typeof value.date !== "string") return false;
  if (typeof value.time !== "string") return false;
  if (typeof value.price !== "number") return false;
  if (typeof value.listPrice !== "number") return false;
  if (!isPriceKind(value.priceKind)) return false;
  if (typeof value.status !== "string" || !isAppointmentStatus(value.status)) return false;
  if (value.notes !== null && typeof value.notes !== "string") return false;
  return typeof value.createdAt === "string";
}

function isClientRecord(value: unknown): value is Client {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string") return false;
  if (typeof value.name !== "string") return false;
  if (typeof value.phone !== "string") return false;
  if (typeof value.address !== "string") return false;
  if (value.email !== null && typeof value.email !== "string") return false;
  if (value.planId !== null && typeof value.planId !== "string") return false;
  if (typeof value.defaultPrice !== "number") return false;
  if (value.notes !== null && typeof value.notes !== "string") return false;
  return typeof value.createdAt === "string";
}

function agendaFingerprint(appointments: Appointment[]): string {
  return appointments
    .map((item) => `${item.id}:${item.status}:${item.date}:${item.time}`)
    .sort()
    .join("|");
}

function clientFingerprint(clients: Client[]): string {
  return clients
    .map((item) => item.id)
    .sort()
    .join("|");
}

function mergeById<T extends { readonly id: string }>(local: T[], remote: T[]): T[] {
  const localIds = new Set(local.map((item) => item.id));
  const extras = remote.filter((item) => !localIds.has(item.id));
  if (extras.length === 0) return local;
  return [...extras, ...local];
}

function readPersistedAgenda(): { appointments: Appointment[]; clients: Client[] } | null {
  if (typeof window === "undefined") return null;
  const packed = window.localStorage.getItem(STORE_PERSIST_KEY);
  if (packed === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(packed);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !isRecord(parsed.state)) return null;
  const remoteAppointments = Array.isArray(parsed.state.appointments)
    ? parsed.state.appointments.filter(isAppointmentRecord)
    : null;
  const remoteClients = Array.isArray(parsed.state.clients)
    ? parsed.state.clients.filter(isClientRecord)
    : null;
  if (remoteAppointments === null || remoteClients === null) return null;
  return { appointments: remoteAppointments, clients: remoteClients };
}

function pullAgendaFromStorage(
  get: () => BarberState,
  set: (partial: Pick<BarberState, "appointments" | "clients">) => void,
): void {
  const persisted = readPersistedAgenda();
  if (persisted === null) return;
  const current = get();
  const appointments = mergeById(current.appointments, persisted.appointments);
  const clients = mergeById(current.clients, persisted.clients);
  if (appointments === current.appointments && clients === current.clients) return;
  set({ appointments, clients });
}

const PUBLIC_BOOKING_ACTOR = "Cliente (online)";
const PUBLIC_CLIENT_ADDRESS = "Agendamento online";

function findClientByPhone(clients: Client[], phone: string): Client | undefined {
  const key = normalizePhone(phone);
  if (key.length === 0) return undefined;
  return clients.find((client) => normalizePhone(client.phone) === key);
}

function buildPublicClient(input: PublicBookingInput, servicePrice: number): Client {
  return {
    id: uid(),
    createdAt: nowISO(),
    name: input.name,
    phone: input.phone,
    address: PUBLIC_CLIENT_ADDRESS,
    email: null,
    planId: null,
    defaultPrice: servicePrice,
    notes: null,
  };
}

function validatePublicBookingSlot(
  input: PublicBookingInput,
  appointments: Appointment[],
  services: Service[],
): StoreResult {
  if (!isFutureSlot(input.date, input.time)) {
    return { ok: false, error: "Esse horário já passou. Escolha outro." };
  }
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

function catalogPriceOf(services: Service[], serviceId: ID): number | null {
  const service = services.find((item) => item.id === serviceId);
  return service === undefined ? null : service.price;
}

function withChargedPrice(
  input: AppointmentInput,
  listPrice: number,
): Pick<Appointment, "listPrice" | "priceKind"> {
  return {
    listPrice,
    priceKind: resolvePriceKind(listPrice, input.price),
  };
}

function validateAppointmentSlot(
  input: AppointmentInput,
  appointments: Appointment[],
  services: Service[],
  ignoreAppointmentId?: ID,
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
    ignoreAppointmentId,
  });
}

export const useBarberStore = create<BarberState>()(
  persist(
    (set, get) => {
      const runRemote = async (
        op: () => Promise<StoreResult>,
        rollback?: () => void,
      ): Promise<StoreResult> => {
        const result = await op();
        if (!result.ok) {
          if (rollback) rollback();
          return result;
        }
        void get().pullStaffState(true);
        return result;
      };

      return {
      session: null,
      syncMode: "unknown",
      syncReady: false,
      occupancy: [],
      clients: [],
      plans: SEED_PLANS,
      services: SEED_SERVICES,
      appointments: [],
      products: [],
      sales: [],
      expenses: [],
      agendaClosures: [],
      audit: [],

      bootstrap: async (publicOnly = false) => {
        try {
          if (publicOnly) {
            await get().pullPublicCatalog();
            set({ session: null, syncMode: "remote", syncReady: true });
            return;
          }
          const database = await fetchHealth();
          if (!database) {
            set({ syncMode: "local", syncReady: true });
            return;
          }
          const me = await fetchMe();
          if (me === null) {
            await get().pullPublicCatalog();
            set({ session: null, syncMode: "remote", syncReady: true });
            return;
          }
          await get().pullStaffState();
          set({ session: me, syncMode: "remote", syncReady: true });
        } catch (error) {
          console.error("[store.bootstrap]", error);
          set({ syncMode: "local", syncReady: true });
        }
      },

      pullStaffState: async (fresh = false) => {
        const snapshot = await fetchStaffState(fresh);
        if (snapshot === null) return;
        set({
          clients: snapshot.clients,
          plans: sortPlansStable(snapshot.plans),
          services: snapshot.services,
          appointments: snapshot.appointments,
          products: snapshot.products,
          sales: snapshot.sales,
          expenses: snapshot.expenses,
          agendaClosures: snapshot.agendaClosures,
          audit: snapshot.audit,
          occupancy: snapshot.appointments.map(toSlotOccupancy),
        });
      },

      pullPublicCatalog: async () => {
        const catalog = await fetchPublicAgenda();
        if (catalog === null) return;
        set({ services: catalog.services, occupancy: catalog.occupancy, agendaClosures: catalog.agendaClosures || [] });
      },

      login: async (email, password) => {
        if (get().syncMode === "remote") {
          const result = await postLogin(email, password);
          if (!result.ok) return result;
          const me = await fetchMe();
          if (me === null) {
            return { ok: false, error: "Sessão não estabelecida. Tente de novo." };
          }
          set({ session: me });
          await get().pullStaffState();
          return { ok: true };
        }
        const name = displayNameFromEmail(email);
        set((state) => {
          const session: SessionUser = { id: uid(), name, email, role: "admin" };
          return {
            session,
            audit: pushAudit(
              state.audit,
              auditEntry(name, "login", "sessao", null, `Login realizado com ${email}.`),
            ),
          };
        });
        return { ok: true };
      },

      logout: async () => {
        const remote = get().syncMode === "remote";
        const previous = get();
        if (remote) await postLogout();
        set({
          session: null,
          clients: [],
          plans: remote ? [] : previous.plans,
          appointments: [],
          products: [],
          sales: [],
          expenses: [],
      agendaClosures: [],
          occupancy: [],
          audit: remote
            ? []
            : pushAudit(
                previous.audit,
                auditEntry(actorOf(previous.session), "logout", "sessao", null, "Sessão encerrada."),
              ),
        });
        if (remote) await get().pullPublicCatalog();
      },

      createClient: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevClients = get().clients;
        const prevAudit = get().audit;
        const client: Client = { id: uid(), createdAt: nowISO(), ...input };
        set((state) => ({
          clients: [client, ...state.clients],
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "cliente",
              client.id,
              `Cliente "${client.name}" cadastrado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createClient(input, client.id),
            () => set({ clients: prevClients, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      updateClient: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevClients = get().clients;
        const prevAudit = get().audit;
        set((state) => ({
          clients: state.clients.map((c) => (c.id === id ? { ...c, ...input } : c)),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "cliente",
              id,
              `Cliente "${input.name}" atualizado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updateClient(id, input),
            () => set({ clients: prevClients, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      deleteClient: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevClients = get().clients;
        const prevAppointments = get().appointments;
        const prevAudit = get().audit;
        const client = prevClients.find((c) => c.id === id);
        set((state) => ({
          clients: state.clients.filter((c) => c.id !== id),
          appointments: state.appointments.filter((a) => a.clientId !== id),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "cliente",
              id,
              `Cliente "${client?.name ?? id}" removido (agendamentos vinculados também).`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deleteClient(id),
            () => set({ clients: prevClients, appointments: prevAppointments, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      createPlan: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevPlans = get().plans;
        const prevAudit = get().audit;
        const { line: _line, ...fields } = input;
        const plan: Plan = { id: planIdForLine(input.line), createdAt: nowISO(), ...fields };
        set((state) => ({
          plans: sortPlansStable([plan, ...state.plans]),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "plano",
              plan.id,
              `Plano "${plan.name}" criado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createPlan(input),
            () => set({ plans: prevPlans, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      updatePlan: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevPlans = get().plans;
        const prevAudit = get().audit;
        const { line: _line, ...fields } = input;
        set((state) => ({
          plans: sortPlansStable(state.plans.map((p) => (p.id === id ? { ...p, ...fields } : p))),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "plano",
              id,
              `Plano "${input.name}" atualizado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updatePlan(id, input),
            () => set({ plans: prevPlans, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      deletePlan: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevPlans = get().plans;
        const prevClients = get().clients;
        const prevAudit = get().audit;
        const plan = prevPlans.find((p) => p.id === id);
        set((state) => ({
          plans: state.plans.filter((p) => p.id !== id),
          clients: state.clients.map((c) => (c.planId === id ? { ...c, planId: null } : c)),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "plano",
              id,
              `Plano "${plan?.name ?? id}" removido; clientes desvinculados.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deletePlan(id),
            () => set({ plans: prevPlans, clients: prevClients, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      createService: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevServices = get().services;
        const prevAudit = get().audit;
        const service: Service = { id: `srv-${uid()}`, ...input };
        set((state) => ({
          services: [service, ...state.services],
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "servico",
              service.id,
              `Serviço "${service.name}" criado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createService(input),
            () => set({ services: prevServices, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      updateService: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevServices = get().services;
        const prevAudit = get().audit;
        set((state) => ({
          services: state.services.map((item) => (item.id === id ? { ...item, ...input } : item)),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "servico",
              id,
              `Serviço "${input.name}" atualizado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updateService(id, input),
            () => set({ services: prevServices, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      deleteService: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const linked = get().appointments.some((item) => item.serviceId === id);
        if (linked) {
          return {
            ok: false,
            error: "Este serviço tem horários marcados. Cancele-os antes de excluir.",
          };
        }
        const prevServices = get().services;
        const prevAudit = get().audit;
        const service = prevServices.find((item) => item.id === id);
        set((state) => ({
          services: state.services.filter((item) => item.id !== id),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "servico",
              id,
              `Serviço "${service?.name ?? id}" removido.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deleteService(id),
            () => set({ services: prevServices, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      createAppointment: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "local") {
          pullAgendaFromStorage(get, set);
        }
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
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createAppointment(input),
            () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      bookPublicAppointment: async (rawInput): Promise<StoreResult> => {
        const parsed = publicBookingSchema.safeParse({
          ...rawInput,
          notes: rawInput.notes ?? "",
        });
        if (!parsed.success) {
          return { ok: false, error: firstZodError(parsed.error) };
        }
        if (get().syncMode === "remote") {
          const result = await postPublicBook(parsed.data);
          if (result.ok) await get().pullPublicCatalog();
          return result;
        }
        pullAgendaFromStorage(get, set);
        const input = parsed.data;
        const current = get();
        const service = current.services.find(
          (item) => item.id === input.serviceId && item.active,
        );
        if (!service) {
          return { ok: false, error: "Serviço indisponível." };
        }
        const slot = validatePublicBookingSlot(input, current.appointments, current.services);
        if (!slot.ok) return slot;

        const existing = findClientByPhone(current.clients, input.phone);
        const client = existing ?? buildPublicClient(input, service.price);
        const hasPlan = Boolean(client.planId);
        const matchedPlan = hasPlan
          ? current.plans.find((p) => p.id === client.planId) ?? null
          : null;
        
        const isPlanCanceled = Boolean(client.planCanceledAt);
        const isPastPlanEnd = client.planEndDate ? input.date > client.planEndDate : false;
        
        const isCovered = hasPlan && (!isPlanCanceled || !isPastPlanEnd)
          ? isServiceCoveredByPlan(service.id, matchedPlan, {
              cuts: client.customCuts ?? 0,
              beards: client.customBeards ?? 0,
              eyebrows: client.customEyebrows ?? 0,
            })
          : false;

        const appointmentPrice = isCovered ? 0 : service.price;
        const appointmentPriceKind = isCovered ? "cortesia" : "tabela";
        const notesWithPlan = isCovered
          ? (isPlanCanceled
              ? (input.notes ? `${input.notes} [Assinante - Plano Cancelado em Fruição (R$ 0,00)]` : "[Assinante - Plano Cancelado em Fruição (R$ 0,00)]")
              : (input.notes ? `${input.notes} [Assinante - Coberto pelo Plano]` : "[Assinante - Coberto pelo Plano]"))
          : hasPlan
          ? (input.notes ? `${input.notes} [Serviço Avulso Fora do Plano]` : "[Serviço Avulso Fora do Plano]")
          : input.notes;

        const appointment: Appointment = {
          id: uid(),
          createdAt: nowISO(),
          clientId: client.id,
          serviceId: service.id,
          date: input.date,
          time: input.time,
          price: appointmentPrice,
          listPrice: service.price,
          priceKind: appointmentPriceKind,
          status: "agendado",
          notes: notesWithPlan,
        };

        set((state) => {
          const nextClients = existing ? state.clients : [client, ...state.clients];
          let nextAudit = state.audit;
          if (!existing) {
            nextAudit = pushAudit(
              nextAudit,
              auditEntry(
                PUBLIC_BOOKING_ACTOR,
                "criar",
                "cliente",
                client.id,
                `Cliente "${client.name}" cadastrado pelo agendamento online.`,
              ),
            );
          }
          nextAudit = pushAudit(
            nextAudit,
            auditEntry(
              PUBLIC_BOOKING_ACTOR,
              "criar",
              "agendamento",
              appointment.id,
              `Agendamento online de ${client.name} em ${input.date} às ${input.time} · Cobrado R$ ${appointmentPrice.toFixed(2)} (${hasPlan ? "Plano Ativo" : "Tabela"}).`,
            ),
          );
          return {
            clients: nextClients,
            appointments: [appointment, ...state.appointments],
            audit: nextAudit,
          };
        });
        notifyAgendaUpdated();
        return { ok: true };
      },

      cancelPublicAppointment: async (appointmentId: ID, phone: string): Promise<StoreResult> => {
        if (get().syncMode === "remote") {
          const result = await postCustomerCancel(appointmentId, phone);
          if (result.ok) await get().pullPublicCatalog();
          return result;
        }
        pullAgendaFromStorage(get, set);
        const current = get();
        const appt = current.appointments.find((a) => a.id === appointmentId);
        if (!appt) return { ok: false, error: "Agendamento não encontrado." };
        if (appt.status === "cancelado") return { ok: false, error: "Agendamento já está cancelado." };
        if (appt.status === "concluido") return { ok: false, error: "Não é possível cancelar um agendamento já concluído." };

        const client = current.clients.find((c) => c.id === appt.clientId);
        if (!client || normalizePhone(client.phone) !== normalizePhone(phone)) {
          return { ok: false, error: "Você não tem permissão para cancelar este agendamento." };
        }

        set((state) => ({
          appointments: state.appointments.map((a) =>
            a.id === appointmentId ? { ...a, status: "cancelado" } : a,
          ),
          audit: pushAudit(
            state.audit,
            auditEntry(
              PUBLIC_BOOKING_ACTOR,
              "editar",
              "agendamento",
              appointmentId,
              `Agendamento em ${appt.date} às ${appt.time} cancelado pelo cliente.`,
            ),
          ),
        }));
        notifyAgendaUpdated();
        return { ok: true };
      },

      reschedulePublicAppointment: async (rawInput): Promise<StoreResult> => {
        const parsed = customerRescheduleBookingSchema.safeParse(rawInput);
        if (!parsed.success) {
          return { ok: false, error: firstZodError(parsed.error) };
        }
        if (get().syncMode === "remote") {
          const result = await postCustomerReschedule(parsed.data);
          if (result.ok) await get().pullPublicCatalog();
          return result;
        }
        pullAgendaFromStorage(get, set);
        const input = parsed.data;
        const current = get();
        const appt = current.appointments.find((a) => a.id === input.appointmentId);
        if (!appt) return { ok: false, error: "Agendamento não encontrado." };
        if (appt.status === "cancelado") return { ok: false, error: "Agendamento já está cancelado." };
        if (appt.status === "concluido") return { ok: false, error: "Não é possível remarcar um agendamento já concluído." };

        const client = current.clients.find((c) => c.id === appt.clientId);
        if (!client || normalizePhone(client.phone) !== normalizePhone(input.phone)) {
          return { ok: false, error: "Você não tem permissão para remarcar este agendamento." };
        }

        const service = current.services.find((s) => s.id === input.serviceId && s.active);
        if (!service) return { ok: false, error: "Serviço indisponível." };

        const oldDate = appt.date;
        const oldTime = appt.time;

        set((state) => ({
          appointments: state.appointments.map((a) =>
            a.id === input.appointmentId
              ? {
                  ...a,
                  serviceId: service.id,
                  date: input.date,
                  time: input.time,
                  status: "agendado",
                  notes: input.notes
                    ? `${input.notes} [Remarcado de ${oldDate} às ${oldTime}]`
                    : a.notes,
                }
              : a,
          ),
          audit: pushAudit(
            state.audit,
            auditEntry(
              PUBLIC_BOOKING_ACTOR,
              "editar",
              "agendamento",
              input.appointmentId,
              `Agendamento remarcado pelo cliente de ${oldDate} às ${oldTime} para ${input.date} às ${input.time}.`,
            ),
          ),
        }));
        notifyAgendaUpdated();
        return { ok: true };
      },

      cancelCustomerPlan: async (phone: string): Promise<StoreResult> => {
        if (get().syncMode === "remote") {
          const result = await postCustomerCancelPlan(phone);
          if (result.ok) await get().pullPublicCatalog();
          return result;
        }
        pullAgendaFromStorage(get, set);
        const current = get();
        const phoneKey = normalizePhone(phone);
        const matched = current.clients.find((c) => normalizePhone(c.phone) === phoneKey);
        if (!matched) return { ok: false, error: "Cliente não encontrado." };
        if (!matched.planId) return { ok: false, error: "Você não possui um plano ativo para cancelar." };

        set((state) => {
          const nowIso = new Date().toISOString();
          const today = todayISO();
          let effectiveEndDate = matched.planEndDate;
          if (!effectiveEndDate || effectiveEndDate < today) {
            effectiveEndDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          }
          return {
            clients: state.clients.map((c) =>
              c.id === matched.id
                ? {
                    ...c,
                    planCanceledAt: nowIso,
                    planEndDate: effectiveEndDate,
                    cancelRequestedAt: null,
                  }
                : c,
            ),
            audit: pushAudit(
              state.audit,
              auditEntry(
                PUBLIC_BOOKING_ACTOR,
                "editar",
                "cliente",
                matched.id,
                `Plano cancelado pelo próprio cliente via Portal do Cliente (${matched.name} · ${phone}). Serviços restantes mantidos até ${effectiveEndDate}.`,
              ),
            ),
          };
        });
        notifyAgendaUpdated();
        return { ok: true };
      },

      fetchCustomerPortalData: async (
        phone: string,
        name?: string,
        email?: string,
      ): Promise<CustomerPortalResponse | null> => {
        try {
          const remoteData = await fetchCustomerPortal(phone, name, email);
          if (remoteData) {
            set({
              services: remoteData.services,
              occupancy: remoteData.occupancy,
              plans: remoteData.plans,
              syncMode: "remote",
              syncReady: true,
            });
            return remoteData;
          }
        } catch {
          // Segue para fallback local em caso de erro de rede
        }

        if (get().syncMode === "remote") {
          return null;
        }

        pullAgendaFromStorage(get, set);
        const current = get();
        const phoneKey = normalizePhone(phone);
        const matchedClient = current.clients.find((c) => normalizePhone(c.phone) === phoneKey) ?? null;
        const clientAppointments = matchedClient
          ? current.appointments.filter((a) => a.clientId === matchedClient.id)
          : [];
        const clientPlan =
          matchedClient?.planId !== null
            ? current.plans.find((p) => p.id === matchedClient?.planId) ?? null
            : null;

        return {
          client: matchedClient
            ? {
                id: matchedClient.id,
                name: matchedClient.name,
                phone: matchedClient.phone,
                planId: matchedClient.planId,
                planName: clientPlan?.name ?? null,
                email: matchedClient.email,
                customCuts: matchedClient.customCuts ?? 0,
                customBeards: matchedClient.customBeards ?? 0,
                customEyebrows: matchedClient.customEyebrows ?? 0,
                createdAt: matchedClient.createdAt,
              }
            : null,
          subscription: matchedClient?.planId
            ? {
                id: `local-${matchedClient.id}`,
                planId: matchedClient.planId,
                status: "active",
                amount: matchedClient.defaultPrice > 0 ? matchedClient.defaultPrice : (clientPlan?.price ?? 0),
                nextPaymentDate: null,
                paymentMethod: "manual",
                lastChargedDate: matchedClient.createdAt,
                customCuts: matchedClient.customCuts ?? 0,
                customBeards: matchedClient.customBeards ?? 0,
                customEyebrows: matchedClient.customEyebrows ?? 0,
                createdAt: matchedClient.createdAt,
              }
            : null,
          appointments: clientAppointments,
          services: current.services.filter((s) => s.active),
          plans: current.plans.filter((p) => p.active),
          occupancy: current.appointments.map(toSlotOccupancy),
        };
      },

      updateAppointment: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "local") {
          pullAgendaFromStorage(get, set);
        }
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
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updateAppointment(id, input),
            () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      setAppointmentStatus: async (id, status, paymentMethod) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "local") {
          pullAgendaFromStorage(get, set);
        }
        const prevAppointments = get().appointments;
        const prevOccupancy = get().occupancy;
        const prevAudit = get().audit;
        
        let paymentDesc = "";
        if (paymentMethod) paymentDesc = " (" + paymentMethod + ")";
        
        // Atualiza otimisticamente — netPrice/feeAmount virão corretos no próximo pullStaffState
        set((state) => {
          const nextAppointments = state.appointments.map((a) =>
            a.id === id ? { ...a, status, ...(paymentMethod ? { paymentMethod } : {}) } : a,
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
                `Status do agendamento alterado para "${status}"${paymentDesc}.`
              )
            )
          };
        });
        notifyAgendaUpdated();
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.setAppointmentStatus(id, status, paymentMethod),
            () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit })
          );
        }
        return { ok: true };
      },
      deleteAppointment: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "local") {
          pullAgendaFromStorage(get, set);
        }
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
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deleteAppointment(id),
            () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      createProduct: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevProducts = get().products;
        const prevAudit = get().audit;
        const product: Product = { id: uid(), createdAt: nowISO(), ...input };
        set((state) => ({
          products: [product, ...state.products],
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "produto",
              product.id,
              `Produto "${product.name}" adicionado ao estoque.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createProduct(input),
            () => set({ products: prevProducts, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      updateProduct: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevProducts = get().products;
        const prevAudit = get().audit;
        set((state) => ({
          products: state.products.map((p) => (p.id === id ? { ...p, ...input } : p)),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "produto",
              id,
              `Produto "${input.name}" atualizado.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updateProduct(id, input),
            () => set({ products: prevProducts, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      deleteProduct: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevProducts = get().products;
        const prevAudit = get().audit;
        const product = prevProducts.find((p) => p.id === id);
        set((state) => ({
          products: state.products.filter((p) => p.id !== id),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "produto",
              id,
              `Produto "${product?.name ?? id}" removido do estoque.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deleteProduct(id),
            () => set({ products: prevProducts, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      sellProduct: async (productId, quantity) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const state = get();
        const product = state.products.find((p) => p.id === productId);
        if (!product) {
          return { ok: false as const, error: "Produto não encontrado." };
        }
        if (!product.active) {
          return { ok: false as const, error: "Produto inativo." };
        }
        if (quantity <= 0) {
          return { ok: false as const, error: "Quantidade mínima é 0,01." };
        }
        if (product.stock < quantity) {
          return {
            ok: false as const,
            error: `Estoque insuficiente: restam ${product.stock} unidade(s).`,
          };
        }
        const prevProducts = state.products;
        const prevSales = state.sales;
        const prevAudit = state.audit;
        const sale: Sale = {
          id: uid(),
          productId,
          quantity,
          unitCost: product.costPrice,
          unitPrice: product.salePrice,
          soldAt: nowISO(),
        };
        set((current) => ({
          products: current.products.map((p) =>
            p.id === productId ? { ...p, stock: p.stock - quantity } : p,
          ),
          sales: [sale, ...current.sales],
          audit: pushAudit(
            current.audit,
            auditEntry(
              actorOf(current.session),
              "vender",
              "venda",
              sale.id,
              `Venda de ${quantity}x "${product.name}" registrada.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.sellProduct(productId, quantity),
            () => set({ products: prevProducts, sales: prevSales, audit: prevAudit }),
          );
        }
        return { ok: true as const };
      },

      sellPlan: async (clientId, planId, paymentMethod) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.sellPlan(clientId, planId, paymentMethod),
            () => {},
          ).then(async (res) => {
            if (res.ok) {
              await get().pullStaffState();
            }
            return res;
          });
        }
        return { ok: true as const };
      },
      restockProduct: async (productId, quantity, customCostPrice) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const state = get();
        const product = state.products.find((p) => p.id === productId);
        if (!product) {
          return { ok: false as const, error: "Produto não encontrado." };
        }
        if (quantity <= 0) {
          return { ok: false as const, error: "Quantidade a repor deve ser maior que zero." };
        }
        const unitCost =
          customCostPrice !== undefined && customCostPrice > 0 ? customCostPrice : product.costPrice;
        const totalAmount = Number((unitCost * quantity).toFixed(2));

        // 1. Atualiza estoque e valor de custo
        const updateProductResult = await get().updateProduct(productId, {
          name: product.name,
          costPrice: unitCost,
          salePrice: product.salePrice,
          stock: product.stock + quantity,
          minStock: product.minStock,
          active: product.active,
        });

        if (!updateProductResult.ok) {
          return updateProductResult;
        }

        // 2. Lança automaticamente a despesa na categoria "Senna Shop / Bebidas" adicionando ao ciclo atual
        const createExpenseResult = await get().createExpense({
          description: `Reposição: ${quantity}x ${product.name}`,
          amount: totalAmount,
          kind: "variavel",
          category: "Senna Shop / Bebidas",
          date: todayISO(),
          recurring: false,
        });

        return createExpenseResult;
      },

      createExpense: async (input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevExpenses = get().expenses;
        const prevAudit = get().audit;
        const expense: Expense = { id: uid(), createdAt: nowISO(), ...input };
        set((state) => ({
          expenses: [expense, ...state.expenses],
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "despesa",
              expense.id,
              `Despesa "${expense.description}" lançada.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.createExpense(input),
            () => set({ expenses: prevExpenses, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      updateExpense: async (id, input) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevExpenses = get().expenses;
        const prevAudit = get().audit;
        const existing = prevExpenses.find((e) => e.id === id);
        if (!existing) return { ok: false, error: "Despesa não encontrada." };
        const updated: Expense = { ...existing, ...input };
        set((state) => ({
          expenses: state.expenses.map((e) => (e.id === id ? updated : e)),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "editar",
              "despesa",
              id,
              `Despesa "${input.description}" atualizada.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.updateExpense(id, input),
            () => set({ expenses: prevExpenses, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      deleteExpense: async (id) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        const prevExpenses = get().expenses;
        const prevAudit = get().audit;
        const expense = prevExpenses.find((e) => e.id === id);
        set((state) => ({
          expenses: state.expenses.filter((e) => e.id !== id),
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "excluir",
              "despesa",
              id,
              `Despesa "${expense?.description ?? id}" removida.`,
            ),
          ),
        }));
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.deleteExpense(id),
            () => set({ expenses: prevExpenses, audit: prevAudit }),
          );
        }
        return { ok: true };
      },

      resetDemoData: async () => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") return runRemote(() => remoteMutate.resetOperational());
        set((state) => ({
          clients: [],
          plans: SEED_PLANS,
          services: SEED_SERVICES,
          appointments: [],
          products: [],
          sales: [],
          expenses: [],
      agendaClosures: [],
          audit: pushAudit(
            state.audit,
            auditEntry(
              actorOf(state.session),
              "criar",
              "sessao",
              null,
              "Dados operacionais limpos. Planos, serviços e auditoria mantidos.",
            ),
          ),
        }));
        notifyAgendaUpdated();
        return { ok: true };
      },

      clearAuditOnly: async () => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") return runRemote(() => remoteMutate.clearAuditOnly());
        set((state) => ({
          audit: pushAudit(
            [],
            auditEntry(
              actorOf(state.session),
              "excluir",
              "sessao",
              null,
              "Trilha de auditoria limpa manualmente.",
            ),
          ),
        }));
        return { ok: true };
      },

      exportBackup: async () => {
        if (get().syncMode === "remote") {
          const remoteData = await fetchBackupPayload();
          if (remoteData) return remoteData;
        }

        const s = get();
        return {
          metadata: {
            version: 1,
            exportedAt: new Date().toISOString(),
            system: "Studio Senna - GRX Soluções Tech",
            actor: s.session?.name || s.session?.email || "Gestor",
            counts: {
              clients: s.clients.length,
              plans: s.plans.length,
              services: s.services.length,
              appointments: s.appointments.length,
              products: s.products.length,
              sales: s.sales.length,
              expenses: s.expenses.length,
              audit: s.audit.length,
            },
          },
          data: {
            clients: s.clients,
            plans: s.plans,
            services: s.services,
            appointments: s.appointments,
            products: s.products,
            sales: s.sales,
            expenses: s.expenses,
            audit: s.audit,
          },
        };
      },

      restoreBackup: async (payload: BackupPayload, mode: "merge" | "replace") => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") {
          const res = await postRestoreBackup(payload, mode);
          if (!res.ok) return res;
          await get().pullStaffState(true);
          return { ok: true };
        }

        // Modo local (localStorage fallback)
        set((state) => {
          const sanitizedClients: Client[] = payload.data.clients.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            address: c.address ?? "",
            email: c.email ?? null,
            planId: c.planId ?? null,
            defaultPrice: c.defaultPrice ?? 0,
            notes: c.notes ?? null,
            customCuts: c.customCuts ?? 0,
            customBeards: c.customBeards ?? 0,
            customEyebrows: c.customEyebrows ?? 0,
            planStartDate: c.planStartDate ?? null,
            planEndDate: c.planEndDate ?? null,
            createdAt: c.createdAt ?? nowISO(),
          }));

          const sanitizedPlans: Plan[] = payload.data.plans.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description ?? "",
            price: p.price,
            cutsPerMonth: p.cutsPerMonth ?? null,
            benefits: p.benefits ?? [],
            active: p.active ?? true,
            customPrice: p.customPrice ?? false,
            startDate: p.startDate ?? null,
            endDate: p.endDate ?? null,
            createdAt: p.createdAt ?? nowISO(),
          }));

          const sanitizedServices: Service[] = payload.data.services.map((s) => ({
            id: s.id,
            name: s.name,
            price: s.price,
            durationMin: s.durationMin,
            active: s.active,
          }));

          const sanitizedAppointments: Appointment[] = payload.data.appointments.map((a) => ({
            id: a.id,
            clientId: a.clientId,
            serviceId: a.serviceId,
            date: a.date,
            time: a.time,
            price: a.price,
            listPrice: a.listPrice ?? a.price,
            priceKind: a.priceKind ?? "tabela",
            status: a.status,
            notes: a.notes ?? null,
            createdAt: a.createdAt ?? nowISO(),
          }));

          const sanitizedProducts: Product[] = payload.data.products.map((p) => ({
            id: p.id,
            name: p.name,
            costPrice: p.costPrice,
            salePrice: p.salePrice,
            stock: p.stock,
            minStock: p.minStock ?? 0,
            active: p.active ?? true,
            createdAt: p.createdAt ?? nowISO(),
          }));

          const sanitizedSales: Sale[] = payload.data.sales.map((s) => ({
            id: s.id,
            productId: s.productId,
            quantity: s.quantity,
            unitCost: s.unitCost,
            unitPrice: s.unitPrice,
            soldAt: s.soldAt,
          }));

          const sanitizedExpenses: Expense[] = payload.data.expenses.map((e) => ({
            id: e.id,
            description: e.description,
            amount: e.amount,
            kind: e.kind,
            category: e.category ?? "Geral",
            date: e.date,
            recurring: e.recurring ?? false,
            createdAt: e.createdAt ?? nowISO(),
          }));

          const sanitizedAudit: AuditEntry[] = payload.data.audit.map((entry) => ({
            id: entry.id,
            actor: entry.actor,
            action: entry.action,
            entity: entry.entity as AuditEntity,
            entityId: entry.entityId ?? null,
            details: entry.details ?? "",
            timestamp: entry.timestamp ?? nowISO(),
          }));

          if (mode === "replace") {
            return {
              clients: sanitizedClients,
              plans: sanitizedPlans.length > 0 ? sanitizedPlans : state.plans,
              services: sanitizedServices.length > 0 ? sanitizedServices : state.services,
              appointments: sanitizedAppointments,
              products: sanitizedProducts,
              sales: sanitizedSales,
              expenses: sanitizedExpenses,
              audit: pushAudit(
                sanitizedAudit.length > 0 ? sanitizedAudit : [],
                auditEntry(
                  actorOf(state.session),
                  "editar",
                  "sessao",
                  null,
                  `Backup restaurado (substituição): ${sanitizedAppointments.length} agendamentos, ${sanitizedClients.length} clientes.`,
                ),
              ),
            };
          }

          // Modo merge (upsert por ID)
          const mergeById = <T extends { id: string }>(current: T[], incoming: T[]): T[] => {
            const map = new Map<string, T>();
            for (const item of current) map.set(item.id, item);
            for (const item of incoming) map.set(item.id, item);
            return Array.from(map.values());
          };

          return {
            clients: mergeById(state.clients, sanitizedClients),
            plans: mergeById(state.plans, sanitizedPlans),
            services: mergeById(state.services, sanitizedServices),
            appointments: mergeById(state.appointments, sanitizedAppointments),
            products: mergeById(state.products, sanitizedProducts),
            sales: mergeById(state.sales, sanitizedSales),
            expenses: mergeById(state.expenses, sanitizedExpenses),
            audit: pushAudit(
              state.audit,
              auditEntry(
                actorOf(state.session),
                "editar",
                "sessao",
                null,
                `Backup mesclado: ${sanitizedAppointments.length} agendamentos, ${sanitizedClients.length} clientes importados.`,
              ),
            ),
          };
        });

        notifyAgendaUpdated();
        return { ok: true };
      },

      updateSessionProfile: (partial: Partial<SessionUser>) => {
        set((state) => {
          if (!state.session) return {};
          return {
            session: {
              ...state.session,
              ...partial,
            },
          };
        });
      },
    };
    },
    {
      name: STORE_PERSIST_KEY,
      version: 10,
      partialize: (state) => {
        if (state.syncMode === "remote") {
          return {
            syncMode: "remote" as const,
            session: state.session,
          };
        }
        return {
          session: state.session,
          syncMode: "local" as const,
          clients: state.clients,
          plans: sortPlansStable(state.plans),
          services: state.services,
          appointments: state.appointments,
          products: state.products,
          sales: state.sales,
          expenses: state.expenses,
          audit: state.audit,
        };
      },
      migrate: (persistedState: unknown): unknown => {
        if (!isRecord(persistedState)) return persistedState;
        const next: Record<string, unknown> = {};
        for (const key of Object.keys(persistedState)) {
          if (key === "syncReady" || key === "occupancy") continue;
          next[key] = persistedState[key];
        }
        const parsedPlans = planRowSchema.array().safeParse(next.plans);
        if (parsedPlans.success) {
          next.plans = sortPlansStable(parsedPlans.data);
        }
        return next;
      },
    },
  ),
);

/** Aplica a agenda gravada no localStorage sem rehidratar o persist (não zera hasHydrated). */
export function applyRemoteAgendaFromStorage(): void {
  if (useBarberStore.getState().syncMode === "remote") return;
  const persisted = readPersistedAgenda();
  if (persisted === null) return;
  const current = useBarberStore.getState();
  const sameAgenda =
    agendaFingerprint(current.appointments) === agendaFingerprint(persisted.appointments);
  const sameClients = clientFingerprint(current.clients) === clientFingerprint(persisted.clients);
  if (sameAgenda && sameClients) return;
  useBarberStore.setState({
    appointments: persisted.appointments,
    clients: persisted.clients,
  });
}

/**
 * Hook de hidratação: evita mismatch entre SSR e client, já que o estado
 * persiste em localStorage e só existe no navegador. useSyncExternalStore
 * garante snapshot false no servidor e true assim que o persist hidrata.
 */
function subscribeToHydration(callback: () => void): () => void {
  return useBarberStore.persist.onFinishHydration(callback);
}

export function useStoreHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToHydration,
    () => useBarberStore.persist.hasHydrated(),
    () => false,
  );
}

export function useStoreReady(): boolean {
  const hydrated = useStoreHydrated();
  const syncReady = useBarberStore((state) => state.syncReady);
  return hydrated && syncReady;
}

