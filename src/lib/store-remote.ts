import { z } from "zod";
import type { SlotOccupancy } from "@/lib/agenda";
import {
  APPOINTMENT_STATUSES,
  PRICE_KINDS,
  type Appointment,
  type CustomerSubscriptionData,
  type Plan,
  type Service,
  type SessionUser,
  type StoreResult,
  type UserRole,
} from "@/lib/types";
import {
  planRowSchema,
  type AppointmentInput,
  type BackupPayload,
  type ClientInput,
  type CustomerRescheduleBookingInput,
  type ExpenseInput,
  type PlanInput,
  type ProductInput,
  type PublicBookingInput,
  type ServiceInput,
} from "@/lib/validation";

const money = z.number().finite();

const barberRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  active: z.boolean(),
});

const serviceRowSchema = z.object({
  id: z.string(),
  barberId: z.string().nullable().optional(),
  name: z.string(),
  price: money,
  durationMin: z.number(),
  active: z.boolean(),
});

const occupancyRowSchema = z.object({
  id: z.string(),
  barberId: z.string().nullable().optional(),
  date: z.string(),
  time: z.string(),
  serviceId: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
});

export const staffSnapshotSchema = z.object({
  clients: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      phone: z.string(),
      address: z.string(),
      email: z.string().nullable(),
      planId: z.string().nullable(),
      defaultPrice: money,
      notes: z.string().nullable(),
      customCuts: z.number().optional(),
      customBeards: z.number().optional(),
      customEyebrows: z.number().optional(),
      planStartDate: z.string().nullable().optional(),
      planEndDate: z.string().nullable().optional(),
      planCanceledAt: z.string().nullable().optional(),
      preferredBarberId: z.string().nullable().optional(),
      active: z.boolean(),
      birthDate: z.string().nullable().optional(),
      createdAt: z.string(),
    }),
  ),
  plans: z.array(planRowSchema),
  services: z.array(serviceRowSchema),
  appointments: z.array(
    z.object({
      id: z.string(),
      clientId: z.string(),
      serviceId: z.string(),
      date: z.string(),
      time: z.string(),
      price: money,
      listPrice: money,
      priceKind: z.enum(PRICE_KINDS),
      status: z.enum(APPOINTMENT_STATUSES),
      notes: z.string().nullable(),
      paymentMethod: z.string().optional(),
      feeAmount: money.optional(),
      netPrice: money.optional(),
        barberId: z.string().nullable().optional(),
        createdAt: z.string(),
    }),
  ),
  products: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.enum(["produto", "bebida"]).default("produto"),
      costPrice: money,
      salePrice: money,
      stock: z.number(),
      minStock: z.number(),
      active: z.boolean(),
      createdAt: z.string(),
    }),
  ),
  sales: z.array(
    z.object({
      id: z.string(),
      productId: z.string(),
      quantity: z.number(),
      unitCost: money,
      unitPrice: money,
      paymentMethod: z.string().optional(),
      feeAmount: money.optional(),
      netPrice: money.optional(),
      soldAt: z.string(),
      barberId: z.string().nullable().optional(),
    }),
  ),
  expenses: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      amount: money,
      kind: z.enum(["fixa", "variavel"]),
      category: z.string(),
      date: z.string(),
      recurring: z.boolean().default(false),
        barberId: z.string().nullable().optional(),
        createdAt: z.string(),
    }),
  ),
  audit: z.array(
    z.object({
      id: z.string(),
      actor: z.string(),
      action: z.string(),
      entity: z.string(),
      entityId: z.string().nullable(),
      details: z.string(),
      timestamp: z.string(),
    }),
  ),
  agendaClosures: z.array(z.any()).optional(),
  barbers: z.array(barberRowSchema).optional().default([]),
});

const publicAgendaSchema = z.object({
  barbers: z.array(barberRowSchema).optional().default([]),
  services: z.array(serviceRowSchema),
  occupancy: z.array(occupancyRowSchema),
  agendaClosures: z.array(z.any()).optional(),
});

