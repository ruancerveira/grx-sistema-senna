"use client";

import type { ReactNode } from "react";
import useSWR from "swr";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useBarberStore } from "@/lib/store";
import { SUBSCRIPTION_STATUS_LABEL, type Subscription } from "@/lib/types";
import { subscriptionsResponseSchema } from "@/lib/validation";
import { formatBRL } from "@/lib/utils";

const STATUS_TONE = {
  active: "success",
  trialing: "info",
  past_due: "warning",
  canceled: "danger",
  incomplete: "neutral",
  unpaid: "danger",
} as const;

async function fetchStaffSubscriptions(url: string): Promise<Subscription[]> {
  const response = await fetch(url, { credentials: "include" });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = subscriptionsResponseSchema.safeParse(payload);
  if (!response.ok || !parsed.success) return [];
  return parsed.data.subscriptions;
}

export function SubscriptionsLive(): ReactNode {
  const plans = useBarberStore((state) => state.plans);
  const { data, isLoading } = useSWR("/api/staff/subscriptions", fetchStaffSubscriptions, {
    refreshInterval: 10_000,
    revalidateOnFocus: true,
  });
  const subscriptions = data ?? [];

  function planName(planId: string): string {
    return plans.find((plan) => plan.id === planId)?.name ?? planId;
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Cobranças Online de Assinaturas</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Atualiza sozinho quando o pagamento é autorizado ou falha.
          </p>
        </div>
        <Badge tone={isLoading ? "neutral" : "success"}>
          {isLoading ? "Carregando" : "Ao vivo"}
        </Badge>
      </div>
      {subscriptions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-zinc-500">
          Nenhuma assinatura recebida ainda. Envie o link público ou cobre um cliente cadastrado.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-white/5">
          {subscriptions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{planName(item.planId)}</p>
                <p className="truncate text-xs text-zinc-500">
                  {item.customerEmail ?? "Sem e-mail"} · {formatBRL(item.amount)}/mês
                </p>
              </div>
              <Badge tone={STATUS_TONE[item.status]}>{SUBSCRIPTION_STATUS_LABEL[item.status]}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
