# ==============================================================================
# SISTEMA COMPLETO DE AGENDAMENTOS E PRESTAÇÃO DE CONTAS DE SERVIÇOS
# BLUEPRINT ARQUITETURAL, CÓDIGO FONTE CONSOLIDADO E MANUAL DE ENGENHARIA (GRX TECH)
# ==============================================================================
# Stack: Next.js 16 (App Router) | React 19 | TypeScript Estrito | Tailwind CSS v4
#        Supabase (PostgreSQL 16) | Framer Motion | Zod 4 | Lucide React
# ==============================================================================

Este arquivo único contém a totalidade da especificação, modelagem de dados relacional (SQL DDL),
regras de Row Level Security (RLS), transações atômicas PL/pgSQL, tipagens TypeScript estritas,
schemas Zod 4, motores matemáticos de alocação de tempo e prestação de contas, repositório de dados,
pipeline HTTP defensivo e o Design System completo.

---

## ÍNDICE DO ARQUIVO CONSOLIDADO
1. ARQUITETURA E FLUXO DO SISTEMA
2. ESQUEMA DE BANCO DE DADOS POSTGRESQL / SUPABASE (DDL + RLS + RPCs)
3. TIPAGEM DE DOMÍNIO TYPESCRIPT ESTRITO (`src/lib/types.ts`)
4. SCHEMAS DE VALIDAÇÃO ZOD 4 (`src/lib/validation.ts`)
5. MOTOR DE AGENDAMENTO E ALOCAÇÃO DE SLOTS (`src/lib/agenda/occupancy.ts`)
6. MOTOR FINANCEIRO DE PRESTAÇÃO DE CONTAS E REPASSES (`src/lib/finance.ts`)
7. PIPELINE HTTP, SEGURANÇA E RATE LIMITING (`src/lib/api/http.ts`)
8. REPOSITÓRIO SERVER-SIDE E TRANSAÇÕES (`src/lib/db/repo.ts`)
9. ROTA CONSOLIDADA DE MUTAÇÃO (`src/app/api/staff/mutate/route.ts`)
10. DESIGN SYSTEM HIGH-TECH COMPONENTES UI (Tailwind v4 + Framer Motion)
11. GUIA DE AMBIENTE (.env.local) E INICIALIZAÇÃO

---

# 1. ARQUITETURA E FLUXO DO SISTEMA

O sistema foi arquitetado para atender operações de serviços em que o agendamento precisa ser
automaticamente convertido em uma prestação de contas transparente, auditada e lucrativa:

1. **Agendamento / Ordem de Serviço:**
   - O cliente ou atendente solicita o serviço (com ou sem técnico/prestador associado).
   - O motor de slots verifica conflitos de horário em tempo real considerando a duração do serviço.
   - O agendamento é registrado com preço de tabela, desconto ou coberto por plano/contrato mensal.

2. **Execução e Aplicação de Insumos/Materiais:**
   - Durante ou após o serviço, são vinculados materiais e insumos utilizados.
   - A dedução no estoque ocorre via RPC Postgres com lock pessimista (`SELECT FOR UPDATE`),
     evitando inconsistências de estoque negativo.

3. **Prestação de Contas (Settlement) e Fechamento:**
   - O sistema consolida:
     * Receita Bruta do Serviço + Insumos Faturados ao Cliente.
     * Custo Real dos Insumos Aplicados.
     * Despesas de Deslocamento / Reembolsos comprovados.
     * Repasse do Profissional (Comissão configurada por % + reembolsos).
     * Margem Líquida da Empresa (Lucro Líquido Real).
   - A prestação de contas é submetida, auditada e aprovada pelo gestor.
   - O agendamento tem seu status promovido para `concluido` e a auditoria imutável registra o fechamento.

---

# 2. ESQUEMA DE BANCO DE DADOS POSTGRESQL / SUPABASE

Execute o bloco abaixo diretamente no SQL Editor do Supabase:

