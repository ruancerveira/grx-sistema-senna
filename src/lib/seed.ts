import { SERVICE_DURATION_MIN } from "@/lib/agenda/config";
import type { Plan, Service } from "@/lib/types";
import { nowISO } from "@/lib/utils";

/**
 * Catálogo operacional inicial: tabela de serviços e planos Senna.
 * Clientes, agenda, estoque, vendas, despesas e auditoria começam vazios.
 */

export const SEED_SERVICES: Service[] = [
  {
    id: "srv-corte",
    name: "Corte",
    price: 60,
    durationMin: SERVICE_DURATION_MIN.corte,
    active: true,
  },
  {
    id: "srv-corte-barba",
    name: "Corte + Barba",
    price: 100,
    durationMin: SERVICE_DURATION_MIN.corteBarba,
    active: true,
  },
  {
    id: "srv-corte-sobrancelha",
    name: "Corte + Sobrancelha",
    price: 80,
    durationMin: SERVICE_DURATION_MIN.corteSobrancelha,
    active: true,
  },
  {
    id: "srv-combo-full",
    name: "Corte + Sobrancelha + Barba",
    price: 120,
    durationMin: SERVICE_DURATION_MIN.corteSobrancelhaBarba,
    active: true,
  },
  {
    id: "srv-barba",
    name: "Barba",
    price: 50,
    durationMin: SERVICE_DURATION_MIN.barba,
    active: true,
  },
  {
    id: "srv-sobrancelha",
    name: "Sobrancelha",
    price: 20,
    durationMin: SERVICE_DURATION_MIN.sobrancelha,
    active: true,
  },
  {
    id: "srv-luzes",
    name: "Corte + Luzes/Platinado",
    price: 200,
    durationMin: SERVICE_DURATION_MIN.luzes,
    active: true,
  },
];

// ---------------------------------------------------------------------------
// Planos Senna — 3 linhas × 3 frequências (2x / 3x / 4x)
// Club = corte | Premium = corte + barba | Deluxe = corte + barba + sobrancelha
// ---------------------------------------------------------------------------
export const SEED_PLANS: Plan[] = [
  {
    id: "plan-corte-2x",
    name: "Senna Club — 2x",
    description: "2 cortes no mês. Economia vs. avulso (R$ 60 cada).",
    price: 80,
    cutsPerMonth: 2,
    benefits: [
      "2 cortes por mês",
      "Economia de R$ 40 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-corte-3x",
    name: "Senna Club — 3x",
    description: "3 cortes no mês. Ideal para quem mantém sempre alinhado.",
    price: 150,
    cutsPerMonth: 3,
    benefits: [
      "3 cortes por mês",
      "Economia de R$ 30 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-corte-4x",
    name: "Senna Club — 4x",
    description: "4 cortes no mês. Melhor custo por corte.",
    price: 170,
    cutsPerMonth: 4,
    benefits: [
      "4 cortes por mês",
      "Economia de R$ 70 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-corte-barba-2x",
    name: "Senna Premium — 2x",
    description: "2 combos de corte + barba no mês (avulso: R$ 100 cada).",
    price: 160,
    cutsPerMonth: 2,
    benefits: [
      "2 cortes + barba por mês",
      "Economia de R$ 40 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-corte-barba-3x",
    name: "Senna Premium — 3x",
    description: "3 combos de corte + barba no mês.",
    price: 230,
    cutsPerMonth: 3,
    benefits: [
      "3 cortes + barba por mês",
      "Economia de R$ 70 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-corte-barba-4x",
    name: "Senna Premium — 4x",
    description: "4 combos de corte + barba no mês. Barba sempre no ponto.",
    price: 340,
    cutsPerMonth: 4,
    benefits: [
      "4 cortes + barba por mês",
      "Economia de R$ 60 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-full-2x",
    name: "Senna Deluxe — 2x",
    description: "Corte + barba + sobrancelha, 2x no mês (avulso: R$ 120 cada).",
    price: 180,
    cutsPerMonth: 2,
    benefits: [
      "2 cortes + barba + sobrancelha por mês",
      "Economia de R$ 60 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-full-3x",
    name: "Senna Deluxe — 3x",
    description: "Corte + barba + sobrancelha, 3x no mês.",
    price: 250,
    cutsPerMonth: 3,
    benefits: [
      "3 cortes + barba + sobrancelha por mês",
      "Economia de R$ 110 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-full-4x",
    name: "Senna Deluxe — 4x",
    description: "Corte + barba + sobrancelha, 4x no mês. Tratamento VIP completo.",
    price: 380,
    cutsPerMonth: 4,
    benefits: [
      "4 cortes + barba + sobrancelha por mês",
      "Economia de R$ 100 vs. avulso",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: false,
    createdAt: nowISO(),
  },
  {
    id: "plan-919b92d9-b6e4-43dc-bf21-319e14a72c4e",
    name: "Personalizado",
    description: "Monte seu plano sob medida escolhendo a quantidade de cortes, barbas e sobrancelhas.",
    price: 0,
    cutsPerMonth: null,
    benefits: [
      "Frequência e serviços sob medida",
      "Agendamentos inclusos a R$ 0,00",
      "Agendamento prioritário",
      "10% de desconto no Senna shop",
    ],
    active: true,
    customPrice: true,
    createdAt: nowISO(),
  },
];