import type { SubscriptionStatus } from "@/lib/types";

export function mapMercadoPagoStatus(status: string | undefined): SubscriptionStatus {
  switch (status) {
    case "authorized":
      return "active";
    case "pending":
      return "incomplete";
    case "paused":
      return "past_due";
    case "cancelled":
      return "canceled";
    default:
      return "incomplete";
  }
}

export function asMoneyAmount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}
