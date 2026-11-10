"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  LogIn,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  isPushNotificationSupported,
  getPushPermissionState,
  subscribeToPushNotifications,
} from "@/lib/push/client";
import { InstallAppBanner } from "@/components/pwa/install-app-banner";
import { SennaBrand } from "@/components/ui/senna-brand";
import { EnterpriseWatermark, EnterprisePageFooter } from "@/components/ui/enterprise-watermark";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { STUDIO_NAME, BRAND_COMPANY, BRAND_EMAIL } from "@/lib/brand";
import { formatPhoneBR } from "@/lib/phone";
import { useBarberStore } from "@/lib/store";
import type { Appointment, Plan } from "@/lib/types";
import { customerPortalLookupSchema, firstZodError } from "@/lib/validation";
import { CustomerAppointmentsTab } from "@/components/booking/customer-appointments-tab";
import { CustomerMyPlanTab } from "@/components/booking/customer-my-plan-tab";
import { CustomerPlansTab } from "@/components/booking/customer-plans-tab";
import { CustomerNotificationsTab } from "@/components/booking/customer-notifications-tab";
import { CustomerSidebar, type CustomerTab } from "@/components/booking/customer-sidebar";
import { CustomerMobileNavBar } from "@/components/layout/customer-mobile-nav-bar";
import { BookingWizard } from "@/components/booking/booking-wizard";
import { postCustomerPreferredBarber, mutateCustomerBirthDate, type CustomerSubscriptionData } from "@/lib/store-remote";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { CustomerProfileModal } from "@/components/profile/customer-profile-modal";
import { useRealtimeNotifications } from "@/lib/notifications/use-realtime-notifications";
import { calculatePlanQuotaUsage, getSubscriptionCycle, type CustomPlanDetails } from "@/lib/plans";
import { cn } from "@/lib/utils";

const PHONE_STORAGE_KEY = "grx_client_portal_phone";
const NAME_STORAGE_KEY = "grx_client_portal_name";
const EMAIL_STORAGE_KEY = "grx_client_portal_email";
const PREFERRED_BARBER_STORAGE_KEY = "grx_client_portal_preferred_barber";

