import { z } from "zod";

const webhookBodySchema = z.object({
  type: z.string().optional(),
  topic: z.string().optional(),
  action: z.string().optional(),
  data: z
    .object({
      id: z.union([z.string(), z.number()]).transform((value) => String(value)),
    })
    .optional(),
});

export interface MercadoPagoNotification {
  readonly topic: string;
  readonly dataId: string;
}

export function parseWebhookBody(raw: string): z.infer<typeof webhookBodySchema> | null {
  if (raw.trim().length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = webhookBodySchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function resolveNotification(
  url: URL,
  body: z.infer<typeof webhookBodySchema> | null,
): MercadoPagoNotification | null {
  const queryId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
  const bodyId = body?.data?.id;
  const dataId = queryId ?? bodyId ?? "";
  const topic =
    url.searchParams.get("type") ??
    url.searchParams.get("topic") ??
    body?.type ??
    body?.topic ??
    "";
  if (dataId.length === 0 || topic.length === 0) {
    return null;
  }
  return { topic, dataId };
}
