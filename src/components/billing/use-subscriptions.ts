"use client";

import useSWR from "swr";
import type { Subscription } from "@/lib/types";
import { subscriptionsResponseSchema } from "@/lib/validation";

export const SUBSCRIPTIONS_ENDPOINT = "/api/staff/subscriptions";

const SWR_OPTIONS = {
  refreshInterval: 10_000,
  revalidateOnFocus: true,
} as const;

async function fetchStaffSubscriptions(url: string): Promise<Subscription[]> {
  const response = await fetch(url, { credentials: "include" });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = subscriptionsResponseSchema.safeParse(payload);
  if (!response.ok || !parsed.success) return [];
  return parsed.data.subscriptions;
}

/**
 * Hook compartilhado para carregar as assinaturas (recorrentistas) do
 * Mercado Pago. Usado pela aba Recorrentistas, pelo Financeiro e pela
 * Visão Geral — mesma fonte, nenhuma dupla contagem.
 */
export function useSubscriptions(): {
  subscriptions: Subscription[];
  isLoading: boolean;
  error: unknown;
} {
  const { data, error, isLoading } = useSWR(
    SUBSCRIPTIONS_ENDPOINT,
    fetchStaffSubscriptions,
    SWR_OPTIONS,
  );
  return { subscriptions: data ?? [], isLoading, error };
}