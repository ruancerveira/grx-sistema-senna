"use client";

import { useEffect, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import type { Subscription, SubscriptionStatus } from "@/lib/types";

/**
 * Escuta em tempo real (Supabase postgres_changes) a tabela `subscriptions`
 * filtrada pelo tenant (barberId). Reflete no dashboard cada INSERT/UPDATE
 * disparado pelo webhook do Mercado Pago.
 */

interface SubscriptionRow {
  id: string;
  barber_id: string;
  plan_id: string;
  customer_email: string | null;
  mp_payer_id: string | null;
  mp_preapproval_id: string;
  status: SubscriptionStatus;
  amount: number | string;
  rejection_code: string | null;
  next_payment_date: string | null;
  charged_amount: number | string;
  charged_quantity: number | string;
  last_charged_date: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    barberId: row.barber_id,
    planId: row.plan_id,
    customerEmail: row.customer_email,
    mpPayerId: row.mp_payer_id,
    mpPreapprovalId: row.mp_preapproval_id,
    status: row.status,
    rejectionCode: row.rejection_code ?? null,
    amount: typeof row.amount === "string" ? Number(row.amount) : row.amount,
    nextPaymentDate: row.next_payment_date,
    chargedAmount:
      typeof row.charged_amount === "string" ? Number(row.charged_amount) : row.charged_amount,
    chargedQuantity:
      typeof row.charged_quantity === "string" ? Number(row.charged_quantity) : row.charged_quantity,
    lastChargedDate: row.last_charged_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isSubscriptionRow(value: unknown): value is SubscriptionRow {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "mp_preapproval_id" in value
  );
}

export interface RealtimeSubscriptionsResult {
  subscriptions: Subscription[];
  connected: boolean;
}

export function useRealtimeSubscriptions(barberId: string): RealtimeSubscriptionsResult {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [connected, setConnected] = useState<boolean>(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (supabase === null) {
      return;
    }

    let active = true;

    const applyChange = (payload: RealtimePostgresChangesPayload<SubscriptionRow>): void => {
      setSubscriptions((prev) => {
        if (payload.eventType === "DELETE") {
          const oldId = isSubscriptionRow(payload.old) ? payload.old.id : null;
          return oldId === null ? prev : prev.filter((s) => s.id !== oldId);
        }
        if (!isSubscriptionRow(payload.new)) {
          return prev;
        }
        const mapped = mapRow(payload.new);
        const exists = prev.some((s) => s.id === mapped.id);
        return exists ? prev.map((s) => (s.id === mapped.id ? mapped : s)) : [mapped, ...prev];
      });
    };

    const loadInitial = async (): Promise<void> => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("barber_id", barberId);
      if (!active || error || data === null) {
        return;
      }
      setSubscriptions((data as SubscriptionRow[]).map(mapRow));
    };

    void loadInitial();

    const channel = supabase
      .channel(`subscriptions:${barberId}`)
      .on<SubscriptionRow>(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "subscriptions",
          filter: `barber_id=eq.${barberId}`,
        },
        applyChange,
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
  }, [barberId]);

  return { subscriptions, connected };
}
