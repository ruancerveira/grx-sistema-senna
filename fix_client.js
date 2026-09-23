
const fs = require("fs");
let code = fs.readFileSync("src/lib/types.ts", "utf8");

const newInterface = `export interface Client {
  readonly id: ID;
  name: string;
  phone: string;
  address: string;
  email: string | null;
  planId: ID | null;
  planStatus?: "active" | "pending_card" | null;
  /** Valor padrão cobrado do cliente (ex.: corte avulso negociado) */
  defaultPrice: number;
  notes: string | null;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  planStartDate?: string | null;
  planEndDate?: string | null;
  cancelRequestedAt?: string | null;
  planCanceledAt?: string | null;
  paymentMethod?: string;
  feeAmount?: number;
  netPrice?: number;
  readonly createdAt: string;
}`;

// regex replace
const regex = /export interface Client \{[\s\S]*?readonly createdAt: string;\n\}/;
fs.writeFileSync("src/lib/types.ts", code.replace(regex, newInterface));