```sql
-- Habilita extensão criptográfica
create extension if not exists "pgcrypto";

-- ============================================================================
-- ENUMS (Máquinas de Estado e Classificações)
-- ============================================================================
create type appointment_status as enum (
  'pendente',
  'confirmado',
  'em_execucao',
  'concluido',
  'cancelado'
);

create type billing_kind as enum (
  'tabela',
  'desconto',
  'cortesia',
  'coberto_plano',
  'orcamento_personalizado'
);

create type expense_kind as enum (
  'fixa',
  'operacional_direta',
  'deslocamento',
  'insumos',
  'imposto_taxa'
);

create type payment_method as enum (
  'pix',
  'cartao_credito',
  'cartao_debito',
  'dinheiro',
  'boleto',
  'faturado'
);

create type settlement_status as enum (
  'aberta',
  'em_analise',
  'aprovada',
  'paga',
  'glosada'
);

create type audit_action as enum (
  'criar',
  'editar',
  'excluir',
  'baixar_estoque',
  'aprovar_prestacao',
  'liquidar_repasse',
  'login',
  'logout'
);

-- ============================================================================
-- TABELAS PRINCIPAIS
-- ============================================================================

-- 1. Prestadores de Serviço / Técnicos / Profissionais
create table public.providers (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  name text not null,
  document text,
  phone text not null,
  email text,
  specialty text not null default 'Geral',
  commission_percentage numeric(5, 2) not null default 0.00 check (commission_percentage >= 0 and commission_percentage <= 100),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_providers_tenant on public.providers (tenant_id);
create index idx_providers_active on public.providers (active);

-- 2. Planos e Contratos Mensais Recorrentes
create table public.plans (
  id text primary key,
  tenant_id text not null default 'grx-default',
  name text not null,
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  services_included_per_month integer check (services_included_per_month is null or services_included_per_month > 0),
  benefits text[] not null default '{}',
  custom_price boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_plans_tenant on public.plans (tenant_id);

-- 3. Clientes e Empresas Tomadoras de Serviço
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  name text not null,
  phone text not null,
  email text,
  address text not null default '',
  document text,
  plan_id text references public.plans (id) on delete set null,
  default_price numeric(10, 2) not null default 0 check (default_price >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create index idx_clients_tenant on public.clients (tenant_id);
create index idx_clients_phone on public.clients (phone);
create index idx_clients_name on public.clients (name);

-- 4. Catálogo de Serviços
create table public.services (
  id text primary key,
  tenant_id text not null default 'grx-default',
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  duration_min integer not null check (duration_min > 0),
  base_cost numeric(10, 2) not null default 0.00 check (base_cost >= 0),
  default_commission_pct numeric(5, 2) not null default 0.00 check (default_commission_pct >= 0 and default_commission_pct <= 100),
  active boolean not null default true
);

create index idx_services_tenant on public.services (tenant_id);

-- 5. Insumos e Materiais de Apoio com Controle de Estoque
create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  name text not null,
  unit text not null default 'un',
  cost_price numeric(10, 2) not null check (cost_price >= 0),
  billing_price numeric(10, 2) not null check (billing_price >= 0),
  stock numeric(10, 2) not null default 0 check (stock >= 0),
  min_stock numeric(10, 2) not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint billing_gte_cost check (billing_price >= cost_price)
);

create index idx_supplies_tenant on public.supplies (tenant_id);

-- 6. Agendamentos / Ordens de Serviço (Appointments)
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  client_id uuid not null references public.clients (id) on delete restrict,
  provider_id uuid references public.providers (id) on delete set null,
  service_id text not null references public.services (id) on delete restrict,
  date date not null,
  time time not null,
  duration_min integer not null default 30 check (duration_min > 0),
  price numeric(10, 2) not null check (price >= 0),
  list_price numeric(10, 2) not null check (list_price >= 0),
  billing_kind billing_kind not null default 'tabela',
  status appointment_status not null default 'pendente',
  payment_method payment_method,
  notes text,
  created_at timestamptz not null default now()
);

create index idx_appointments_tenant on public.appointments (tenant_id);
create index idx_appointments_date_time on public.appointments (date, time);
create index idx_appointments_client on public.appointments (client_id);
create index idx_appointments_provider on public.appointments (provider_id);
create index idx_appointments_status on public.appointments (status);

-- Impede colisão do mesmo prestador no mesmo dia/horário exato
create unique index idx_appointments_provider_slot on public.appointments (provider_id, date, time)
  where status <> 'cancelado' and provider_id is not null;

-- 7. Insumos Consumidos em cada Agendamento
create table public.appointment_supplies (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  supply_id uuid not null references public.supplies (id) on delete restrict,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  unit_billed numeric(10, 2) not null check (unit_billed >= 0),
  applied_at timestamptz not null default now()
);

create index idx_appt_supplies_appt on public.appointment_supplies (appointment_id);

-- 8. Prestação de Contas Consolidada (Settlements)
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  appointment_id uuid unique references public.appointments (id) on delete cascade,
  provider_id uuid references public.providers (id) on delete set null,
  gross_service_amount numeric(10, 2) not null check (gross_service_amount >= 0),
  supplies_cost numeric(10, 2) not null default 0 check (supplies_cost >= 0),
  supplies_billed numeric(10, 2) not null default 0 check (supplies_billed >= 0),
  travel_expenses numeric(10, 2) not null default 0 check (travel_expenses >= 0),
  other_deductions numeric(10, 2) not null default 0 check (other_deductions >= 0),
  commission_amount numeric(10, 2) not null default 0 check (commission_amount >= 0),
  provider_payout numeric(10, 2) not null default 0 check (provider_payout >= 0),
  company_net_margin numeric(10, 2) not null,
  status settlement_status not null default 'aberta',
  approved_by text,
  approved_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index idx_settlements_tenant on public.settlements (tenant_id);
create index idx_settlements_status on public.settlements (status);
create index idx_settlements_provider on public.settlements (provider_id);

-- 9. Despesas Operacionais (Fixas e Variáveis)
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  kind expense_kind not null,
  category text not null default 'Geral',
  date date not null,
  recurring boolean not null default false,
  paid_at timestamptz,
  receipt_url text,
  created_at timestamptz not null default now()
);

create index idx_expenses_tenant on public.expenses (tenant_id);
create index idx_expenses_date on public.expenses (date);
create index idx_expenses_kind on public.expenses (kind);

-- 10. Trilha de Auditoria Imutável (Audit Trail)
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'grx-default',
  actor text not null,
  action audit_action not null,
  entity text not null,
  entity_id text,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index idx_audit_tenant_created on public.audit_log (tenant_id, created_at desc);

-- ============================================================================
-- RPC TRANSACIONAL: BAIXA ATÔMICA DE INSUMOS COM LOCK PESSIMISTA
-- ============================================================================
create or replace function public.apply_supply_to_service(
  p_appointment_id uuid,
  p_supply_id uuid,
  p_quantity numeric,
  p_actor text
)
returns public.appointment_supplies
language plpgsql
security definer
set search_path = public
as $$
declare
  v_supply public.supplies%rowtype;
  v_record public.appointment_supplies%rowtype;
  v_tenant text;
begin
  if p_quantity <= 0 then
    raise exception 'A quantidade de insumo deve ser estritamente positiva.';
  end if;

  -- Lock pessimista na linha do insumo para impedir race condition
  select * into v_supply
  from public.supplies
  where id = p_supply_id
  for update;

  if not found then
    raise exception 'Insumo ou material não localizado no catálogo.';
  end if;

  if v_supply.stock < p_quantity then
    raise exception 'Estoque insuficiente para o insumo "%". Disponível: %, Solicitado: %',
      v_supply.name, v_supply.stock, p_quantity;
  end if;

  select tenant_id into v_tenant from public.appointments where id = p_appointment_id;

  -- Baixa de estoque segura
  update public.supplies
  set stock = stock - p_quantity
  where id = p_supply_id;

  -- Registro de insumo alocado à OS
  insert into public.appointment_supplies (
    tenant_id,
    appointment_id,
    supply_id,
    quantity,
    unit_cost,
    unit_billed
  )
  values (
    coalesce(v_tenant, v_supply.tenant_id),
    p_appointment_id,
    p_supply_id,
    p_quantity,
    v_supply.cost_price,
    v_supply.billing_price
  )
  returning * into v_record;

  -- Registro de auditoria
  insert into public.audit_log (tenant_id, actor, action, entity, entity_id, details)
  values (
    v_record.tenant_id,
    p_actor,
    'baixar_estoque',
    'insumo_servico',
    v_record.id::text,
    format('Alocado %s x %s (%s) para a OS %s', p_quantity, v_supply.name, v_supply.unit, p_appointment_id)
  );

  return v_record;
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (MULTI-TENANT ENFORCEMENT)
-- ============================================================================
alter table public.providers enable row level security;
alter table public.plans enable row level security;
alter table public.clients enable row level security;
alter table public.services enable row level security;
alter table public.supplies enable row level security;
alter table public.appointments enable row level security;
alter table public.settlements enable row level security;
alter table public.appointment_supplies enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_log enable row level security;

create policy "tenant_all_providers" on public.providers
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "tenant_all_clients" on public.clients
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "tenant_all_services" on public.services
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "anon_read_active_services" on public.services
  for select to anon
  using (active = true);

create policy "tenant_all_appointments" on public.appointments
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "tenant_all_settlements" on public.settlements
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "tenant_all_supplies" on public.supplies
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));

create policy "tenant_all_expenses" on public.expenses
  for all to authenticated
  using (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'))
  with check (tenant_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'grx-default'));
```

