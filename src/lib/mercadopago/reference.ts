const REF_PREFIX = "senna";
const PIX_PREFIX = "senna_pix";

export function encodeSubscriptionRef(
  barberId: string,
  planId: string,
  customCuts = 0,
  customBeards = 0,
  customEyebrows = 0,
): string {
  if (customCuts > 0 || customBeards > 0 || customEyebrows > 0) {
    return `${REF_PREFIX}|${barberId}|${planId}|${customCuts}_${customBeards}_${customEyebrows}`;
  }
  return `${REF_PREFIX}|${barberId}|${planId}`;
}

export function decodeSubscriptionRef(
  raw: string | number | null | undefined,
): { barberId: string; planId: string; customCuts: number; customBeards: number; customEyebrows: number } | null {
  if (raw === null || raw === undefined) return null;
  const value = String(raw);
  const parts = value.split("|");
  if ((parts.length !== 3 && parts.length !== 4) || parts[0] !== REF_PREFIX) return null;
  const barberId = parts[1] ?? "";
  const planId = parts[2] ?? "";
  if (barberId.length === 0 || planId.length === 0) return null;

  let customCuts = 0;
  let customBeards = 0;
  let customEyebrows = 0;
  if (parts.length === 4 && parts[3]) {
    const [c, b, e] = parts[3].split("_").map(Number);
    customCuts = Number.isFinite(c) ? c : 0;
    customBeards = Number.isFinite(b) ? b : 0;
    customEyebrows = Number.isFinite(e) ? e : 0;
  }

  return { barberId, planId, customCuts, customBeards, customEyebrows };
}

export function encodePixRef(
  barberId: string,
  planId: string,
  customerEmail: string,
  customCuts = 0,
  customBeards = 0,
  customEyebrows = 0,
): string {
  if (customCuts > 0 || customBeards > 0 || customEyebrows > 0) {
    return `${PIX_PREFIX}|${barberId}|${planId}|${customerEmail}|${customCuts}_${customBeards}_${customEyebrows}`;
  }
  return `${PIX_PREFIX}|${barberId}|${planId}|${customerEmail}`;
}

export function decodePixRef(
  raw: string | number | null | undefined,
): {
  barberId: string;
  planId: string;
  customerEmail: string;
  customCuts: number;
  customBeards: number;
  customEyebrows: number;
} | null {
  if (raw === null || raw === undefined) return null;
  const value = String(raw);
  const parts = value.split("|");
  if (parts.length < 4 || parts[0] !== PIX_PREFIX) return null;
  const barberId = parts[1] ?? "";
  const planId = parts[2] ?? "";
  if (barberId.length === 0 || planId.length === 0) return null;

  let customerEmail = parts[3] ?? "";
  let customCuts = 0;
  let customBeards = 0;
  let customEyebrows = 0;

  if (parts.length >= 5) {
    const countsPart = parts[parts.length - 1];
    if (countsPart.includes("_")) {
      const [c, b, e] = countsPart.split("_").map(Number);
      customCuts = Number.isFinite(c) ? c : 0;
      customBeards = Number.isFinite(b) ? b : 0;
      customEyebrows = Number.isFinite(e) ? e : 0;
      customerEmail = parts.slice(3, -1).join("|");
    } else {
      customerEmail = parts.slice(3).join("|");
    }
  }

  return { barberId, planId, customerEmail, customCuts, customBeards, customEyebrows };
}
