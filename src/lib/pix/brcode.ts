import "server-only";
import QRCode from "qrcode";
import type { Plan } from "@/lib/types";

export interface BarberPixSettings {
  readonly barberId: string;
  readonly key: string;
  readonly name: string;
  readonly city: string;
  readonly bank?: string;
  readonly agency?: string;
  readonly account?: string;
}

export const BARBER_PIX_REGISTRY: Record<string, BarberPixSettings> = {
  "barber-2": {
    barberId: "barber-2",
    key: "willsenna7@icloud.com",
    name: "WILLIAMS R S MARQUES",
    city: "BRASILIA",
    bank: "Mercado Pago",
    agency: "0001",
    account: "6980946826-3",
  },
};

export function getBarberPixSettings(barberId: string): BarberPixSettings | null {
  return BARBER_PIX_REGISTRY[barberId] ?? null;
}

function formatEMV(id: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16Ccitt(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function cleanAscii(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .toUpperCase();
}

export function generatePixCopiaECola(params: {
  key: string;
  name: string;
  city: string;
  amount: number;
  txid?: string;
}): string {
  const cleanKey = params.key.trim();
  const cleanName = cleanAscii(params.name).slice(0, 25);
  const cleanCity = cleanAscii(params.city).slice(0, 15) || "BRASILIA";
  const amountStr = params.amount.toFixed(2);
  const cleanTxid = (params.txid || "***").replace(/[^a-zA-Z0-9]/g, "").slice(0, 25);

  let payload = "";
  // 00 - Payload Format Indicator
  payload += formatEMV("00", "01");
  // 26 - Merchant Account Information (Pix)
  const gui = formatEMV("00", "br.gov.bcb.pix");
  const keyField = formatEMV("01", cleanKey);
  payload += formatEMV("26", `${gui}${keyField}`);
  // 52 - Merchant Category Code
  payload += formatEMV("52", "0000");
  // 53 - Transaction Currency (986 = BRL)
  payload += formatEMV("53", "986");
  // 54 - Transaction Amount
  payload += formatEMV("54", amountStr);
  // 58 - Country Code
  payload += formatEMV("58", "BR");
  // 59 - Merchant Name
  payload += formatEMV("59", cleanName);
  // 60 - Merchant City
  payload += formatEMV("60", cleanCity);
  // 62 - Additional Data Field Template (txid)
  const txidField = formatEMV("05", cleanTxid);
  payload += formatEMV("62", txidField);
  // 63 - CRC16
  payload += "6304";
  const crc = crc16Ccitt(payload);
  return `${payload}${crc}`;
}

export interface CreatedDirectPixPayment {
  readonly paymentId: string;
  readonly qrCode: string;
  readonly qrCodeBase64: string;
  readonly ticketUrl: string | null;
  readonly expirationDate: string | null;
  readonly amount: number;
  readonly status: string;
  readonly receiverInfo?: {
    readonly name: string;
    readonly key: string;
    readonly bank?: string;
  };
}

export async function generateBarberDirectPix(input: {
  plan: Plan;
  customerName: string;
  customerEmail: string;
  customerCpf: string;
  customerPhone?: string;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  barberSettings: BarberPixSettings;
}): Promise<CreatedDirectPixPayment> {
  const amount = Math.round(input.plan.price * 100) / 100;
  const paymentId = `direct_pix_${Date.now()}`;
  const txid = `SENNA${Date.now().toString(36).toUpperCase()}`;

  const copiaECola = generatePixCopiaECola({
    key: input.barberSettings.key,
    name: input.barberSettings.name,
    city: input.barberSettings.city,
    amount,
    txid,
  });

  const dataUrl = await QRCode.toDataURL(copiaECola, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 256,
  });

  const qrCodeBase64 = dataUrl.replace(/^data:image\/png;base64,/, "");

  return {
    paymentId,
    qrCode: copiaECola,
    qrCodeBase64,
    ticketUrl: null,
    expirationDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    amount,
    status: "pending",
    receiverInfo: {
      name: "Williams Roberto Sena Marques",
      key: input.barberSettings.key,
      bank: input.barberSettings.bank,
    },
  };
}