---

# 3. TIPAGEM DE DOMÍNIO TYPESCRIPT ESTRITO (`src/lib/types.ts`)

```typescript
export type ID = string;

export type UserRole = "admin" | "gerente" | "prestador" | "auditor";

export interface SessionUser {
  readonly id: ID;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
  readonly tenantId: string;
}

export type AppointmentStatus =
  | "pendente"
  | "confirmado"
  | "em_execucao"
  | "concluido"
  | "cancelado";

export type BillingKind =
  | "tabela"
  | "desconto"
  | "cortesia"
  | "coberto_plano"
  | "orcamento_personalizado";

export type ExpenseKind =
  | "fixa"
  | "operacional_direta"
  | "deslocamento"
  | "insumos"
  | "imposto_taxa";

export type PaymentMethod =
  | "pix"
  | "cartao_credito"
  | "cartao_debito"
  | "dinheiro"
  | "boleto"
  | "faturado";

export type SettlementStatus =
  | "aberta"
  | "em_analise"
  | "aprovada"
  | "paga"
  | "glosada";

export interface Provider {
  readonly id: ID;
  readonly tenantId: string;
  name: string;
  document: string | null;
  phone: string;
  email: string | null;
  specialty: string;
  commissionPercentage: number;
  active: boolean;
  readonly createdAt: string;
}

export interface Client {
  readonly id: ID;
  readonly tenantId: string;
  name: string;
  phone: string;
  email: string | null;
  address: string;
  document: string | null;
  planId: ID | null;
  defaultPrice: number;
  notes: string | null;
  readonly createdAt: string;
}

export interface Plan {
  readonly id: ID;
  readonly tenantId: string;
  name: string;
  description: string;
  price: number;
  servicesIncludedPerMonth: number | null;
  benefits: string[];
  customPrice: boolean;
  active: boolean;
  readonly createdAt: string;
}

export interface Service {
  readonly id: ID;
  readonly tenantId: string;
  name: string;
  price: number;
  durationMin: number;
  baseCost: number;
  defaultCommissionPct: number;
  active: boolean;
}

export interface Supply {
  readonly id: ID;
  readonly tenantId: string;
  name: string;
  unit: string;
  costPrice: number;
  billingPrice: number;
  stock: number;
  minStock: number;
  active: boolean;
  readonly createdAt: string;
}

export interface Appointment {
  readonly id: ID;
  readonly tenantId: string;
  clientId: ID;
  providerId: ID | null;
  serviceId: ID;
  date: string;
  time: string;
  durationMin: number;
  price: number;
  listPrice: number;
  billingKind: BillingKind;
  status: AppointmentStatus;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  readonly createdAt: string;
}

export interface AppointmentSupply {
  readonly id: ID;
  readonly tenantId: string;
  appointmentId: ID;
  supplyId: ID;
  quantity: number;
  unitCost: number;
  unitBilled: number;
  readonly appliedAt: string;
}

export interface Settlement {
  readonly id: ID;
  readonly tenantId: string;
  appointmentId: ID;
  providerId: ID | null;
  grossServiceAmount: number;
  suppliesCost: number;
  suppliesBilled: number;
  travelExpenses: number;
  otherDeductions: number;
  commissionAmount: number;
  providerPayout: number;
  companyNetMargin: number;
  status: SettlementStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  notes: string | null;
  readonly createdAt: string;
}

export interface Expense {
  readonly id: ID;
  readonly tenantId: string;
  description: string;
  amount: number;
  kind: ExpenseKind;
  category: string;
  date: string;
  recurring: boolean;
  paidAt: string | null;
  receiptUrl: string | null;
  readonly createdAt: string;
}

export type AuditAction =
  | "criar"
  | "editar"
  | "excluir"
  | "baixar_estoque"
  | "aprovar_prestacao"
  | "liquidar_repasse"
  | "login"
  | "logout";

export interface AuditEntry {
  readonly id: ID;
  readonly tenantId: string;
  readonly actor: string;
  readonly action: AuditAction;
  readonly entity: string;
  readonly entityId: ID | null;
  readonly details: string;
  readonly timestamp: string;
}

export type Result<T, E = string> =
  | { ok: true; data: T }
  | { ok: false; error: E };

export type StoreResult = { ok: true } | { ok: false; error: string };
```

