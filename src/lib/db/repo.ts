import { admin, fail, DbError, writeAudit } from "./repositories/core";
import { listBarbers } from "./repositories/barbers";
import { mapClient } from "./repositories/clients";
import { type RawClient } from "./repositories/core";
import {
  mapAppointment as mapAppt,
  mapOccupancy,
  mapClosure,
  type RawAppointment,
  type RawOccupancy,
  type RawClosure,
} from "./repositories/appointments";
import { mapService, type RawService } from "./repositories/services";
import {
  mapProduct,
  mapSale,
  type RawProduct,
  type RawSale,
} from "./repositories/products";
import {
  mapPlan,
  mapExpense,
  mapAudit,
  type RawPlan,
  type RawExpense,
  type RawAudit,
} from "./repositories/finances";
import { type RawSubscription } from "./repositories/subscriptions";
import type {
  Barber,
  Plan,
  Subscription,
  CustomerSubscriptionData,
  AppointmentStatus,
  PriceKind,
  ExpenseKind,
} from "@/lib/types";
import type {
  ClientInput,
  PlanInput,
  ServiceInput,
  AppointmentInput,
  ProductInput,
  ExpenseInput,
  AgendaClosureInput,
  BackupPayload,
} from "@/lib/validation";

export interface StoreSnapshot {
  barbers: import("@/lib/types").Barber[];
  clients: ReturnType<typeof mapClient>[];
  appointments: ReturnType<typeof mapAppt>[];
  services: ReturnType<typeof mapService>[];
  plans: ReturnType<typeof mapPlan>[];
  products: ReturnType<typeof mapProduct>[];
  sales: ReturnType<typeof mapSale>[];
  expenses: ReturnType<typeof mapExpense>[];
  audit: ReturnType<typeof mapAudit>[];
  occupancy: ReturnType<typeof mapOccupancy>[];
  agendaClosures: ReturnType<typeof mapClosure>[];
}

export * from "./repositories/core";
export * from "./repositories/barbers";
export * from "./repositories/clients";
export * from "./repositories/appointments";
export * from "./repositories/services";
export * from "./repositories/products";
export * from "./repositories/finances";
export * from "./repositories/subscriptions";
export * from "./repositories/agenda-closures";

export async function loadSnapshot(
  _forceFresh = false,
): Promise<StoreSnapshot> {
  const db = admin();
  const [
    barbers,
    clients,
    appointments,
    services,
    plans,
    products,
    sales,
    expenses,
    audit,
    closures,
  ] = await Promise.all([
    listBarbers(),
    db.from("clients").select("*"),
    db.from("appointments").select("*"),
    db.from("services").select("*"),
    db.from("plans").select("*"),
    db.from("products").select("*"),
    db.from("sales").select("*"),
    db.from("expenses").select("*"),
    db
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    db.from("agenda_closures").select("*"),
  ]);

  const rawClients = (clients.data ?? []) as RawClient[];
  const rawAppts = (appointments.data ?? []) as RawAppointment[];
  const rawServices = (services.data ?? []) as RawService[];
  const rawPlans = (plans.data ?? []) as RawPlan[];
  const rawProducts = (products.data ?? []) as RawProduct[];
  const rawSales = (sales.data ?? []) as RawSale[];
  const rawExpenses = (expenses.data ?? []) as RawExpense[];
  const rawAudit = (audit.data ?? []) as RawAudit[];
  const rawClosures = (closures.data ?? []) as RawClosure[];

  return {
    barbers,
    clients: rawClients.map(mapClient),
    appointments: rawAppts.map(mapAppt),
    services: rawServices.map(mapService),
    plans: rawPlans.map(mapPlan),
    products: rawProducts.map(mapProduct),
    sales: rawSales.map(mapSale),
    expenses: rawExpenses.map(mapExpense),
    audit: rawAudit.map(mapAudit),
    occupancy: rawAppts.map((a) =>
      mapOccupancy({
        id: a.id,
        barber_id: a.barber_id,
        date: a.date,
        time: a.time,
        service_id: a.service_id,
        status: a.status,
      }),
    ),
    agendaClosures: rawClosures.map(mapClosure),
  };
}

export async function loadPublicCatalog(_forceFresh = false, barberId?: string) {
  const db = admin();
  let apptsQuery = db
    .from("appointments")
    .select("id, barber_id, date, time, service_id, status")
    .in("status", ["agendado", "confirmado"]);

  if (barberId) {
    apptsQuery = apptsQuery.eq("barber_id", barberId);
  }

  const [services, closures, appointments, barbers] = await Promise.all([
    db.from("services").select("*").eq("active", true),
    db.from("agenda_closures").select("*"),
    apptsQuery,
    listBarbers(),
  ]);

  return {
    barbers: barbers.filter((b) => b.active),
    services: ((services.data ?? []) as RawService[]).map(mapService),
    agendaClosures: ((closures.data ?? []) as RawClosure[]).map(mapClosure),
    occupancy: ((appointments.data ?? []) as RawOccupancy[]).map(mapOccupancy),
  };
}


// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export async function loadCustomerPortalData(
  phone: string,
  name?: string,
  email?: string,
  preferredBarberId?: string | null,
): Promise<{
  client: (ReturnType<typeof mapClient> & { planName: string | null }) | null;
  subscription: CustomerSubscriptionData | null;
  appointments: ReturnType<typeof mapAppt>[];
  services: ReturnType<typeof mapService>[];
  plans: Plan[];
  occupancy: ReturnType<typeof mapOccupancy>[];
  barbers: Barber[];
}> {
  const db = admin();

  const [servicesRes, plansRes, activeApptsRes, allClientsRes, allBarbers] =
    await Promise.all([
      db.from("services").select("*").eq("active", true),
      db.from("plans").select("*").eq("active", true),
      db
        .from("appointments")
        .select("id, barber_id, date, time, service_id, status")
        .in("status", ["agendado", "confirmado"]),

      db.from("clients").select("*"),
      listBarbers(),
    ]);

  const services = ((servicesRes.data ?? []) as RawService[]).map(mapService);
  const plans = ((plansRes.data ?? []) as RawPlan[]).map(mapPlan);
  const occupancy = ((activeApptsRes.data ?? []) as RawOccupancy[]).map(
    mapOccupancy,
  );
  const allClients = (allClientsRes.data ?? []) as RawClient[];
  const barbers = (allBarbers ?? []).filter((b) => b.active);

  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  let rawClient = allClients.find((c) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    if (!cDigits || !phoneDigits) return false;
    return (
      cDigits === phoneDigits ||
      (cDigits.length >= 8 &&
        phoneDigits.length >= 8 &&
        (cDigits.endsWith(normSuffix) ||
          phoneDigits.endsWith(cDigits.slice(-8))))
    );
  });

  if (rawClient && rawClient.active === false) {
    // Cliente previamente excluído/arquivado retornou: reativa e atualiza os dados
    const updateObj: Record<string, unknown> = { active: true };
    if (name && name.trim().length >= 2) updateObj.name = name.trim();
    if (email && email.trim().length >= 3) updateObj.email = email.trim();
    if (preferredBarberId) updateObj.preferred_barber_id = preferredBarberId;
    await db.from("clients").update(updateObj).eq("id", rawClient.id);
    rawClient.active = true;
    if (updateObj.name) rawClient.name = String(updateObj.name);
    if (updateObj.email) rawClient.email = String(updateObj.email);
    if (updateObj.preferred_barber_id) rawClient.preferred_barber_id = String(updateObj.preferred_barber_id);
    await writeAudit(
      "Portal do Cliente",
      "recadastrar",
      "cliente",
      rawClient.id,
      `Cliente "${rawClient.name}" reativado via portal`,
    );
  } else if (!rawClient && name && name.trim().length >= 2) {
    const { data: newClient } = await db
      .from("clients")
      .insert({
        name: name.trim(),
        phone,
        email: email?.trim() || null,
        preferred_barber_id: preferredBarberId || null,
        notes: "Auto-cadastro via portal do cliente",
        active: true,
      })
      .select("*")
      .single();

    if (newClient) {
      rawClient = newClient as RawClient;
      await writeAudit(
        "Portal do Cliente",
        "criar",
        "cliente",
        rawClient.id,
        `Novo cliente cadastrado no portal: ${name.trim()}`,
      );
    }
  } else if (rawClient && preferredBarberId && rawClient.preferred_barber_id !== preferredBarberId) {
    const { error: updateErr } = await db
      .from("clients")
      .update({ preferred_barber_id: preferredBarberId })
      .eq("id", rawClient.id);
    if (!updateErr) {
      rawClient.preferred_barber_id = preferredBarberId;
    }
  }

  if (!rawClient) {
    return {
      client: null,
      subscription: null,
      appointments: [],
      services,
      plans,
      occupancy,
      barbers,
    };
  }

  const { data: clientAppts } = await db
    .from("appointments")
    .select("*")
    .eq("client_id", rawClient.id)
    .order("date", { ascending: false });

  const appointments = ((clientAppts ?? []) as RawAppointment[]).map(mapAppt);

  // Busca assinatura ativa vinculada ao cliente pelo e-mail
  let activeSub: RawSubscription | null = null;
  const clientEmail = (rawClient.email || email || "").trim().toLowerCase();

  if (clientEmail) {
    const { data: foundSub, error: subErr } = await db
      .from("subscriptions")
      .select("*")
      .eq("status", "active")
      .ilike("customer_email", clientEmail)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subErr) {
      console.warn("[loadCustomerPortalData] Erro ao buscar assinatura:", subErr);
    }
    if (foundSub) {
      activeSub = foundSub as RawSubscription;
      // Sincroniza plan_id no cliente caso esteja desatualizado
      if (rawClient.plan_id !== activeSub.plan_id) {
        rawClient.plan_id = activeSub.plan_id;
        rawClient.plan_start_date = activeSub.start_date || new Date().toISOString().slice(0, 10);
        rawClient.plan_end_date = activeSub.end_date || activeSub.next_payment_date || null;
        const { error: syncClientErr } = await db
          .from("clients")
          .update({
            plan_id: activeSub.plan_id,
            plan_start_date: rawClient.plan_start_date,
            plan_end_date: rawClient.plan_end_date,
            plan_canceled_at: null,
          })
          .eq("id", rawClient.id);
        if (syncClientErr) {
          console.warn("[loadCustomerPortalData] Erro ao sincronizar cliente:", syncClientErr);
        }
      }
    }
  }

  const mappedClient = mapClient(rawClient);
  const effectivePlanId = rawClient.plan_id || activeSub?.plan_id || null;
  const clientPlan = effectivePlanId
    ? plans.find((p) => p.id === effectivePlanId)
    : null;

  let subscription: CustomerSubscriptionData | null = null;
  if (activeSub) {
    subscription = {
      id: activeSub.id,
      planId: activeSub.plan_id,
      planName: clientPlan?.name ?? "Plano de Assinatura",
      status: activeSub.status,
      amount: Number(activeSub.amount) || 0,
      nextPaymentDate: activeSub.next_payment_date,
      paymentMethod: activeSub.mp_preapproval_id?.startsWith("pix_")
        ? "pix_manual"
        : "mercadopago",
      lastChargedDate: activeSub.last_charged_date,
      startDate: activeSub.start_date ?? activeSub.created_at?.slice(0, 10) ?? null,
      endDate: activeSub.end_date ?? activeSub.next_payment_date ?? null,
      customCuts: activeSub.custom_cuts != null ? Number(activeSub.custom_cuts) : undefined,
      customBeards: activeSub.custom_beards != null ? Number(activeSub.custom_beards) : undefined,
      customEyebrows: activeSub.custom_eyebrows != null ? Number(activeSub.custom_eyebrows) : undefined,
      cancelRequestedAt: activeSub.cancel_requested_at,
      canceledAt: activeSub.canceled_at,
      createdAt: activeSub.created_at,
    };
  } else if (rawClient.plan_id && clientPlan) {
    subscription = {
      id: `client-${rawClient.id}`,
      planId: rawClient.plan_id,
      planName: clientPlan.name,
      status: "active",
      amount: Number(clientPlan.price) || 0,
      nextPaymentDate: rawClient.plan_end_date ?? null,
      paymentMethod: rawClient.payment_method === "mercadopago" ? "mercadopago" : "pix_manual",
      startDate: rawClient.plan_start_date ?? null,
      endDate: rawClient.plan_end_date ?? null,
      customCuts: rawClient.custom_cuts != null ? Number(rawClient.custom_cuts) : undefined,
      customBeards: rawClient.custom_beards != null ? Number(rawClient.custom_beards) : undefined,
      customEyebrows: rawClient.custom_eyebrows != null ? Number(rawClient.custom_eyebrows) : undefined,
      createdAt: rawClient.created_at || new Date().toISOString(),
    };
  }

  return {
    client: {
      ...mappedClient,
      notes: null,
      planName: clientPlan?.name ?? null,
    },
    subscription,
    appointments: appointments.map((a) => ({
      ...a,
      notes: null,
    })),

    services,
    plans,
    occupancy,
    barbers,
  };
}