export type StaffSnapshot = z.infer<typeof staffSnapshotSchema>;

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== "object" || payload === null || !("error" in payload)) {
    return fallback;
  }
  const error = payload.error;
  if (typeof error === "string" && error.length > 0) return error;
  return fallback;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1, delayMs = 300): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return withRetry(fn, retries - 1, delayMs * 2);
  }
}

export async function fetchHealth(): Promise<boolean> {
  return withRetry(async () => {
    try {
      const response = await fetch("/api/health", { credentials: "include", signal: AbortSignal.timeout(15000) });
      if (!response.ok) return false;
      const payload = await readJson(response);
      return (
        typeof payload === "object" &&
        payload !== null &&
        "database" in payload &&
        payload.database === true
      );
    } catch {
      return false;
    }
  }, 1).catch(() => false);
}

export async function fetchMe(): Promise<SessionUser | null> {
  return withRetry<SessionUser | null>(async () => {
    try {
      const response = await fetch("/api/auth/me", { credentials: "include", signal: AbortSignal.timeout(15000) });
      if (!response.ok) return null;
      const payload = await readJson(response);
      if (typeof payload !== "object" || payload === null) return null;
      if (!("email" in payload) || !("name" in payload)) return null;
      if (typeof payload.email !== "string" || typeof payload.name !== "string") return null;
      const id = "id" in payload && typeof payload.id === "string" ? payload.id : "session";
      const role: UserRole =
        "role" in payload && (payload.role === "admin" || payload.role === "barbeiro" || payload.role === "gerente")
          ? payload.role
          : "gerente";
      const barberId = "barberId" in payload && typeof payload.barberId === "string" ? payload.barberId : undefined;
      const avatarUrl = "avatarUrl" in payload && typeof payload.avatarUrl === "string" ? payload.avatarUrl : null;
      const phone = "phone" in payload && typeof payload.phone === "string" ? payload.phone : null;
      return { id, email: payload.email, name: payload.name, role, barberId, avatarUrl, phone };
    } catch {
      return null;
    }
  }, 1).catch((): null => null);
}

export async function postLogin(email: string, password: string): Promise<StoreResult> {
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15000),
    });
    const payload = await readJson(response);
    if (!response.ok) return { ok: false, error: errorMessage(payload, "Falha no login.") };
    return { ok: true, data: payload };
  } catch (err) {
    return { ok: false, error: "Erro de conexão no login. Tente novamente." };
  }
}

export async function postLogout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include", signal: AbortSignal.timeout(8000) });
  } catch {
    // Silencioso
  }
}