---

# 4. SCHEMAS DE VALIDAÇÃO ZOD 4 (`src/lib/validation.ts`)

```typescript
import { z } from "zod";

const money = z
  .number({ message: "Informe um valor numérico válido" })
  .min(0, "O valor não pode ser negativo")
  .max(10_000_000, "Valor acima do limite operacional");

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve seguir o formato YYYY-MM-DD");

const hourMinute = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário deve seguir o formato HH:mm");

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Nome precisa de ao menos 2 caracteres").max(120),
  phone: z.string().trim().min(8, "Telefone ou WhatsApp inválido").max(20),
  email: z.string().trim().email("E-mail inválido").nullable().default(null),
  address: z.string().trim().max(250).default(""),
  document: z.string().trim().max(30).nullable().default(null),
  planId: z.string().nullable().default(null),
  defaultPrice: money.default(0),
  notes: z.string().trim().max(500).nullable().default(null),
});

export const providerSchema = z.object({
  name: z.string().trim().min(2, "Nome do profissional é obrigatório").max(120),
  document: z.string().trim().max(30).nullable().default(null),
  phone: z.string().trim().min(8, "Telefone inválido").max(20),
  email: z.string().trim().email("E-mail inválido").nullable().default(null),
  specialty: z.string().trim().min(2, "Especialidade é obrigatória").max(80),
  commissionPercentage: z.number().min(0).max(100, "Comissão deve ser de 0% a 100%"),
  active: z.boolean().default(true),
});

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Nome do serviço é obrigatório").max(100),
  price: money.refine((v) => v > 0, "Preço deve ser maior que zero"),
  durationMin: z.number().int().min(15).max(720).refine((v) => v % 15 === 0, "Múltiplos de 15 min"),
  baseCost: money.default(0),
  defaultCommissionPct: z.number().min(0).max(100).default(0),
  active: z.boolean().default(true),
});

export const supplySchema = z.object({
  name: z.string().trim().min(2, "Nome do insumo obrigatório").max(120),
  unit: z.string().trim().min(1).max(10).default("un"),
  costPrice: money,
  billingPrice: money,
  stock: z.number().min(0, "Estoque não pode ser negativo"),
  minStock: z.number().min(0, "Estoque mínimo não pode ser negativo"),
  active: z.boolean().default(true),
}).refine((data) => data.billingPrice >= data.costPrice, {
  message: "O preço faturado não pode ser menor que o custo",
  path: ["billingPrice"],
});

export const appointmentSchema = z.object({
  clientId: z.string().uuid("Cliente inválido"),
  providerId: z.string().uuid("Prestador inválido").nullable().default(null),
  serviceId: z.string().min(1, "Selecione o serviço"),
  date: isoDate,
  time: hourMinute,
  durationMin: z.number().int().min(15).max(720).default(30),
  price: money,
  billingKind: z.enum(["tabela", "desconto", "cortesia", "coberto_plano", "orcamento_personalizado"]),
  status: z.enum(["pendente", "confirmado", "em_execucao", "concluido", "cancelado"]),
  paymentMethod: z.enum(["pix", "cartao_credito", "cartao_debito", "dinheiro", "boleto", "faturado"]).nullable().default(null),
  notes: z.string().trim().max(500).nullable().default(null),
});

export const settlementSchema = z.object({
  appointmentId: z.string().uuid("Agendamento inválido"),
  providerId: z.string().uuid("Prestador inválido").nullable().default(null),
  grossServiceAmount: money,
  suppliesCost: money.default(0),
  suppliesBilled: money.default(0),
  travelExpenses: money.default(0),
  otherDeductions: money.default(0),
  commissionAmount: money.default(0),
  notes: z.string().trim().max(500).nullable().default(null),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(2, "Descrição obrigatória").max(160),
  amount: money.refine((v) => v > 0, "O valor deve ser maior que zero"),
  kind: z.enum(["fixa", "operacional_direta", "deslocamento", "insumos", "imposto_taxa"]),
  category: z.string().trim().min(2, "Categoria obrigatória").max(60),
  date: isoDate,
  recurring: z.boolean().default(false),
  receiptUrl: z.string().url().nullable().default(null),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Parâmetros inválidos.";
}
```

