import type { PriceKind } from "@/lib/types";
import { PRICE_KINDS } from "@/lib/types";

/**
 * Classifica o valor cobrado em relação à tabela do serviço.
 * Cortesia = R$ 0. Desconto = cobrado abaixo da tabela. Caso contrário, tabela
 * (inclui cobrança igual ou acima do catálogo).
 */
export function resolvePriceKind(listPrice: number, charged: number): PriceKind {
  if (charged <= 0) return "cortesia";
  if (charged < listPrice) return "desconto";
  return "tabela";
}

export function isPriceKind(value: unknown): value is PriceKind {
  return typeof value === "string" && PRICE_KINDS.some((kind) => kind === value);
}

/** Snapshot de tabela: na criação, ou quando o serviço do agendamento muda. */
export function snapshotListPrice(
  existingListPrice: number | undefined,
  existingServiceId: string | undefined,
  nextServiceId: string,
  catalogPrice: number,
): number {
  if (existingListPrice === undefined || existingServiceId !== nextServiceId) {
    return catalogPrice;
  }
  return existingListPrice;
}