export async function fetchStaffState(fresh = false): Promise<StaffSnapshot | null> {
  return withRetry(async () => {
    try {
      const url = fresh ? `/api/staff/state?fresh=1&_t=${Date.now()}` : "/api/staff/state";
      const response = await fetch(url, {
        credentials: "include",
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) return null;
      const raw = await readJson(response);
      const parsed = staffSnapshotSchema.safeParse(raw);
      if (!parsed.success) {
        console.warn("[store-remote] Erro de validação no snapshot recebido:", parsed.error.issues);
        fetch("/api/log", { method: "POST", body: JSON.stringify({ error: "ZOD_PARSE_FAILED", issues: parsed.error.issues }) }).catch(() => {});
        return null;
      }
      return parsed.data;
    } catch (err) {
      console.warn("[store-remote] Falha de requisição ao buscar estado:", err);
      return null;
    }
  }, 1).catch(() => null);
}

export async function fetchPublicAgenda(): Promise<{
  barbers?: import("@/lib/types").Barber[];
  services: Service[];
  occupancy: SlotOccupancy[];
  agendaClosures?: import("@/lib/types").AgendaClosure[];
} | null> {
  return withRetry(async () => {
    try {
      const response = await fetch(`/api/public/agenda?_t=${Date.now()}`, {
        credentials: "omit",
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) return null;
      const parsed = publicAgendaSchema.safeParse(await readJson(response));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }, 1).catch(() => null);
}

export async function postPublicBook(input: PublicBookingInput): Promise<StoreResult> {
  try {
    const response = await fetch("/api/public/book", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(12000),
    });
    const payload = await readJson(response);
    if (!response.ok) return { ok: false, error: errorMessage(payload, "Não foi possível reservar.") };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: "Conexão instável com o servidor. Tente novamente." };
  }
}

export type { CustomerSubscriptionData } from "@/lib/types";

export interface CustomerPortalResponse {
  client: {
    id: string | null;
    name: string;
    phone: string;
    planId: string | null;
    planName: string | null;
    email?: string | null;
    customCuts?: number;
    customBeards?: number;
    customEyebrows?: number;
    planStartDate?: string | null;
    planEndDate?: string | null;
    cancelRequestedAt?: string | null;
    planCanceledAt?: string | null;
    preferredBarberId?: string | null;
    birthDate?: string | null;
    createdAt?: string;
  } | null;
  subscription?: CustomerSubscriptionData | null;
  appointments: Appointment[];
  services: Service[];
  plans: Plan[];
  occupancy: SlotOccupancy[];
  barbers?: import("@/lib/types").Barber[];
}

export async function mutateCustomerBirthDate(birthDate: string | null): Promise<boolean> {
  try {
    const response = await fetch("/api/public/customer/mutate", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ birthDate }),
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function fetchCustomerPortal(
  phone: string,
  name?: string,
  email?: string,
  preferredBarberId?: string | null,
): Promise<CustomerPortalResponse | null> {
  try {
    const response = await fetch("/api/public/customer/portal", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, name, email, preferredBarberId }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const payload = (await readJson(response)) as CustomerPortalResponse | null;
    return payload;
  } catch {
    return null;
  }
}

export async function postCustomerPreferredBarber(
  phone: string,
  barberId: string,
): Promise<StoreResult> {
  try {
    const response = await fetch("/api/public/customer/preferred-barber", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, barberId }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      return { ok: false, error: errorMessage(payload, "Não foi possível salvar o barbeiro favorito.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Não foi possível conectar ao servidor para salvar a preferência." };
  }
}

export async function postCustomerCancel(
  appointmentId: string,
  phone: string,
): Promise<StoreResult> {
  try {
    const response = await fetch("/api/public/customer/cancel", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId, phone }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      return { ok: false, error: errorMessage(payload, "Não foi possível cancelar o agendamento.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Não foi possível conectar ao servidor para cancelar." };
  }
}

export async function postCustomerReschedule(
  input: CustomerRescheduleBookingInput,
): Promise<StoreResult> {
  try {
    const response = await fetch("/api/public/customer/reschedule", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      return { ok: false, error: errorMessage(payload, "Não foi possível remarcar o agendamento.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Não foi possível conectar ao servidor para remarcar." };
  }
}

export async function postCustomerCancelPlan(phone: string): Promise<StoreResult> {
  try {
    const response = await fetch("/api/public/customer/cancel-plan", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      return { ok: false, error: errorMessage(payload, "Não foi possível cancelar o plano.") };
    }
    const payloadObj =
      payload && typeof payload === "object"
        ? (payload as { requested?: boolean; message?: string })
        : {};
    return {
      ok: true,
      requested: payloadObj.requested ?? false,
      message: payloadObj.message,
    };
  } catch {
    return { ok: false, error: "Não foi possível conectar ao servidor para cancelar o plano." };
  }
}

async function mutate(body: unknown): Promise<StoreResult> {
  return withRetry<StoreResult>(async () => {
    try {
      const response = await fetch("/api/staff/mutate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const payload = await readJson(response);
      if (!response.ok) return { ok: false, error: errorMessage(payload, "Falha ao salvar.") };
      return { ok: true };
    } catch {
      return { ok: false, error: "Falha de conexão com o servidor." };
    }
  }, 1).catch((): StoreResult => ({ ok: false, error: "Falha de conexão com o servidor." }));
}

export const remoteMutate: {
  createClient: (input: ClientInput, id?: string) => Promise<StoreResult>;
  updateClient: (id: string, input: ClientInput) => Promise<StoreResult>;
  deleteClient: (id: string) => Promise<StoreResult>;
  archiveClient: (id: string) => Promise<StoreResult>;
  createPlan: (input: PlanInput) => Promise<StoreResult>;
  updatePlan: (id: string, input: PlanInput) => Promise<StoreResult>;
  deletePlan: (id: string) => Promise<StoreResult>;
  createService: (input: ServiceInput) => Promise<StoreResult>;
  updateService: (id: string, input: ServiceInput) => Promise<StoreResult>;
  deleteService: (id: string) => Promise<StoreResult>;
  createAppointment: (input: AppointmentInput) => Promise<StoreResult>;
  updateAppointment: (id: string, input: AppointmentInput) => Promise<StoreResult>;
  setAppointmentStatus: (id: string, status: Appointment["status"], paymentMethod?: string, products?: Array<{ productId: string; quantity: number }>) => Promise<StoreResult>;
  deleteAppointment: (id: string) => Promise<StoreResult>;
  createProduct: (input: ProductInput) => Promise<StoreResult>;
  updateProduct: (id: string, input: ProductInput) => Promise<StoreResult>;
  deleteProduct: (id: string) => Promise<StoreResult>;
  sellProduct: (
    productId: string,
    quantity: number,
    barberId?: string,
    paymentMethod?: string,
  ) => Promise<StoreResult>;
  sellPlan: (clientId: string, planId: string, paymentMethod: string) => Promise<StoreResult>;
  createExpense: (input: ExpenseInput) => Promise<StoreResult>;
  updateExpense: (id: string, input: ExpenseInput) => Promise<StoreResult>;
  deleteExpense: (id: string) => Promise<StoreResult>;
  resetOperational: () => Promise<StoreResult>;
  clearAuditOnly: () => Promise<StoreResult>;
} = {
  createClient: (input, id) => mutate({ op: "createClient", input, id }),
  updateClient: (id, input) => mutate({ op: "updateClient", id, input }),
  deleteClient: (id) => mutate({ op: "deleteClient", id }),
  archiveClient: (id) => mutate({ op: "archiveClient", id }),
  createPlan: (input) => mutate({ op: "createPlan", input }),
  updatePlan: (id, input) => mutate({ op: "updatePlan", id, input }),
  deletePlan: (id) => mutate({ op: "deletePlan", id }),
  createService: (input) => mutate({ op: "createService", input }),
  updateService: (id, input) => mutate({ op: "updateService", id, input }),
  deleteService: (id) => mutate({ op: "deleteService", id }),
  createAppointment: (input) => mutate({ op: "createAppointment", input }),
  updateAppointment: (id, input) => mutate({ op: "updateAppointment", id, input }),
  setAppointmentStatus: (id, status, paymentMethod, products) => mutate({ op: "setAppointmentStatus", id, status, paymentMethod, products }),
  deleteAppointment: (id) => mutate({ op: "deleteAppointment", id }),
  createProduct: (input) => mutate({ op: "createProduct", input }),
  updateProduct: (id, input) => mutate({ op: "updateProduct", id, input }),
  deleteProduct: (id) => mutate({ op: "deleteProduct", id }),
  sellProduct: (productId, quantity, barberId, paymentMethod) =>
    mutate({ op: "sellProduct", productId, quantity, barberId, paymentMethod }),
  sellPlan: (clientId, planId, paymentMethod) => mutate({ op: "sellPlan", clientId, planId, paymentMethod }),
  createExpense: (input) => mutate({ op: "createExpense", input }),
  updateExpense: (id, input) => mutate({ op: "updateExpense", id, input }),
  deleteExpense: (id) => mutate({ op: "deleteExpense", id }),
  resetOperational: () => mutate({ op: "resetOperational" }),
  clearAuditOnly: () => mutate({ op: "clearAuditOnly" }),
};

export async function fetchBackupPayload(): Promise<BackupPayload | null> {
  try {
    const res = await fetch("/api/staff/backup", {
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = await readJson(res);
    if (!json || typeof json !== "object" || !("data" in json)) return null;
    return json.data as BackupPayload;
  } catch {
    return null;
  }
}

export async function postRestoreBackup(
  payload: BackupPayload,
  mode: "merge" | "replace",
): Promise<StoreResult> {
  try {
    const res = await fetch("/api/staff/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, mode }),
      signal: AbortSignal.timeout(30000),
    });
    const data = await readJson(res);
    if (!res.ok) {
      return { ok: false, error: errorMessage(data, "Falha ao restaurar backup.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Falha de conexão com o servidor ao restaurar backup." };
  }
}