---

# 5. MOTOR DE AGENDAMENTO E ALOCAÇÃO DE SLOTS (`src/lib/agenda/occupancy.ts`)

```typescript
export interface TimeInterval {
  start: number; // Minutos a partir de 00:00
  end: number;
}

export const AGENDA_CONFIG = {
  openTime: "08:00",
  closeTime: "20:00",
  slotMinutes: 15,
};

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function buildTimeSlots(
  openTime: string = AGENDA_CONFIG.openTime,
  closeTime: string = AGENDA_CONFIG.closeTime,
  slotMinutes: number = AGENDA_CONFIG.slotMinutes,
): string[] {
  const start = timeToMinutes(openTime);
  const end = timeToMinutes(closeTime);
  const slots: string[] = [];
  for (let cursor = start; cursor < end; cursor += slotMinutes) {
    slots.push(minutesToTime(cursor));
  }
  return slots;
}

export function intervalsOverlap(a: TimeInterval, b: TimeInterval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function isWithinBusinessHours(time: string, durationMin: number): boolean {
  const start = timeToMinutes(time);
  const end = start + durationMin;
  return start >= timeToMinutes(AGENDA_CONFIG.openTime) && end <= timeToMinutes(AGENDA_CONFIG.closeTime);
}

export function checkSlotCollision(params: {
  date: string;
  time: string;
  durationMin: number;
  providerId: string | null;
  existingAppointments: Array<{
    id: string;
    date: string;
    time: string;
    durationMin: number;
    providerId: string | null;
    status: string;
  }>;
  ignoreId?: string;
}): { ok: true } | { ok: false; error: string } {
  if (!isWithinBusinessHours(params.time, params.durationMin)) {
    return {
      ok: false,
      error: `Horário fora da janela de expediente (${AGENDA_CONFIG.openTime} às ${AGENDA_CONFIG.closeTime}).`,
    };
  }

  const candidateInterval: TimeInterval = {
    start: timeToMinutes(params.time),
    end: timeToMinutes(params.time) + params.durationMin,
  };

  for (const item of params.existingAppointments) {
    if (item.date !== params.date) continue;
    if (item.status === "cancelado") continue;
    if (params.ignoreId && item.id === params.ignoreId) continue;

    // Concorrência é avaliada por técnico/prestador alocado
    if (params.providerId && item.providerId && params.providerId !== item.providerId) {
      continue;
    }

    const occupiedInterval: TimeInterval = {
      start: timeToMinutes(item.time),
      end: timeToMinutes(item.time) + item.durationMin,
    };

    if (intervalsOverlap(candidateInterval, occupiedInterval)) {
      return { ok: false, error: "Este profissional já possui um serviço alocado neste horário." };
    }
  }

  return { ok: true };
}
```

