"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { playNotificationChime } from "@/lib/notifications/sound";
import {
  DEFAULT_PREFERENCES,
  type AppNotification,
  type NotificationPreferences,
  type RecipientType,
} from "@/lib/notifications/types";

const PREFS_STORAGE_KEY = "grx_notifications_preferences";

export interface RealtimeNotificationsResult {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  connected: boolean;
  preferences: NotificationPreferences;
  latestNotification: AppNotification | null;
  clearLatest: () => void;
  updatePreferences: (newPrefs: Partial<NotificationPreferences>) => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export function useRealtimeNotifications(
  recipientType: RecipientType,
  recipientId: string | null
): RealtimeNotificationsResult {
  const actualRecipientId = useMemo(() => {
    if (!recipientId || recipientType !== "client") return recipientId;
    let normalized = recipientId.replace(/\D/g, "");
    if (normalized.startsWith("55") && normalized.length >= 12) {
      normalized = normalized.slice(2);
    }
    return normalized;
  }, [recipientId, recipientType]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [connected, setConnected] = useState<boolean>(false);
  const [latestNotification, setLatestNotification] = useState<AppNotification | null>(null);

  const [preferences, setPreferences] = useState<NotificationPreferences>(() => {
    if (typeof window === "undefined") return DEFAULT_PREFERENCES;
    try {
      const stored = window.localStorage.getItem(PREFS_STORAGE_KEY);
      return stored ? { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) } : DEFAULT_PREFERENCES;
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });

  const updatePreferences = useCallback((newPrefs: Partial<NotificationPreferences>) => {
    setPreferences((prev) => {
      const updated = { ...prev, ...newPrefs };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore
        }
      }
      return updated;
    });
  }, []);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.read).length;
  }, [notifications]);

  // Carregamento inicial de notificações
  useEffect(() => {
    if (!actualRecipientId) {
      setLoading(false);
      return;
    }

    let active = true;
    async function loadNotifications() {
      try {
        const res = await fetch(`/api/notifications?type=${recipientType}&id=${encodeURIComponent(actualRecipientId!)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.notifications) {
          setNotifications(data.notifications);
        }
      } catch (err) {
        console.error("[useRealtimeNotifications] Erro ao carregar histórico:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNotifications();

    return () => {
      active = false;
    };
  }, [recipientType, actualRecipientId]);

  const soundEnabledRef = useRef(preferences.soundEnabled);
  soundEnabledRef.current = preferences.soundEnabled;

  // Conexão com Supabase Realtime
  useEffect(() => {
    if (!actualRecipientId) return;

    const supabase = getSupabase();
    if (!supabase) return;

    let active = true;

    const handlePayload = (payload: RealtimePostgresChangesPayload<any>) => {
      if (payload.eventType === "INSERT") {
        const row = payload.new;
        const isClientPhoneMatch =
          recipientType === "client" &&
          row.recipient_type === "client" &&
          Boolean(row.recipient_id) &&
          Boolean(actualRecipientId) &&
          (() => {
            const rClean = String(row.recipient_id).replace(/\D/g, "");
            const aClean = String(actualRecipientId).replace(/\D/g, "");
            return (
              rClean === aClean ||
              (rClean.length >= 8 && aClean.length >= 8 && rClean.slice(-8) === aClean.slice(-8))
            );
          })();

        const isManagerMatch =
          recipientType === "manager" &&
          (row.recipient_type === "manager" || row.recipient_type === "all") &&
          (row.recipient_id === actualRecipientId ||
            row.recipient_id === "all" ||
            row.recipient_id === "*");

        const matches =
          row.recipient_type === "all" ||
          row.recipient_id === "*" ||
          isManagerMatch ||
          (row.recipient_type === recipientType && (row.recipient_id === actualRecipientId || row.recipient_id === "all")) ||
          isClientPhoneMatch;

        if (!matches) return;

        const newNotif: AppNotification = {
          id: row.id,
          recipientType: row.recipient_type,
          recipientId: row.recipient_id,
          title: row.title,
          body: row.body,
          category: row.category,
          data: row.data || {},
          read: row.read,
          createdAt: row.created_at,
        };

        setNotifications((prev) => {
          if (prev.some((n) => n.id === newNotif.id)) return prev;
          return [newNotif, ...prev];
        });

        setLatestNotification(newNotif);

        // Feedback sonoro se habilitado
        if (soundEnabledRef.current) {
          playNotificationChime();
        }
      } else if (payload.eventType === "UPDATE") {
        const row = payload.new;
        setNotifications((prev) =>
          prev.map((n) => (n.id === row.id ? { ...n, read: row.read } : n))
        );
      }
    };

    const channelTopic = `notifs:${recipientType}:${actualRecipientId}:${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelTopic)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
        },
        handlePayload
      )
      .subscribe((status) => {
        if (active) {
          setConnected(status === "SUBSCRIBED");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [recipientType, actualRecipientId]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch (err) {
      console.error("[useRealtimeNotifications] Erro ao marcar como lida:", err);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    if (!actualRecipientId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true, recipientId: actualRecipientId, recipientType }),
      });
    } catch (err) {
      console.error("[useRealtimeNotifications] Erro ao marcar todas como lidas:", err);
    }
  }, [actualRecipientId, recipientType]);

  const clearLatest = useCallback(() => {
    setLatestNotification(null);
  }, []);

  return {
    notifications,
    unreadCount,
    loading,
    connected,
    preferences,
    latestNotification,
    clearLatest,
    updatePreferences,
    markAsRead,
    markAllAsRead,
  };
}
