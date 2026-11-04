"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  GlassWater,
  Package,
  Scissors,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { AppointmentWhatsAppButton } from "@/components/appointments/whatsapp-button";
import { useSubscriptions } from "@/components/billing/use-subscriptions";
import { computeFinanceTrend, computeMonthlyFinance, computeRevenueSummary } from "@/lib/finance";
import { useBarberStore } from "@/lib/store";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/types";
import { currentMonthKey, formatBRL, formatISODate, formatMonthKey, monthKeyOf, todayISO } from "@/lib/utils";
import { InstallManagerAppBanner } from "@/components/pwa/install-manager-app-banner";
import { ToggleValuesButton, CurrencyDisplay, useMaskedBRL } from "@/components/ui/values-visibility";

const STATUS_TONE = {
  agendado: "info",
  confirmado: "army",
  concluido: "success",
  cancelado: "danger",
} as const;

type OverviewTab = "cortes-planos" | "senna-shop";

const OVERVIEW_TABS: readonly SegmentedTabItem<OverviewTab>[] = [
  { id: "cortes-planos", label: "Cortes e Planos", icon: Scissors },
  { id: "senna-shop", label: "Loja", icon: Store },
] as const;

export default function OverviewPage(): ReactNode {
  const appointments = useBarberStore((s) => s.appointments);
  const clients = useBarberStore((s) => s.clients);
  const plans = useBarberStore((s) => s.plans);
  const products = useBarberStore((s) => s.products);
  const sales = useBarberStore((s) => s.sales);
  const expenses = useBarberStore((s) => s.expenses);
  const services = useBarberStore((s) => s.services);
  const session = useBarberStore((s) => s.session);
  const { subscriptions } = useSubscriptions();
  const maskBRL = useMaskedBRL();

  const isBarber = session?.role === "barbeiro";
  const [tab, setTab] = useState<OverviewTab>("cortes-planos");

  const monthKey = currentMonthKey();
  const today = todayISO();

  // Para o barbeiro parceiro, o escopo não inclui produtos da loja nem despesas do salão
  const effectiveSales = useMemo(() => (isBarber ? [] : sales), [isBarber, sales]);
  const effectiveExpenses = useMemo(() => (isBarber ? [] : expenses), [isBarber, expenses]);

  const effectiveAppointments = useMemo(() => {
    if (!isBarber || !session?.barberId) return appointments;
    return appointments.filter((a) => (a.barberId ?? "senna") === session.barberId);
  }, [appointments, isBarber, session?.barberId]);

  const effectivePlans = useMemo(() => {
    if (!isBarber || !session?.barberId) return plans;
    return plans.filter((p) => (p.barberId ?? "senna") === session.barberId);
  }, [plans, isBarber, session?.barberId]);

  const effectiveSubscriptions = useMemo(() => {
    if (!subscriptions) return [];
    if (!isBarber || !session?.barberId) return subscriptions;
    const allowedPlanIds = new Set(effectivePlans.map((p) => p.id));
    return subscriptions.filter(
      (sub) => allowedPlanIds.has(sub.planId) || sub.barberId === session.barberId,
    );
  }, [subscriptions, isBarber, session?.barberId, effectivePlans]);

  const effectiveClients = useMemo(() => {
    if (!isBarber || !session?.barberId) return clients;
    const allowedPlanIds = new Set(effectivePlans.map((p) => p.id));
    return clients.filter(
      (c) =>
        (c.planId && allowedPlanIds.has(c.planId)) ||
        (c.preferredBarberId && c.preferredBarberId === session.barberId),
    );
  }, [clients, isBarber, session?.barberId, effectivePlans]);

  const finance = useMemo(
    () =>
      computeMonthlyFinance(
        {
          appointments: effectiveAppointments,
          sales: effectiveSales,
          expenses: effectiveExpenses,
          clients: effectiveClients,
          plans: effectivePlans,
          subscriptions: effectiveSubscriptions,
        },
        monthKey,
      ),
    [
      effectiveAppointments,
      effectiveSales,
      effectiveExpenses,
      effectiveClients,
      effectivePlans,
      effectiveSubscriptions,
      monthKey,
    ],
  );

  const trendBarber = useMemo(
    () =>
      computeFinanceTrend(
        {
          appointments: effectiveAppointments,
          sales: effectiveSales,
          expenses: effectiveExpenses,
          clients: effectiveClients,
          plans: effectivePlans,
          subscriptions: effectiveSubscriptions,
        },
        monthKey,
        6,
        "barber",
      ),
    [
      effectiveAppointments,
      effectiveSales,
      effectiveExpenses,
      effectiveClients,
      effectivePlans,
      effectiveSubscriptions,
      monthKey,
    ],
  );

  const trendShop = useMemo(
    () =>
      computeFinanceTrend(
        {
          appointments: effectiveAppointments,
          sales: effectiveSales,
          expenses: effectiveExpenses,
          clients: effectiveClients,
          plans: effectivePlans,
          subscriptions: effectiveSubscriptions,
        },
        monthKey,
        6,
        "shop",
      ),
    [
      effectiveAppointments,
      effectiveSales,
      effectiveExpenses,
      effectiveClients,
      effectivePlans,
      effectiveSubscriptions,
      monthKey,
    ],
  );

  const todayAppointments = useMemo(
    () =>
      effectiveAppointments
        .filter((a) => a.date === today && a.status !== "cancelado")
        .sort((a, b) => a.time.localeCompare(b.time)),
    [effectiveAppointments, today],
  );

  const upcoming = useMemo(
    () =>
      effectiveAppointments
        .filter((a) => a.date >= today && a.status !== "cancelado" && a.status !== "concluido")
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
        .slice(0, 6),
    [effectiveAppointments, today],
  );

  // Senna Shop (estoque real + vendas do mês)
  const stockValue = useMemo(
    () => products.reduce((sum, p) => sum + p.costPrice * p.stock, 0),
    [products],
  );

  const potentialProfit = useMemo(
    () => products.reduce((sum, p) => sum + (p.salePrice - p.costPrice) * p.stock, 0),
    [products],
  );

  const monthSales = useMemo(
    () => sales.filter((s) => monthKeyOf(s.soldAt.slice(0, 10)) === monthKey),
    [sales, monthKey],
  );

  const monthRevenue = useMemo(
    () => monthSales.reduce((sum, s) => sum + s.unitPrice * s.quantity, 0),
    [monthSales],
  );

  const monthProfit = useMemo(
    () => monthSales.reduce((sum, s) => sum + (s.unitPrice - s.unitCost) * s.quantity, 0),
    [monthSales],
  );

  const revenueSummary = useMemo(
    () =>
      computeRevenueSummary(
        {
          appointments,
          sales: effectiveSales,
          expenses: effectiveExpenses,
          clients,
          plans,
          subscriptions,
        },
        today,
      ),
    [appointments, effectiveSales, effectiveExpenses, clients, plans, subscriptions, today],
  );

  const clientName = (id: string): string => clients.find((c) => c.id === id)?.name ?? "Cliente removido";
  const serviceName = (id: string): string => services.find((s) => s.id === id)?.name ?? "Serviço";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visão Geral"
        description={
          isBarber
            ? `Resumo operacional dos seus atendimentos em ${formatMonthKey(monthKey)}.`
            : `Resumo operacional de ${formatMonthKey(monthKey)}.`
        }
        actions={<ToggleValuesButton />}
      />

      <InstallManagerAppBanner />

      <section aria-label={isBarber ? "Meus Rendimentos" : "Faturamento Consolidado"} className="space-y-4">
        <h2 className="text-sm font-semibold text-white">
          {isBarber ? "Meus Rendimentos" : "Faturamento Consolidado"}
        </h2>
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
          className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3"
        >
          <StatCard
            label="Hoje"
            value={formatBRL(revenueSummary.daily)}
            icon={TrendingUp}
            hint={isBarber ? "Ganhos com cortes realizados hoje" : "Cortes e Loja do dia"}
          />
          <StatCard
            label="Esta Semana"
            value={formatBRL(revenueSummary.weekly)}
            icon={TrendingUp}
            hint={isBarber ? "Ganhos da semana fiscal (segunda a domingo)" : "Cortes e Loja da semana (seg a dom)"}
          />
          <StatCard
            label="Este Mês"
            value={formatBRL(revenueSummary.monthly)}
            icon={Wallet}
            hint={isBarber ? "Ganhos totais (cortes + planos) no mês" : "Faturamento total consolidado no mês"}
          />
        </motion.div>
      </section>

      {!isBarber && (
        <SegmentedTabs
          items={OVERVIEW_TABS}
          activeId={tab}
          onChange={setTab}
          layoutId="overview-tab-pill"
        />
      )}

      {tab === "cortes-planos" ? (
        <section aria-label="Cortes e planos" className="space-y-6">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
            className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          >
            <StatCard
              label="Receita do mês"
              value={formatBRL(finance.barberRevenue)}
              icon={Wallet}
              hint="Cortes + planos de assinatura"
            />
            <StatCard
              label="Cortes"
              value={formatBRL(finance.serviceRevenue)}
              icon={Scissors}
              hint={`${finance.completedCuts} corte(s) concluído(s)`}
            />
            <StatCard
              label="Planos"
              value={formatBRL(finance.planRevenue)}
              icon={ClipboardList}
              hint="Recorrência (MP + PIX/Manual)"
            />
            <StatCard
              label="Agendamentos hoje"
              value={String(todayAppointments.length)}
              icon={CalendarDays}
              hint={todayAppointments.length > 0 ? `Próximo às ${todayAppointments[0].time}` : "Agenda livre"}
            />
            <StatCard
              label={isBarber ? "Ganhos Líquidos" : "Lucro líquido"}
              value={isBarber ? formatBRL(finance.barberRevenue) : formatBRL(finance.barberNetProfit)}
              icon={TrendingUp}
              tone={isBarber || finance.barberNetProfit >= 0 ? "positive" : "negative"}
              hint={isBarber ? "100% dos seus cortes e planos" : `Despesas operacionais: ${formatBRL(finance.totalExpenses)}`}
            />
          </motion.div>

          <div className="grid gap-4 xl:grid-cols-5">
            <Card className="p-5 xl:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    {isBarber ? "Evolução dos meus rendimentos" : "Receita × Gastos (Cortes & Planos)"}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isBarber
                      ? "Histórico de faturamento dos últimos 6 meses"
                      : "Histórico de 6 meses isolado de serviços"}
                  </p>
                </div>
                <Link
                  href="/financeiro"
                  className="flex items-center gap-1 text-xs text-army-400 transition-colors hover:text-army-300"
                >
                  Ver financeiro <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="w-full min-w-0 h-64 relative">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart data={trendBarber} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                    <defs>
                      <linearGradient id="fillReceita" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#94ab62" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#94ab62" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="fillGastos" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f87171" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#f87171" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                    formatter={(value: unknown) => maskBRL(formatBRL(Number(value ?? 0)))}
                      contentStyle={{
                        background: "#0e100f",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                      labelStyle={{ color: "#a1a1aa" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="receita"
                      name={isBarber ? "Rendimento" : "Receita"}
                      stroke="#94ab62"
                      strokeWidth={2}
                      fill="url(#fillReceita)"
                    />
                    {!isBarber && (
                      <Area
                        type="monotone"
                        dataKey="gastos"
                        name="Gastos"
                        stroke="#f87171"
                        strokeWidth={2}
                        fill="url(#fillGastos)"
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 xl:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Próximos agendamentos</h2>
                <Link
                  href="/agendamentos"
                  className="flex items-center gap-1 text-xs text-army-400 transition-colors hover:text-army-300"
                >
                  Ver agenda <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="Agenda livre"
                  description="Nenhum agendamento futuro. Crie um novo na aba Agendamentos."
                />
              ) : (
                <ul className="space-y-2">
                  {upcoming.map((apt) => {
                    const client = clients.find((c) => c.id === apt.clientId);
                    return (
                      <li
                        key={apt.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 transition-colors hover:border-army-800/60 hover:bg-army-950/30"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">{clientName(apt.clientId)}</p>
                          <p className="truncate text-xs text-zinc-500">
                            {serviceName(apt.serviceId)} · {formatISODate(apt.date)} às {apt.time}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <AppointmentWhatsAppButton
                            phone={client?.phone}
                            clientName={clientName(apt.clientId)}
                            date={apt.date}
                            time={apt.time}
                            serviceName={serviceName(apt.serviceId)}
                            size="sm"
                          />
                          <Badge tone={STATUS_TONE[apt.status]}>{APPOINTMENT_STATUS_LABEL[apt.status]}</Badge>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </section>
      ) : (
        <section aria-label="Loja de Produtos" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 id="senna-shop-title" className="text-sm font-semibold text-white">
              Loja · Painel Exclusivo de Produtos
            </h2>
            <Link
              href="/estoque"
              className="flex items-center gap-1 text-xs text-army-400 transition-colors hover:text-army-300"
            >
              Ver estoque completo <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
            className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
          >
            <StatCard
              label="Valor em estoque"
              value={formatBRL(stockValue)}
              icon={Package}
              hint="Somatório a preço de custo"
            />
            <StatCard
              label="Lucro potencial"
              value={formatBRL(potentialProfit)}
              icon={TrendingUp}
              tone="positive"
              hint="Se todo o estoque for vendido"
            />
            <StatCard
              label="Faturamento do mês"
              value={formatBRL(monthRevenue)}
              icon={Store}
              hint="Vendas registradas na Loja"
            />
            <StatCard
              label="Lucro líquido do mês"
              value={formatBRL(monthProfit)}
              icon={GlassWater}
              tone="positive"
              hint="Receita − custo de produtos"
            />
          </motion.div>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Vendas × Custos (Loja)</h2>
                <p className="text-xs text-zinc-500">Histórico de 6 meses exclusivo de produtos e bebidas</p>
              </div>
              <Link
                href="/estoque"
                className="flex items-center gap-1 text-xs text-army-400 transition-colors hover:text-army-300"
              >
                Gerenciar produtos <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="w-full min-w-0 h-64 relative">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={trendShop} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fillShopReceita" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fillShopGastos" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f87171" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#f87171" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(value: unknown) => maskBRL(formatBRL(Number(value ?? 0)))}
                    contentStyle={{
                      background: "#0e100f",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                    labelStyle={{ color: "#a1a1aa" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="receita"
                    name="Vendas"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#fillShopReceita)"
                  />
                  <Area
                    type="monotone"
                    dataKey="gastos"
                    name="Custo das Vendas"
                    stroke="#f87171"
                    strokeWidth={2}
                    fill="url(#fillShopGastos)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </section>
      )}
    </div>
  );
}