---

# 6. MOTOR FINANCEIRO DE PRESTAÇÃO DE CONTAS E REPASSES (`src/lib/finance.ts`)

```typescript
export interface SettlementCalculation {
  grossServiceAmount: number;
  suppliesBilled: number;
  totalBilledToCustomer: number;
  suppliesCost: number;
  travelExpenses: number;
  otherDeductions: number;
  totalDirectCosts: number;
  commissionAmount: number;
  providerPayout: number;       // Repasse total ao profissional
  companyNetMargin: number;     // Margem líquida retida pela empresa
  profitMarginPercentage: number;
}

export function calculateSettlement(input: {
  servicePrice: number;
  suppliesCost: number;
  suppliesBilled: number;
  travelExpenses: number;
  otherDeductions: number;
  commissionPercentage: number;
}): SettlementCalculation {
  const grossServiceAmount = input.servicePrice;
  const suppliesBilled = input.suppliesBilled;
  const totalBilledToCustomer = grossServiceAmount + suppliesBilled;

  const suppliesCost = input.suppliesCost;
  const travelExpenses = input.travelExpenses;
  const otherDeductions = input.otherDeductions;
  const totalDirectCosts = suppliesCost + travelExpenses + otherDeductions;

  // Cálculo da comissão sobre a mão de obra/serviço bruto
  const commissionAmount = Number(((grossServiceAmount * input.commissionPercentage) / 100).toFixed(2));
  
  // Repasse do prestador: Comissão devida + Reembolsos (deslocamento/alimentação)
  const providerPayout = commissionAmount + travelExpenses;

  // Margem da empresa = Faturamento Total - Custo dos Insumos - Repasse do Técnico
  const companyNetMargin = Number((totalBilledToCustomer - suppliesCost - providerPayout).toFixed(2));

  const profitMarginPercentage = totalBilledToCustomer > 0 
    ? Number(((companyNetMargin / totalBilledToCustomer) * 100).toFixed(2))
    : 0;

  return {
    grossServiceAmount,
    suppliesBilled,
    totalBilledToCustomer,
    suppliesCost,
    travelExpenses,
    otherDeductions,
    totalDirectCosts,
    commissionAmount,
    providerPayout,
    companyNetMargin,
    profitMarginPercentage,
  };
}

export interface MonthlyFinancialSummary {
  monthKey: string; // YYYY-MM
  totalServicesCount: number;
  totalBilled: number;
  totalSuppliesCost: number;
  totalProviderPayouts: number;
  totalExpenses: number;
  netCompanyProfit: number;
}
```

---

# 7. PIPELINE HTTP, SEGURANÇA E RATE LIMITING (`src/lib/api/http.ts`)

```typescript
import { NextResponse } from "next/server";

export class DbError extends Error {
  readonly status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "DbError";
    this.status = status;
  }
}

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function jsonFail(message: string, status: number): NextResponse<{ error: string }> {
  return NextResponse.json({ error: message }, { status });
}

export function jsonFromUnknown(error: unknown): NextResponse<{ error: string }> {
  if (error instanceof DbError) {
    return jsonFail(error.message, error.status);
  }
  console.error("[API_UNCAUGHT_ERROR]:", error);
  return jsonFail("Falha operacional ao processar solicitação.", 500);
}

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(ip: string, maxRequests = 40, windowMs = 60 * 1000): boolean {
  const now = Date.now();
  const bucket = rateLimitMap.get(ip);
  if (!bucket || bucket.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "127.0.0.1";
}
```

---

# 8. REPOSITÓRIO SERVER-SIDE E TRANSAÇÕES (`src/lib/db/repo.ts`)

