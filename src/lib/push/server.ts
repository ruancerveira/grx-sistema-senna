import "server-only";
import webpush from "web-push";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { NotificationCategory, RecipientType } from "@/lib/notifications/types";

let vapidConfigured = false;

const DEFAULT_VAPID_PUBLIC =
  "BGv6D5ulZxBBCt44aQYsIm7yW2nL-GhCuVwZagF9ZuA5nKds7rDTeBGtbW7oEwz0wmm5kCO1f8nsNGOEuDFP-Ts";
const DEFAULT_VAPID_PRIVATE =
  "DQMzvOC-h3lNYhxVwENPvDQZEIRg3TvdVAav_gXO3zg";
const DEFAULT_VAPID_SUBJECT = "mailto:contato@studiosenna.com.br";

function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC;
  const priv = process.env.VAPID_PRIVATE_KEY || DEFAULT_VAPID_PRIVATE;
  const subject = process.env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT;

  if (!pub || !priv) {
    console.warn("[Push] VAPID keys não configuradas. Defina NEXT_PUBLIC_VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY.");
    return false;
  }

  try {
    webpush.setVapidDetails(subject, pub, priv);
    vapidConfigured = true;
    return true;
  } catch (err) {
    console.error("[Push] Erro ao configurar VAPID:", err);
    return false;
  }
}

// Anti-spam in-memory rate-limiter: no max 1 disparo idêntico a cada 30 segundos
const recentDispatches = new Map<string, number>();

export interface DispatchNotificationParams {
  recipientType: RecipientType;
  recipientId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  url?: string;
  data?: Record<string, unknown>;
  priority?: "normal" | "high";
}

export async function createAndDispatchNotification(
  params: DispatchNotificationParams
): Promise<{ success: boolean; dispatchedCount: number }> {
  const db = getSupabaseAdmin();
  if (!db) {
    console.warn("[Notifications] Supabase Admin não configurado.");
    return { success: false, dispatchedCount: 0 };
  }

  let actualRecipientId = params.recipientId;
  if (params.recipientType === "client" && params.recipientId !== "*" && params.recipientId !== "all") {
    // Import from phone.ts. Wait, we need to import normalizePhone.
    actualRecipientId = params.recipientId.replace(/\D/g, "");
    if (actualRecipientId.startsWith("55") && actualRecipientId.length >= 12) {
      actualRecipientId = actualRecipientId.slice(2);
    }
  }

  // Chave de deduplicação para anti-spam (ignora para disparos de teste)
  const isTest = params.title.includes("Teste") || params.category === "system";
  const dedupeKey = `${params.recipientType}:${actualRecipientId}:${params.category}:${params.title}`;
  const now = Date.now();
  if (!isTest) {
    const lastTime = recentDispatches.get(dedupeKey);
    if (lastTime && now - lastTime < 30_000) {
      console.log("[Notifications] Anti-spam ativo: ignorando disparo duplicado recente para:", dedupeKey);
      return { success: true, dispatchedCount: 0 };
    }
    recentDispatches.set(dedupeKey, now);
  }

  // Limpeza de cache antigo do rate limiter
  if (recentDispatches.size > 200) {
    for (const [key, ts] of recentDispatches.entries()) {
      if (now - ts > 60_000) {
        recentDispatches.delete(key);
      }
    }
  }

  // 1. Gravar no banco de dados na tabela notifications (dispara Supabase Realtime)
  const notifInsert = await db.from("notifications").insert({
    recipient_type: params.recipientType,
    recipient_id: actualRecipientId,
    title: params.title,
    body: params.body,
    category: params.category,
    data: {
      ...(params.data ?? {}),
      url: params.url || "/",
    },
    read: false,
  });

  if (notifInsert.error) {
    console.error("[Notifications] Erro ao gravar notificação in-app:", notifInsert.error);
  }

  // 2. Buscar inscrições de Web Push no banco
  let query = db.from("push_subscriptions").select("*");
  if (params.recipientType !== "all") {
    query = query.eq("recipient_type", params.recipientType);
    if (actualRecipientId && actualRecipientId !== "*" && actualRecipientId !== "all") {
      if (params.recipientType === "client") {
        const candidateIds = [actualRecipientId];
        if (actualRecipientId.length === 10) {
          candidateIds.push(`${actualRecipientId.slice(0, 2)}9${actualRecipientId.slice(2)}`);
        } else if (actualRecipientId.length === 11 && actualRecipientId[2] === "9") {
          candidateIds.push(`${actualRecipientId.slice(0, 2)}${actualRecipientId.slice(3)}`);
        }
        query = query.in("recipient_id", candidateIds);
      } else {
        query = query.eq("recipient_id", actualRecipientId);
      }
    }
  }

  const { data: subscriptions, error: subsError } = await query;
  if (subsError || !subscriptions || subscriptions.length === 0) {
    return { success: true, dispatchedCount: 0 };
  }

  if (!ensureVapid()) {
    console.warn("[Push] Chaves VAPID não disponíveis para envio.");
    return { success: true, dispatchedCount: 0 };
  }

  const pushPayload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.url || "/",
    category: params.category,
    data: params.data,
  });

  let dispatchedCount = 0;
  const expiredEndpointIds: string[] = [];

  for (const sub of subscriptions) {
    try {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      await webpush.sendNotification(pushSubscription, pushPayload, {
        TTL: 60 * 60 * 24, // 24 horas
        urgency: params.priority === "high" ? "high" : "normal",
      });

      dispatchedCount++;
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        // Dispositivo expirou ou desinstalou o navegador/permissão revogada
        expiredEndpointIds.push(sub.id);
      } else {
        console.warn("[Push] Falha ao enviar para endpoint individual:", err);
      }
    }
  }

  // Auto-limpeza de endpoints obsoletos
  if (expiredEndpointIds.length > 0) {
    await db.from("push_subscriptions").delete().in("id", expiredEndpointIds);
  }

  return { success: true, dispatchedCount };
}