export function CustomerPortal(): ReactNode {
  const fetchCustomerPortalData = useBarberStore((s) => s.fetchCustomerPortalData);
  const pullPublicCatalog = useBarberStore((s) => s.pullPublicCatalog);
  const cancelPublicAppointment = useBarberStore((s) => s.cancelPublicAppointment);
  const cancelCustomerPlan = useBarberStore((s) => s.cancelCustomerPlan);
  const plansFromStore = useBarberStore((s) => s.plans);
  const servicesFromStore = useBarberStore((s) => s.services);
  const barbersFromStore = useBarberStore((s) => s.barbers);
  const activeBarbers = useMemo(() => {
    if (barbersFromStore && barbersFromStore.length > 0) {
      return barbersFromStore.filter((b) => b.active);
    }
    return [
      { id: "senna", name: "Caio Miranda", slug: "senna", active: true },
    ];
  }, [barbersFromStore]);

  const [portalPlans, setPortalPlans] = useState<Plan[]>([]);
  const [phone, setPhone] = useState<string>("");
  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [loginSelectedBarberId, setLoginSelectedBarberId] = useState<string>("senna");
  const [preferredBarberId, setPreferredBarberId] = useState<string | null>(null);
  const [identifiedPhone, setIdentifiedPhone] = useState<string | null>(null);
  const [identifiedName, setIdentifiedName] = useState<string>("");
  const [identifiedEmail, setIdentifiedEmail] = useState<string>("");
  const [clientPlanId, setClientPlanId] = useState<string | null>(null);
  const [clientPlanName, setClientPlanName] = useState<string | null>(null);
  const [clientSubscription, setClientSubscription] = useState<CustomerSubscriptionData | null>(null);
  const [clientCustomDetails, setClientCustomDetails] = useState<CustomPlanDetails | null>(null);
  const [clientBirthDate, setClientBirthDate] = useState<string | null>(null);
  const [dismissedBirthdayBanner, setDismissedBirthdayBanner] = useState<boolean>(false);
  const [birthdayInput, setBirthdayInput] = useState<string>("");
  const [isSavingBirthday, setIsSavingBirthday] = useState<boolean>(false);

  const [clientAppointments, setClientAppointments] = useState<Appointment[]>([]);
  const [reschedulingAppointment, setReschedulingAppointment] = useState<Appointment | null>(null);
  const [activeTab, setActiveTab] = useState<CustomerTab>("booking");
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [checkoutSuccessMessage, setCheckoutSuccessMessage] = useState<string | null>(null);

  // Carrega preferência persistida de colapso do sidebar
  useEffect(() => {
    try {
      const saved = localStorage.getItem("senna_customer_sidebar_collapsed");
      if (saved !== null) {
        setIsSidebarCollapsed(saved === "true");
      }
    } catch {
      // fallback silencioso
    }
  }, []);

  // Listener de atalho global de teclado (Ctrl + S para colapsar/expandir sidebar)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => {
          const next = !prev;
          try {
            localStorage.setItem("senna_customer_sidebar_collapsed", String(next));
          } catch {}
          return next;
        });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("senna_customer_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  }, []);

  const handleSelectTab = useCallback(
    (tab: CustomerTab) => {
      if (tab !== "booking" && reschedulingAppointment) {
        setReschedulingAppointment(null);
      }
      setActiveTab(tab);
    },
    [reschedulingAppointment],
  );

  const realtime = useRealtimeNotifications("client", identifiedPhone);

  const [loading, setLoading] = useState<boolean>(false);
  const [initLoading, setInitLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(
    async (
      rawPhone: string,
      fallbackName?: string,
      fallbackEmail?: string,
      chosenBarberId?: string | null,
    ): Promise<boolean> => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchCustomerPortalData(rawPhone, fallbackName, fallbackEmail, chosenBarberId);
        if (data) {
          setIdentifiedPhone(rawPhone);
          const resolvedName = data.client?.name || fallbackName || "";
          const resolvedEmail = data.client?.email || fallbackEmail || "";
          const resolvedBarber =
            chosenBarberId ||
            data.client?.preferredBarberId ||
            (typeof window !== "undefined"
              ? window.localStorage.getItem(PREFERRED_BARBER_STORAGE_KEY)
              : null);
          setIdentifiedName(resolvedName);
          setIdentifiedEmail(resolvedEmail);
          setPreferredBarberId(resolvedBarber ?? null);
          setClientPlanId(data.client?.planId ?? null);
          setClientPlanName(data.client?.planName ?? null);
          setClientSubscription(data.subscription ?? null);
          setClientAppointments(data.appointments ?? []);
          setClientBirthDate(data.client?.birthDate ?? null);

          if (data.plans && data.plans.length > 0) {
            setPortalPlans(data.plans);
          }
          if (data.services && data.services.length > 0) {
            useBarberStore.setState({ services: data.services });
          }
          if (data.barbers && data.barbers.length > 0) {
            useBarberStore.setState({ barbers: data.barbers });
          }
          if (data.occupancy && data.occupancy.length >= 0) {
            useBarberStore.setState({ occupancy: data.occupancy });
          }

          const cuts = data.subscription?.customCuts ?? data.client?.customCuts;
          const beards = data.subscription?.customBeards ?? data.client?.customBeards;
          const eyebrows = data.subscription?.customEyebrows ?? data.client?.customEyebrows;
          if (cuts !== undefined || beards !== undefined || eyebrows !== undefined) {
            setClientCustomDetails({
              cuts: cuts ?? 0,
              beards: beards ?? 0,
              eyebrows: eyebrows ?? 0,
            });
          } else {
            setClientCustomDetails(null);
          }

          if (typeof document !== "undefined") {
            document.cookie = `${PHONE_STORAGE_KEY}=${encodeURIComponent(rawPhone)}; path=/; max-age=31536000; SameSite=Lax`;
          }

          if (typeof window !== "undefined") {
            window.localStorage.setItem(PHONE_STORAGE_KEY, rawPhone);
            if (resolvedName) {
              window.localStorage.setItem(NAME_STORAGE_KEY, resolvedName);
            }
            if (resolvedEmail) {
              window.localStorage.setItem(EMAIL_STORAGE_KEY, resolvedEmail);
            }
            if (resolvedBarber) {
              window.localStorage.setItem(PREFERRED_BARBER_STORAGE_KEY, resolvedBarber);
            }
          }
          return true;
        } else {
          setIdentifiedPhone(rawPhone);
          const resolvedBarber =
            chosenBarberId ||
            (typeof window !== "undefined"
              ? window.localStorage.getItem(PREFERRED_BARBER_STORAGE_KEY)
              : null);
          setIdentifiedName(fallbackName || "");
          setIdentifiedEmail(fallbackEmail || "");
          setPreferredBarberId(resolvedBarber ?? null);
          setClientPlanId(null);
          setClientPlanName(null);
          setClientSubscription(null);
          setClientCustomDetails(null);
          setClientAppointments([]);
          setClientBirthDate(null);
          if (typeof document !== "undefined") {
            document.cookie = `${PHONE_STORAGE_KEY}=${encodeURIComponent(rawPhone)}; path=/; max-age=31536000; SameSite=Lax`;
          }
          if (typeof window !== "undefined") {
            window.localStorage.setItem(PHONE_STORAGE_KEY, rawPhone);
            if (fallbackName) {
              window.localStorage.setItem(NAME_STORAGE_KEY, fallbackName);
            }
            if (fallbackEmail) {
              window.localStorage.setItem(EMAIL_STORAGE_KEY, fallbackEmail);
            }
            if (resolvedBarber) {
              window.localStorage.setItem(PREFERRED_BARBER_STORAGE_KEY, resolvedBarber);
            }
          }
          return true;
        }
      } catch {
        setError("Não foi possível carregar suas informações. Tente novamente.");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [fetchCustomerPortalData],
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const isCheckoutSuccess = urlParams.get("checkout") === "success";
      if (isCheckoutSuccess) {
        setActiveTab("my_plan");
        setCheckoutSuccessMessage("Assinatura confirmada com sucesso! Seu plano foi ativado e você já pode usufruir dos seus benefícios.");
      }

      const rawTab = urlParams.get("tab");
      if (rawTab && !isCheckoutSuccess) {
        const normalizedTab = rawTab === "my-plan" ? "my_plan" : rawTab;
        if (["booking", "appointments", "my_plan", "plans", "notifications"].includes(normalizedTab)) {
          setActiveTab(normalizedTab as CustomerTab);
        }
      }

      const savedPhone = window.localStorage.getItem(PHONE_STORAGE_KEY);
      const savedName = window.localStorage.getItem(NAME_STORAGE_KEY) || "";
      const savedEmail = window.localStorage.getItem(EMAIL_STORAGE_KEY) || "";
      const savedBarber = window.localStorage.getItem(PREFERRED_BARBER_STORAGE_KEY);
      if (savedBarber) {
        setPreferredBarberId(savedBarber);
      }
      if (savedPhone) {
        setPhone(savedPhone);
        setName(savedName);
        setEmail(savedEmail);
        void loadPortal(savedPhone, savedName, savedEmail, savedBarber).finally(() => setInitLoading(false));
        if (isCheckoutSuccess) {
          setTimeout(() => {
            void loadPortal(savedPhone, savedName, savedEmail, savedBarber);
          }, 2500);
        }
      } else {
        setInitLoading(false);
      }
      void pullPublicCatalog();
    } else {
      setInitLoading(false);
    }
  }, [loadPortal, pullPublicCatalog]);

  const [pushPermission, setPushPermission] = useState<NotificationPermission>("default");
  const [pushLoading, setPushLoading] = useState<boolean>(false);
  const [dismissPushBanner, setDismissPushBanner] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPushPermission(getPushPermissionState());
      const dismissed = localStorage.getItem("grx_push_banner_dismissed");
      if (dismissed) setDismissPushBanner(true);
    }
  }, []);

  const handleEnablePush = useCallback(async () => {
    if (!identifiedPhone) return;
    setPushLoading(true);
    try {
      const res = await subscribeToPushNotifications("client", identifiedPhone);
      if (res.success) {
        setPushPermission("granted");
      }
    } catch (err) {
      console.error("[CustomerPortal] Erro ao ativar notificações:", err);
    } finally {
      setPushLoading(false);
    }
  }, [identifiedPhone]);

  const handleBookingSuccess = useCallback(async (): Promise<void> => {
    if (identifiedPhone) {
      await loadPortal(identifiedPhone, identifiedName, identifiedEmail);
    }
  }, [identifiedPhone, identifiedName, identifiedEmail, loadPortal]);

  const handleCancelAppointment = useCallback(
    async (appointmentId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!identifiedPhone) return { ok: false, error: "Identifique-se primeiro." };
      const res = await cancelPublicAppointment(appointmentId, identifiedPhone);
      if (res.ok) {
        await loadPortal(identifiedPhone, identifiedName, identifiedEmail);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [cancelPublicAppointment, identifiedPhone, identifiedName, identifiedEmail, loadPortal],
  );

  const handleConfirmAppointment = useCallback(
    async (appointmentId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!identifiedPhone) return { ok: false, error: "Identifique-se primeiro." };
      try {
        const res = await fetch("/api/public/customer/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appointmentId, clientPhone: identifiedPhone }),
        });
        const data = (await res.json()) as { ok: boolean; error?: string };
        if (data.ok) {
          await loadPortal(identifiedPhone, identifiedName, identifiedEmail);
          return { ok: true };
        }
        return { ok: false, error: data.error || "Não foi possível confirmar presença." };
      } catch {
        return { ok: false, error: "Erro de conexão ao confirmar presença." };
      }
    },
    [identifiedPhone, identifiedName, identifiedEmail, loadPortal],
  );

  const handleCancelPlan = useCallback(async (): Promise<{ ok: boolean; error?: string; requested?: boolean; message?: string }> => {
    if (!identifiedPhone) return { ok: false, error: "Identifique-se primeiro." };
    const res = await cancelCustomerPlan(identifiedPhone);
    if (res.ok) {
      await loadPortal(identifiedPhone, identifiedName, identifiedEmail);
      return { ok: true, requested: res.requested, message: res.message };
    }
    return { ok: false, error: res.error };
  }, [cancelCustomerPlan, identifiedPhone, identifiedName, identifiedEmail, loadPortal]);

  function handleLogout(): void {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PHONE_STORAGE_KEY);
      window.localStorage.removeItem(NAME_STORAGE_KEY);
      window.localStorage.removeItem(EMAIL_STORAGE_KEY);
      window.localStorage.removeItem(PREFERRED_BARBER_STORAGE_KEY);
    }
    if (typeof document !== "undefined") {
      document.cookie = `${PHONE_STORAGE_KEY}=; path=/; max-age=0; SameSite=Lax`;
    }
    setClientBirthDate(null);
    setDismissedBirthdayBanner(false);
    setBirthdayInput("");
    setIdentifiedPhone(null);
    setIdentifiedName("");
    setIdentifiedEmail("");
    setPreferredBarberId(null);
    setClientPlanId(null);
    setClientPlanName(null);
    setClientSubscription(null);
    setClientCustomDetails(null);
    setClientAppointments([]);
    setReschedulingAppointment(null);
    setPhone("");
    setName("");
    setEmail("");
    setActiveTab("booking");
    setDrawerOpen(false);
  }

  const handleUpdatePreferredBarber = useCallback(
    async (barberId: string): Promise<void> => {
      setPreferredBarberId(barberId);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PREFERRED_BARBER_STORAGE_KEY, barberId);
      }
      if (identifiedPhone) {
        await postCustomerPreferredBarber(identifiedPhone, barberId);
      }
    },
    [identifiedPhone],
  );

  async function handlePhoneSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const parsed = customerPortalLookupSchema.safeParse({
      phone,
      name,
      email,
      preferredBarberId: loginSelectedBarberId,
    });
    if (!parsed.success) {
      setError(firstZodError(parsed.error));
      return;
    }
    await loadPortal(parsed.data.phone, parsed.data.name, parsed.data.email, loginSelectedBarberId);
  }

  const handleSaveBirthday = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!birthdayInput) return;
    setIsSavingBirthday(true);
    try {
      const ok = await mutateCustomerBirthDate(birthdayInput);
      if (ok) {
        setClientBirthDate(birthdayInput);
        setDismissedBirthdayBanner(true);
      }
    } catch {
      // Fallback silencioso
    } finally {
      setIsSavingBirthday(false);
    }
  };

  useEffect(() => {
    async function loadPublicPlans(): Promise<void> {
      try {
        const res = await fetch("/api/public/plans");
        if (res.ok) {
          const json = (await res.json()) as { ok: boolean; data?: Plan[] };
          if (Array.isArray(json.data) && json.data.length > 0) {
            setPortalPlans(json.data);
          }
        }
      } catch {
        // Fallback silencioso
      }
    }
    void loadPublicPlans();
  }, []);

  const activeAppointmentsCount = clientAppointments.filter(
    (a) => a.status === "agendado" || a.status === "confirmado",
  ).length;

  const effectiveBarberId = preferredBarberId || (activeBarbers[0]?.id ?? "senna");

  const resolvedPlans = useMemo(() => {
    const plans = portalPlans.length > 0 ? portalPlans : plansFromStore;
    return plans.filter((p) => (p.barberId ?? "senna") === effectiveBarberId);
  }, [portalPlans, plansFromStore, effectiveBarberId]);

  const clientPlan = useMemo(() => {
    if (!clientPlanId && !clientSubscription) return null;
    const found = resolvedPlans.find((p) => p.id === clientPlanId);
    if (found) return found;
    if (clientPlanId || clientSubscription) {
      const isCustom =
        Boolean(clientSubscription?.customCuts) ||
        Boolean(clientSubscription?.customBeards) ||
        Boolean(clientSubscription?.customEyebrows) ||
        clientPlanName?.toLowerCase().includes("personalizado") ||
        clientPlanId?.toLowerCase().includes("custom") ||
        clientPlanId?.toLowerCase().includes("personalizado");

      return {
        id: clientPlanId || clientSubscription?.planId || "plan-custom",
        name:
          clientPlanName ||
          clientSubscription?.planName ||
          (isCustom ? "Plano Personalizado" : "Plano de Assinatura"),
        description: isCustom ? "Frequência e benefícios sob medida" : "Assinatura ativa",
        price: clientSubscription?.amount ?? 0,
        cutsPerMonth: clientSubscription?.customCuts ?? null,
        benefits: [
          "Frequência e serviços sob medida",
          "Agendamentos inclusos a R$ 0,00 nas quantidades contratadas",
          "Agendamento prioritário e sem filas",
        ],
        active: true,
        customPrice: true,
        createdAt: clientSubscription?.createdAt || new Date().toISOString(),
      } as Plan;
    }
    return null;
  }, [clientPlanId, clientSubscription, resolvedPlans, clientPlanName]);

  const portalPixRenewalNeeded = useMemo(() => {
    if (!clientPlan || !clientSubscription) return false;
    const isPixOrManual =
      clientSubscription.paymentMethod === "pix_manual" ||
      clientSubscription.paymentMethod === "manual" ||
      !clientSubscription.paymentMethod;
    if (!isPixOrManual) return false;

    const cycle = getSubscriptionCycle(clientSubscription, clientSubscription.createdAt);
    const usage = calculatePlanQuotaUsage(
      clientPlan,
      clientAppointments,
      clientCustomDetails,
      cycle.endDate,
      cycle.startDate,
    );
    return usage.isFullyExhausted || usage.isCycleExpired;
  }, [clientPlan, clientSubscription, clientAppointments, clientCustomDetails]);

  if (initLoading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-4 bg-ink-950">
        <div aria-hidden className="tactical-grid pointer-events-none absolute inset-0" />
        <div className="relative flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-army-400 border-t-transparent" />
          <p className="text-xs text-zinc-400">Carregando portal do cliente…</p>
        </div>
      </div>
    );
  }

  // TELA 1: Tela de Login do Portal do Cliente (Idêntica à tela de login do gestor)
  if (!identifiedPhone) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink-950 p-4">
        <EnterpriseWatermark />
        <div aria-hidden className="tactical-grid absolute inset-0" />
        <div
          aria-hidden
          className="absolute -top-40 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-army-700/20 blur-[120px]"
        />

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="relative w-full max-w-md"
        >
          <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-ink-900/90 via-ink-950/95 to-ink-950 p-8 sm:p-9 backdrop-blur-2xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.08)] relative overflow-hidden">
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
              className="flex flex-col gap-6"
            >
              <motion.div
                variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                className="flex items-center gap-3.5"
              >
                <SennaBrand size="lg" />
              </motion.div>

              <motion.form
                variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                onSubmit={handlePhoneSubmit}
                className="flex flex-col gap-4"
                noValidate
              >
                <TextField
                  label="Nome Completo"
                  name="name"
                  type="text"
                  placeholder="Seu nome completo"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />

                <TextField
                  label="Telefone / WhatsApp"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="(11) 99999-0000"
                  maxLength={15}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                  required
                  autoFocus
                />

                <TextField
                  label="E-mail"
                  name="email"
                  type="email"
                  placeholder="seu@email.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />

                {/* Seleção do Barbeiro Favorito no Primeiro Login */}
                {activeBarbers.length > 1 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-300">
                        Barbeiro Favorito
                      </label>
                      <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                        Agenda Padrão
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {activeBarbers.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setLoginSelectedBarberId(b.id)}
                          className={cn(
                            "flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer",
                            loginSelectedBarberId === b.id
                              ? "border-army-500 bg-army-500/20 text-white shadow-[0_0_12px_rgba(118,143,69,0.3)] ring-1 ring-army-400/40"
                              : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                          )}
                        >
                          <Scissors className="h-3.5 w-3.5 text-army-400" />
                          {b.name}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-tight">
                      Você pode agendar com outros barbeiros sempre que necessitar.
                    </p>
                  </div>
                )}

                {error ? (
                  <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full h-12 rounded-xl bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 hover:to-army-400 text-white font-semibold shadow-lg shadow-army-950/70 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                  disabled={loading}
                >
                  <LogIn className="h-4 w-4" />
                  {loading ? "Entrando no Portal..." : "Entrar no Portal do Cliente"}
                </Button>

                <div className="flex items-center justify-center gap-1.5 pt-1 text-xs text-zinc-500 font-sans">
                  <ShieldCheck className="h-4 w-4 text-army-400" />
                  <span>Seus dados ficam salvos para acessos rápidos neste aparelho.</span>
                </div>

                <div className="pt-3 text-center border-t border-white/5 flex flex-col items-center gap-2">
                  <p className="text-[9px] font-mono text-zinc-600 select-none tracking-wider">
                    created by {BRAND_COMPANY.toLowerCase()} · {BRAND_EMAIL}
                  </p>
                </div>
              </motion.form>
            </motion.div>
          </div>

          <div className="mt-4">
            <InstallAppBanner />
          </div>
        </motion.div>
      </main>
    );
  }

  // TELA 2: Hub do Cliente com Shell Idêntico ao Dashboard da Gestão
  return (
    <div className="relative flex min-h-screen min-w-0 overflow-x-hidden bg-[#060806]">
      {/* Fundo Preto com Tom Sutil de Verde Militar — Idêntico ao Gestor */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 bg-[#060806]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% -10%, rgba(71, 87, 43, 0.12), transparent 60%), radial-gradient(circle at 100% 100%, rgba(35, 48, 22, 0.09), transparent 50%)",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none fixed -right-32 -top-32 h-96 w-96 rounded-full bg-army-700/10 blur-[130px] z-0" />
      <div aria-hidden="true" className="pointer-events-none fixed -left-32 -bottom-32 h-96 w-96 rounded-full bg-army-900/15 blur-[130px] z-0" />

      {/* Marca d'água corporativa de proveniência GRX Soluções Tech */}
      <EnterpriseWatermark />

      {/* Sidebar Desktop Sólida com transição fluida de largura */}
      <aside
        className={cn(
          "sticky top-0 z-30 hidden h-screen shrink-0 border-r border-army-900/40 bg-[#080b09] lg:block transition-[width] duration-300 ease-in-out",
          isSidebarCollapsed ? "w-[72px]" : "w-64",
        )}
      >
        <CustomerSidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          clientName={identifiedName}
          clientPhone={identifiedPhone}
          planName={clientPlanName}
          activeAppointmentsCount={activeAppointmentsCount}
          unreadNotificationsCount={realtime.unreadCount}
          onChangeNumber={handleLogout}
          onOpenProfile={() => setProfileModalOpen(true)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={toggleSidebar}
        />
      </aside>

      {/* Drawer Mobile Animado Idêntico à Gestão */}
      <AnimatePresence>
        {drawerOpen ? (
          <>
            <motion.button
              aria-label="Fechar menu"
              className="fixed inset-0 z-40 bg-black/90 backdrop-blur-md lg:hidden"
              onClick={() => setDrawerOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-army-800/40 bg-[#080b09] lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <CustomerSidebar
                activeTab={activeTab}
                onSelectTab={handleSelectTab}
                clientName={identifiedName}
                clientPhone={identifiedPhone}
                planName={clientPlanName}
                activeAppointmentsCount={activeAppointmentsCount}
                unreadNotificationsCount={realtime.unreadCount}
                onChangeNumber={handleLogout}
                onNavigate={() => setDrawerOpen(false)}
                onOpenProfile={() => {
                  setDrawerOpen(false);
                  setProfileModalOpen(true);
                }}
              />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div className="relative flex min-w-0 flex-1 flex-col overflow-x-hidden z-10">
        {/* Topbar Mobile Idêntica ao Gestor com Safe-Area */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-army-900/30 bg-[#070a08]/95 backdrop-blur-xl px-3.5 sm:px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top,0px))] shadow-sm lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen((open) => !open)}
              aria-label={drawerOpen ? "Fechar menu" : "Abrir menu"}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 active:scale-95"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div>
              <SennaBrand showEmblem={false} size="sm" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell
              realtime={realtime}
              recipientType="client"
              recipientId={identifiedPhone}
            />
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Abrir perfil"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-army-700 text-xs font-bold text-white border border-white/10 active:scale-95"
            >
              {identifiedName ? identifiedName.charAt(0).toUpperCase() : "C"}
            </button>
          </div>
        </header>

        {/* Topbar Desktop Idêntica ao Gestor */}
        <header className="sticky top-0 z-20 hidden lg:flex items-center justify-between border-b border-army-900/30 bg-[#070a08]/95 backdrop-blur-xl px-4 sm:px-6 lg:px-8 py-2.5 shadow-sm">
          <div className="flex items-center gap-3">
            {/* Toggle de barra lateral pelo cursor no desktop */}
            <button
              type="button"
              onClick={toggleSidebar}
              title={
                isSidebarCollapsed
                  ? "Expandir barra lateral (Ctrl + S)"
                  : "Recolher barra lateral (Ctrl + S)"
              }
              aria-label={
                isSidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"
              }
              className="flex items-center justify-center h-8 w-8 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-army-300 hover:border-army-700/60 hover:bg-army-950/50 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 cursor-pointer"
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />
              <span className="tracking-wide">PORTAL DO CLIENTE · {STUDIO_NAME}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell
              realtime={realtime}
              recipientType="client"
              recipientId={identifiedPhone}
            />
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Abrir perfil e notificações"
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1.5 pr-2.5 sm:pr-3 text-left transition-all hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 active:scale-95"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-army-700 text-xs font-bold text-white shadow-sm shrink-0">
                {identifiedName ? identifiedName.charAt(0).toUpperCase() : "C"}
              </div>
              <div className="hidden sm:block min-w-0 leading-tight">
                <p className="truncate text-xs font-semibold text-white max-w-[120px]">
                  {identifiedName || "Cliente"}
                </p>
                <p className="truncate text-[10px] text-zinc-400">Perfil & Alertas</p>
              </div>
            </button>
          </div>
        </header>

        {/* Área Principal de Conteúdo */}
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-hidden p-3.5 sm:p-6 lg:p-8 pb-36 sm:pb-32 lg:pb-10">
          {/* Banner de Instalação PWA no Celular (oculta automaticamente se já estiver instalado) */}
          <div className="mb-6">
            <InstallAppBanner />
          </div>

          {/* Banner de Captação de Aniversário para clientes sem data cadastrada */}
          {identifiedPhone && !clientBirthDate && !dismissedBirthdayBanner && (
            <div className="mb-6 rounded-2xl border border-white/10 bg-[#161a17] p-4 sm:p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in fade-in duration-300">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-army-500/20 text-army-400 border border-army-500/30 mt-0.5 shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                      Quando é seu aniversário?
                    </span>
                    <span className="rounded-full bg-army-500/20 border border-army-500/40 px-2 py-0.5 text-[9px] font-mono font-bold uppercase text-army-300">
                      Benefício
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400 leading-relaxed max-w-xl">
                    Cadastre sua data de nascimento para receber condições exclusivas e lembretes comemorativos no Studio Senna.
                  </p>
                </div>
              </div>
              <form onSubmit={handleSaveBirthday} className="flex flex-wrap items-center gap-2.5 w-full md:w-auto mt-2 md:mt-0">
                <input
                  type="date"
                  required
                  value={birthdayInput}
                  onChange={(e) => setBirthdayInput(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none focus:ring-1 focus:ring-army-400"
                />
                <Button
                  type="submit"
                  disabled={isSavingBirthday || !birthdayInput}
                  className="bg-army-600 hover:bg-army-500 text-white font-bold text-xs px-4 py-1.5 shadow-md"
                >
                  {isSavingBirthday ? "Salvando..." : "Salvar data"}
                </Button>
                <button
                  type="button"
                  onClick={() => setDismissedBirthdayBanner(true)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-colors"
                  title="Dispensar aviso"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {/* Banner Inteligente de Ativação de Notificações Push no Celular / PC */}
          {isPushNotificationSupported() && pushPermission === "default" && !dismissPushBanner && (
            <div className="mb-6 rounded-2xl border border-army-500/40 bg-gradient-to-r from-army-950/90 via-army-900/40 to-ink-950 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-army-950/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-300">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-army-500/20 text-army-400 border border-army-500/30 mt-0.5">
                  <Bell className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-army-300">
                      Avisos & Lembretes no seu Aparelho
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                    Ative as notificações para receber lembretes dos seus cortes, avisos de confirmação e comunicados direto na tela do seu celular.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                <Button
                  onClick={handleEnablePush}
                  disabled={pushLoading}
                  className="shrink-0 bg-army-600 hover:bg-army-500 text-white font-bold shadow-md text-xs px-4 py-2"
                >
                  <Bell className="h-4 w-4 mr-1.5" />
                  {pushLoading ? "Ativando..." : "Ativar Notificações"}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissPushBanner(true);
                    try {
                      localStorage.setItem("grx_push_banner_dismissed", "true");
                    } catch {}
                  }}
                  className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-300 hover:bg-white/5 transition-colors"
                  title="Dispensar aviso"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Banner de Confirmação de Assinatura Recorrente */}
          {checkoutSuccessMessage && (
            <div className="mb-6 rounded-2xl border border-emerald-600/40 bg-emerald-950/60 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-emerald-950/40 flex items-center justify-between gap-4 animate-in fade-in duration-300">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Check className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Assinatura Confirmada
                  </h4>
                  <p className="mt-0.5 text-xs text-zinc-200">
                    {checkoutSuccessMessage}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutSuccessMessage(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white transition-colors"
                title="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Banner de alerta de Renovação quando expirado */}
          {portalPixRenewalNeeded && activeTab !== "my_plan" && (
            <div className="mb-6 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-950/80 via-amber-900/40 to-ink-950 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-amber-950/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-300">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 mt-0.5">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Aviso de Renovação de Plano
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                    Seu plano atingiu o limite de cotas ou a vigência expirou. Renove agora para continuar agendando seus serviços inclusos a R$ 0,00.
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setActiveTab("plans")}
                className="shrink-0 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-bold shadow-md text-xs px-4 py-2"
              >
                <Sparkles className="h-4 w-4 mr-1.5 text-black" />
                Renovar Plano
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </div>
          )}

          {/* Banner de Escolha de Barbeiro Favorito para clientes já identificados */}
          {identifiedPhone && !preferredBarberId && activeBarbers.length > 1 && (
            <div className="mb-6 rounded-2xl border border-army-500/50 bg-gradient-to-r from-army-950 via-[#0e1611] to-ink-950 p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-army-950/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in fade-in duration-300">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-army-500/20 text-army-400 border border-army-500/30 mt-0.5 shadow-[0_0_12px_rgba(118,143,69,0.25)]">
                  <Scissors className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-army-300">
                      Selecione seu Barbeiro Favorito
                    </span>
                    <span className="rounded-full bg-army-500/20 border border-army-500/40 px-2 py-0.2 text-[9px] font-mono font-bold uppercase text-army-300">
                      Exclusivo
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                    Quem costuma cuidar do seu visual? Escolha seu profissional para priorizarmos a agenda dele nos seus agendamentos. Você poderá mudar isso quando quiser no seu perfil.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 flex-wrap">
                {activeBarbers.map((b) => (
                  <Button
                    key={b.id}
                    type="button"
                    onClick={() => void handleUpdatePreferredBarber(b.id)}
                    className="flex-1 md:flex-initial bg-army-600 hover:bg-army-500 text-white font-bold shadow-md text-xs px-4 py-2 cursor-pointer active:scale-95"
                  >
                    {b.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            {activeTab === "booking" && (
              <motion.div
                key="tab-booking"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <BookingWizard
                  initialClient={{
                    name: identifiedName,
                    phone: identifiedPhone,
                    preferredBarberId,
                  }}
                  preferredBarberId={preferredBarberId}
                  reschedulingAppointment={reschedulingAppointment}
                  onCancelReschedule={() => {
                    setReschedulingAppointment(null);
                    setActiveTab("appointments");
                  }}
                  onBookingSuccess={() => {
                    setReschedulingAppointment(null);
                    void handleBookingSuccess();
                  }}
                  onGoToAppointments={() => {
                    setReschedulingAppointment(null);
                    setActiveTab("appointments");
                  }}
                  onGoToPlans={() => {
                    setReschedulingAppointment(null);
                    setActiveTab(clientPlanId ? "my_plan" : "plans");
                  }}
                  hideSubscriptionBanner={Boolean(clientPlanId)}
                  hasActivePlan={Boolean(clientPlanId)}
                  clientPlanName={clientPlanName}
                  clientPlan={clientPlan}
                  customDetails={clientCustomDetails}
                />
              </motion.div>
            )}

            {activeTab === "appointments" && (
              <motion.div
                key="tab-appointments"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <CustomerAppointmentsTab
                  appointments={clientAppointments}
                  services={servicesFromStore}
                  clientPhone={identifiedPhone}
                  onGoToBooking={() => {
                    setReschedulingAppointment(null);
                    setActiveTab("booking");
                  }}
                  onStartReschedule={(appt) => {
                    setReschedulingAppointment(appt);
                    setActiveTab("booking");
                  }}
                  onCancelAppointment={handleCancelAppointment}
                  onConfirmAppointment={handleConfirmAppointment}
                />
              </motion.div>
            )}

            {activeTab === "my_plan" && (
              <motion.div
                key="tab-my-plan"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <CustomerMyPlanTab
                  plans={resolvedPlans}
                  clientPlanId={clientPlanId}
                  clientName={identifiedName}
                  clientPhone={identifiedPhone || ""}
                  subscription={clientSubscription}
                  appointments={clientAppointments}
                  onGoToBooking={() => setActiveTab("booking")}
                  onGoToPlans={() => setActiveTab("plans")}
                  onCancelPlan={handleCancelPlan}
                  onRefresh={async () => {
                    if (identifiedPhone) {
                      await loadPortal(identifiedPhone, identifiedName, identifiedEmail);
                    }
                  }}
                />
              </motion.div>
            )}

            {activeTab === "plans" && (
              <motion.div
                key="tab-plans"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <CustomerPlansTab
                  plans={resolvedPlans}
                  clientPlanId={clientPlanId}
                  clientName={identifiedName}
                  clientPhone={identifiedPhone || undefined}
                  clientEmail={identifiedEmail || undefined}
                  barbers={activeBarbers}
                  selectedBarberId={effectiveBarberId}
                  onSelectBarber={handleUpdatePreferredBarber}
                />
              </motion.div>
            )}

            {activeTab === "notifications" && (
              <motion.div
                key="tab-notifications"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <CustomerNotificationsTab
                  realtime={realtime}
                  onNavigateToBooking={() => setActiveTab("booking")}
                  onNavigateToAppointments={() => setActiveTab("appointments")}
                  onNavigateToPlans={() => setActiveTab(clientPlanId ? "my_plan" : "plans")}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Rodapé Institucional GRX Soluções Tech */}
          <EnterprisePageFooter />
        </main>

        {/* Barra de Navegação Móvel do Cliente — Idêntica ao Gestor */}
        <CustomerMobileNavBar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onOpenMenu={() => setDrawerOpen(true)}
          activeAppointmentsCount={activeAppointmentsCount}
          hasPlan={Boolean(clientPlanId || clientSubscription)}
        />
      </div>

      {/* Pop-up de Perfil do Cliente & Alertas no Celular */}
      <CustomerProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        clientName={identifiedName}
        clientPhone={identifiedPhone || ""}
        planName={clientPlanName}
        quotaRemaining={
          clientCustomDetails
            ? {
                cutsRemaining: clientCustomDetails.cuts ?? null,
                beardsRemaining: clientCustomDetails.beards ?? null,
              }
            : null
        }
        onChangeNumber={handleLogout}
        realtime={realtime}
        preferredBarberId={preferredBarberId}
        onUpdatePreferredBarber={handleUpdatePreferredBarber}
        barbers={barbersFromStore}
      />
    </div>
  );
}