```typescript
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DbError } from "@/lib/api/http";
import { checkSlotCollision } from "@/lib/agenda/occupancy";
import { calculateSettlement } from "@/lib/finance";
import type { z } from "zod";
import type {
  appointmentSchema,
  clientSchema,
  expenseSchema,
  providerSchema,
  serviceSchema,
  settlementSchema,
  supplySchema,
} from "@/lib/validation";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DbError("Credenciais de servidor Supabase ausentes.", 503);
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function insertAppointment(
  actor: string,
  tenantId: string,
  input: z.infer<typeof appointmentSchema>,
): Promise<string> {
  const db = getAdminClient();

  const { data: existing, error: loadErr } = await db
    .from("appointments")
    .select("id, date, time, duration_min, provider_id, status")
    .eq("tenant_id", tenantId)
    .eq("date", input.date);

  if (loadErr) throw new DbError("Falha ao checar disponibilidade de agenda.", 500);

  const collision = checkSlotCollision({
    date: input.date,
    time: input.time,
    durationMin: input.durationMin,
    providerId: input.providerId,
    existingAppointments: (existing ?? []).map((a) => ({
      id: a.id,
      date: a.date,
      time: a.time,
      durationMin: a.duration_min,
      providerId: a.provider_id,
      status: a.status,
    })),
  });

  if (!collision.ok) throw new DbError(collision.error, 409);

  const { data: created, error: insertErr } = await db
    .from("appointments")
    .insert({
      tenant_id: tenantId,
      client_id: input.clientId,
      provider_id: input.providerId,
      service_id: input.serviceId,
      date: input.date,
      time: input.time,
      duration_min: input.durationMin,
      price: input.price,
      list_price: input.price,
      billing_kind: input.billingKind,
      status: input.status,
      payment_method: input.paymentMethod,
      notes: input.notes,
    })
    .select("id")
    .single();

  if (insertErr || !created) throw new DbError("Falha ao gravar agendamento.", 500);

  await db.from("audit_log").insert({
    tenant_id: tenantId,
    actor,
    action: "criar",
    entity: "agendamento",
    entity_id: created.id,
    details: `Agendado para ${input.date} às ${input.time} (R$ ${input.price}).`,
  });

  return created.id;
}

export async function closeSettlementAccount(
  actor: string,
  tenantId: string,
  input: z.infer<typeof settlementSchema>,
): Promise<void> {
  const db = getAdminClient();

  let commissionPct = 0;
  if (input.providerId) {
    const { data: prov } = await db
      .from("providers")
      .select("commission_percentage")
      .eq("id", input.providerId)
      .single();
    if (prov) commissionPct = Number(prov.commission_percentage);
  }

  const calc = calculateSettlement({
    servicePrice: input.grossServiceAmount,
    suppliesCost: input.suppliesCost,
    suppliesBilled: input.suppliesBilled,
    travelExpenses: input.travelExpenses,
    otherDeductions: input.otherDeductions,
    commissionPercentage: commissionPct,
  });

  const { error: upsertErr } = await db.from("settlements").upsert({
    tenant_id: tenantId,
    appointment_id: input.appointmentId,
    provider_id: input.providerId,
    gross_service_amount: calc.grossServiceAmount,
    supplies_cost: calc.suppliesCost,
    supplies_billed: calc.suppliesBilled,
    travel_expenses: calc.travelExpenses,
    other_deductions: calc.otherDeductions,
    commission_amount: calc.commissionAmount,
    provider_payout: calc.providerPayout,
    company_net_margin: calc.companyNetMargin,
    status: "aprovada",
    approved_by: actor,
    approved_at: new Date().toISOString(),
    notes: input.notes,
  });

  if (upsertErr) throw new DbError("Erro ao gravar prestação de contas.", 500);

  await db
    .from("appointments")
    .update({ status: "concluido" })
    .eq("id", input.appointmentId);

  await db.from("audit_log").insert({
    tenant_id: tenantId,
    actor,
    action: "aprovar_prestacao",
    entity: "prestacao_contas",
    entity_id: input.appointmentId,
    details: `Prestação aprovada. Repasse Técnico: R$ ${calc.providerPayout} | Margem Empresa: R$ ${calc.companyNetMargin}`,
  });
}
```

---

# 9. ROTA CONSOLIDADA DE MUTAÇÃO (`src/app/api/staff/mutate/route.ts`)

