"use client";

import type { RecipientType } from "@/lib/notifications/types";

const PUBLIC_VAPID_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
  "BGv6D5ulZxBBCt44aQYsIm7yW2nL-GhCuVwZagF9ZuA5nKds7rDTeBGtbW7oEwz0wmm5kCO1f8nsNGOEuDFP-Ts";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushNotificationSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function getPushPermissionState(): NotificationPermission {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }
  return Notification.permission;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushNotificationSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.error("[Push Client] Falha ao registrar Service Worker:", err);
    return null;
  }
}

export async function subscribeToPushNotifications(
  recipientType: RecipientType,
  recipientId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isPushNotificationSupported()) {
    return {
      success: false,
      error: "Seu navegador não suporta notificações Push. No iPhone, adicione à Tela de Início primeiro.",
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        success: false,
        error: "Permissão de notificação não foi concedida.",
      };
    }

    const reg = await registerServiceWorker();
    if (!reg) {
      return { success: false, error: "Não foi possível ativar o serviço de notificações." };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const convertedVapidKey = urlBase64ToUint8Array(PUBLIC_VAPID_KEY);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey as unknown as BufferSource,
      });
    }

    const rawSub = sub.toJSON();
    if (!rawSub.endpoint || !rawSub.keys?.p256dh || !rawSub.keys?.auth) {
      return { success: false, error: "Dados de subscrição inválidos." };
    }

    // Persiste no Supabase através da nossa API segura
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientType,
        recipientId,
        endpoint: rawSub.endpoint,
        keys: {
          p256dh: rawSub.keys.p256dh,
          auth: rawSub.keys.auth,
        },
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      }),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errJson.error || "Falha ao vincular seu dispositivo no sistema.",
      };
    }

    return { success: true };
  } catch (err) {
    console.error("[Push Client] Erro ao subscrever:", err);
    return {
      success: false,
      error: "Falha na conexão com o serviço de notificações do aparelho.",
    };
  }
}

export async function unsubscribeFromPushNotifications(): Promise<boolean> {
  if (!isPushNotificationSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return true;

    // Remove do servidor
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => null);

    return await sub.unsubscribe();
  } catch (err) {
    console.error("[Push Client] Erro ao desinscrever:", err);
    return false;
  }
}

export async function sendTestPushNotification(
  recipientType: RecipientType,
  recipientId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientType, recipientId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.error || "Falha ao enviar push de teste." };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: "Erro de conexão ao testar push." };
  }
}