export async function exportFullBackup(actor: string): Promise<BackupPayload> {
  const snapshot = await loadSnapshot(true);
  const backup = {
    metadata: {
      version: 1,
      exportedAt: new Date().toISOString(),
      system: "Studio Senna",
      actor,
    },
    data: {
      clients: snapshot.clients,
      appointments: snapshot.appointments,
      services: snapshot.services,
      plans: snapshot.plans,
      products: snapshot.products,
      sales: snapshot.sales,
      expenses: snapshot.expenses,
      audit: snapshot.audit,
    },
  };
  await writeAudit(
    actor,
    "criar",
    "sessao",
    null,
    "Backup completo exportado.",
  );
  return backup as unknown as BackupPayload;
}

export async function importFullBackup(
  payload: BackupPayload,
  mode: "merge" | "replace",
  actor: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const db = admin();
    const data = payload?.data ?? (payload as unknown as BackupPayload["data"]);

    if (mode === "replace") {
      if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
        throw new DbError(
          "Restore em modo replace bloqueado por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)",
          403,
        );
      }
      // Chama a função RPC PostgreSQL que executa o replace (wipe + inserts)
      // dentro de uma única transação atômica
      const { error } = await db.rpc("restore_backup_replace", {
        backup_data: data,
      });
      if (error) fail(error, "Falha na transação RPC de restore");
    } else {
      // Modo Merge continua fazendo upserts um a um
      if (Array.isArray(data.plans) && data.plans.length > 0) {
        const rows = data.plans.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description || "",
          price: p.price,
          cuts_per_month: p.cutsPerMonth,
          benefits: p.benefits || [],
          active: p.active ?? true,
          custom_price: p.customPrice ?? false,
          start_date: p.startDate,
          end_date: p.endDate,
        }));
        await db.from("plans").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.services) && data.services.length > 0) {
        const rows = data.services.map((s) => ({
          id: s.id,
          name: s.name,
          price: s.price,
          duration_min: s.durationMin,
          active: s.active ?? true,
        }));
        await db.from("services").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.clients) && data.clients.length > 0) {
        const rows = data.clients.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          address: c.address || "",
          email: c.email || null,
          plan_id: c.planId || null,
          default_price: c.defaultPrice || 0,
          notes: c.notes || null,
          custom_cuts: c.customCuts,
          custom_beards: c.customBeards,
          custom_eyebrows: c.customEyebrows,
          plan_start_date: c.planStartDate,
          plan_end_date: c.planEndDate,
        }));
        await db.from("clients").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.products) && data.products.length > 0) {
        const rows = data.products.map((p) => ({
          id: p.id,
          name: p.name,
          cost_price: p.costPrice,
          sale_price: p.salePrice,
          stock: p.stock,
          min_stock: p.minStock || 0,
          active: p.active ?? true,
        }));
        await db.from("products").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.appointments) && data.appointments.length > 0) {
        const rows = data.appointments.map((a) => ({
          id: a.id,
          client_id: a.clientId,
          service_id: a.serviceId,
          date: a.date,
          time: a.time,
          price: a.price,
          list_price: a.listPrice ?? a.price,
          price_kind: a.priceKind ?? "avulso",
          status: a.status ?? "agendado",
          notes: a.notes || null,
        }));
        await db.from("appointments").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.sales) && data.sales.length > 0) {
        const rows = data.sales.map((s) => ({
          id: s.id,
          product_id: s.productId,
          quantity: s.quantity,
          unit_cost: s.unitCost || 0,
          unit_price: s.unitPrice,
          payment_method: "balcao",
        }));
        await db.from("sales").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.expenses) && data.expenses.length > 0) {
        const rows = data.expenses.map((e) => ({
          id: e.id,
          description: e.description,
          amount: e.amount,
          kind: e.kind,
          category: e.category,
          date: e.date,
          recurring: e.recurring || false,
        }));
        await db.from("expenses").upsert(rows, { onConflict: "id" });
      }
    }

    await writeAudit(
      actor,
      "criar",
      "sessao",
      null,
      `Backup restaurado no modo ${mode}.`,
    );
    return { ok: true, message: `Backup restaurado com sucesso (${mode}).` };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Falha ao restaurar backup.";
    return { ok: false, message };
  }
}

// ---------------------------------------------------------------------------
// Reset operacional (admin only)
// ---------------------------------------------------------------------------

export async function resetOperational(actor: string): Promise<void> {
  if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
    throw new DbError(
      "Operação destrutiva bloqueada por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)",
      403,
    );
  }
  const db = admin();
  await db.from("appointments").delete().neq("id", "impossible");
  await db.from("sales").delete().neq("id", "impossible");
  await db.from("expenses").delete().neq("id", "impossible");
  await db
    .from("clients")
    .update({ plan_id: null, plan_start_date: null, plan_end_date: null })
    .neq("id", "impossible");
  await writeAudit(
    actor,
    "excluir",
    "sessao",
    null,
    "Dados operacionais resetados.",
  );
}

export async function clearAuditOnly(actor: string): Promise<void> {
  if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
    throw new DbError(
      "Operação destrutiva bloqueada por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)",
      403,
    );
  }
  await admin().from("audit_log").delete().neq("id", "impossible");
  await writeAudit(actor, "excluir", "sessao", null, "Log de auditoria limpo.");
}

// ---------------------------------------------------------------------------
// Fechamentos de agenda
// ---------------------------------------------------------------------------