```typescript
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp, jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { closeSettlementAccount, insertAppointment } from "@/lib/db/repo";
import {
  appointmentSchema,
  clientSchema,
  expenseSchema,
  firstZodError,
  providerSchema,
  serviceSchema,
  settlementSchema,
  supplySchema,
} from "@/lib/validation";

export const runtime = "nodejs";

const mutateActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("createAppointment"), input: appointmentSchema }),
  z.object({ op: z.literal("closeSettlement"), input: settlementSchema }),
  z.object({ op: z.literal("createClient"), input: clientSchema }),
  z.object({ op: z.literal("createProvider"), input: providerSchema }),
  z.object({ op: z.literal("createService"), input: serviceSchema }),
  z.object({ op: z.literal("createSupply"), input: supplySchema }),
  z.object({ op: z.literal("createExpense"), input: expenseSchema }),
]);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(request);
  if (!checkRateLimit(ip)) {
    return jsonFail("Limite de requisições excedido. Aguarde 1 minuto.", 429);
  }

  // Obtenha o usuário da sessão/cookie em produção
  const actor = "Gestor Operacional";
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID ?? "grx-default";

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição JSON inválido.", 400);
  }

  const parsed = mutateActionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  const action = parsed.data;

  try {
    switch (action.op) {
      case "createAppointment": {
        const id = await insertAppointment(actor, tenantId, action.input);
        return jsonOk({ ok: true, id });
      }
      case "closeSettlement": {
        await closeSettlementAccount(actor, tenantId, action.input);
        return jsonOk({ ok: true });
      }
      default:
        return jsonFail("Operação não implementada nesta rota.", 400);
    }
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
```

---

# 10. DESIGN SYSTEM HIGH-TECH COMPONENTES UI (React 19 + Tailwind v4 + Framer Motion)

### A. Card Glassmorphic com Glow Neon Interativo (`src/components/ui/card.tsx`)
```tsx
"use client";

import { useCallback, useRef, type ReactNode, type MouseEvent } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export function Card({ children, className = "", interactive = true }: CardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    element.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }, []);

  return (
    <div
      ref={ref}
      onMouseMove={interactive ? handleMouseMove : undefined}
      className={`group relative min-w-0 rounded-2xl border border-white/10 bg-[#0c0e0d]/85 backdrop-blur-xl shadow-2xl transition-all duration-300 hover:border-emerald-500/40 ${className}`}
    >
      {interactive && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(300px circle at var(--mx, 50%) var(--my, 50%), rgba(16, 185, 129, 0.12), transparent 65%)",
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
```

### B. StatCard de Métricas de Prestação de Contas (`src/components/ui/stat-card.tsx`)
```tsx
import type { LucideIcon } from "lucide-react";
import { Card } from "./card";

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string; positive: boolean };
}

export function StatCard({ title, value, subtitle, icon: Icon, trend }: StatCardProps) {
  return (
    <Card interactive className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-neutral-400">{title}</p>
          <h3 className="mt-2 text-2xl font-bold tracking-tight text-white">{value}</h3>
          {subtitle && <p className="mt-1 text-xs text-neutral-500">{subtitle}</p>}
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-emerald-400">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {trend && (
        <div className="mt-4 flex items-center gap-1.5 text-xs">
          <span className={`font-semibold ${trend.positive ? "text-emerald-400" : "text-rose-400"}`}>
            {trend.positive ? "+" : ""}{trend.value}%
          </span>
          <span className="text-neutral-500">{trend.label}</span>
        </div>
      )}
    </Card>
  );
}
```

### C. Modal Acessível com Spring Physics (`src/components/ui/modal.tsx`)
```tsx
"use client";

import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}

export function Modal({ open, title, onClose, children, maxWidth = "max-w-xl" }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            className={`relative w-full ${maxWidth} rounded-2xl border border-white/10 bg-[#0e100f] shadow-2xl p-6 text-white`}
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-semibold tracking-wide">{title}</h2>
              <button
                onClick={onClose}
                className="rounded-lg p-1 text-neutral-400 hover:bg-white/10 hover:text-white transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 max-h-[75vh] overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
```

---

# 11. GUIA DE AMBIENTE E INICIALIZAÇÃO DO NOVO PROJETO

### Arquivo `.env.local`
```bash
NEXT_PUBLIC_SUPABASE_URL="https://seu-id.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
NEXT_PUBLIC_TENANT_ID="grx-default"
STAFF_SESSION_SECRET="sua-chave-secreta-de-sessao-32-caracteres"
```

### Comandos de Inicialização:
```bash
# 1. Crie o novo projeto Next.js 16
npx create-next-app@latest sistema-servicos --typescript --tailwind --eslint --app

# 2. Instale os pacotes de alto desempenho
cd sistema-servicos
npm install @supabase/supabase-js zod@^4.4.3 lucide-react framer-motion zustand recharts date-fns

# 3. Configure as variáveis em .env.local
# 4. Execute a Seção 2 (SQL) no SQL Editor do Supabase
# 5. Inicie o ambiente
npm run dev
```
