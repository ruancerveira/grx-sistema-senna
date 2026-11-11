"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNavBar } from "@/components/layout/mobile-nav-bar";
import { AxonFab } from "@/components/axon/axon-fab";
import { PageSkeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { useRealtimeNotifications } from "@/lib/notifications/use-realtime-notifications";
import { SennaBrand } from "@/components/ui/senna-brand";
import { EnterpriseWatermark, EnterprisePageFooter } from "@/components/ui/enterprise-watermark";
import { STUDIO_NAME } from "@/lib/brand";
import { useBarberStore, useStoreReady } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ValuesVisibilityProvider, ToggleValuesButton } from "@/components/ui/values-visibility";

/**
 * Shell do dashboard: guarda de sessão + sidebar fixa (desktop)
 * e drawer animado (mobile). Todas as abas são renderizadas dentro
 * deste layout, compartilhando o mesmo store — é isso que faz as
 * telas "conversarem" entre si.
 */
export default function DashboardLayout({ children }: { children: ReactNode }): ReactNode {
  const router = useRouter();
  const pathname = usePathname();
  const ready = useStoreReady();
  const session = useBarberStore((s) => s.session);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  const managerEmail = session?.email || "caiomiranda979@gmail.com";
  const realtime = useRealtimeNotifications("manager", managerEmail);

  // Carrega preferência persistida de colapso do sidebar
  useEffect(() => {
    try {
      const saved = localStorage.getItem("senna_sidebar_collapsed");
      if (saved !== null) {
        setIsSidebarCollapsed(saved === "true");
      }
    } catch {
      // Ignora erro de acesso ao localStorage
    }
  }, []);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("senna_sidebar_collapsed", String(next));
      } catch {
        // Ignora erro de acesso ao localStorage
      }
      return next;
    });
  };

  // Atalho de Teclado Global: Ctrl + S (ou Cmd + S no macOS) para alternar o sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        e.stopPropagation();
        toggleSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    if (ready && session === null) {
      if (pathname === "/") {
        // Se quem acessa a raiz não tem sessão de gestor, direciona para o Portal do Cliente (/agendar)
        // Isso resolve imediatamente para clientes que já haviam instalado o PWA anteriormente.
        router.replace("/agendar");
      } else {
        // Se tentou acessar diretamente rota restrita do gestor (/agendamentos, /financeiro, etc.), redireciona para login
        router.replace("/login");
      }
    }
  }, [ready, session, pathname, router]);

  if (!ready || session === null) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6 lg:p-10">
        <PageSkeleton />
      </div>
    );
  }

  return (
    <ValuesVisibilityProvider>
    <div className="relative flex min-h-screen min-w-0 max-w-full overflow-x-hidden bg-[#060806]">
      {/* Background e Orbs de Iluminação — Isolados com overflow-hidden para não estufar a lateral direita */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#060806]">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% -10%, rgba(71, 87, 43, 0.12), transparent 60%), radial-gradient(circle at 100% 100%, rgba(35, 48, 22, 0.09), transparent 50%)",
          }}
        />
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-army-700/10 blur-[130px]" />
        <div className="absolute -left-32 -bottom-32 h-96 w-96 rounded-full bg-army-900/15 blur-[130px]" />
      </div>

      {/* Marca d'água corporativa de proveniência GRX Soluções Tech */}
      <EnterpriseWatermark />

      {/* Sidebar desktop sólida com transição fluida de largura */}
      <aside
        className={cn(
          "sticky top-0 z-30 hidden h-screen shrink-0 border-r border-army-900/40 bg-[#080b09] lg:block transition-[width] duration-300 ease-in-out",
          isSidebarCollapsed ? "w-[72px]" : "w-64"
        )}
      >
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={toggleSidebar}
          onOpenProfile={() => router.push("/configuracoes?tab=perfil")}
        />
      </aside>

      {/* Drawer mobile */}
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
              <Sidebar
                onNavigate={() => setDrawerOpen(false)}
                onOpenProfile={() => {
                  setDrawerOpen(false);
                  router.push("/configuracoes?tab=perfil");
                }}
              />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div
        className={cn(
          "relative flex min-w-0 flex-1 flex-col z-10",
          pathname === "/axon" ? "h-[100dvh] overflow-hidden" : "min-h-screen",
        )}
      >
        {/* Topbar sólida militar — com respeito a safe-area no mobile */}
        {pathname !== "/axon" ? (
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-army-900/30 bg-[#070a08]/95 backdrop-blur-xl px-3.5 sm:px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top,0px))] shadow-sm">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen((open) => !open)}
                aria-label={drawerOpen ? "Fechar menu" : "Abrir menu"}
                className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 active:scale-95 lg:hidden"
              >
                {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <div className="lg:hidden">
                <SennaBrand showEmblem={false} size="sm" />
              </div>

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
                className="hidden lg:flex items-center justify-center h-8 w-8 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-army-300 hover:border-army-700/60 hover:bg-army-950/50 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 cursor-pointer"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Ações Rápidas: Sino de Notificações em Tempo Real + Avatar do Perfil */}
            <div className="flex items-center gap-2.5">
              <ToggleValuesButton />
              <NotificationBell
                realtime={realtime}
                recipientType="manager"
                recipientId={managerEmail}
              />
              <Link
                href="/configuracoes?tab=perfil"
                aria-label="Abrir perfil e configurações"
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1.5 pr-2.5 sm:pr-3 text-left transition-all hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 active:scale-95"
              >
                <div className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-army-700 text-xs font-bold text-white shadow-sm overflow-hidden shrink-0">
                  {session?.avatarUrl ? (
                    <img
                      src={session.avatarUrl}
                      alt={session.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    session?.name ? session.name.charAt(0).toUpperCase() : "G"
                  )}
                </div>
                <div className="hidden sm:block min-w-0 leading-tight">
                  <p className="truncate text-xs font-semibold text-white max-w-[120px]">
                    {session?.name ?? "Gestor"}
                  </p>
                  <p className="truncate text-[10px] text-zinc-400">Configurações</p>
                </div>
              </Link>
            </div>
          </header>
        ) : null}

        <main
          className={cn(
            "w-full flex-1 min-w-0 flex flex-col",
            pathname === "/axon"
              ? "h-full max-w-none p-0 overflow-hidden"
              : "mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 lg:pb-10",
          )}
        >
          <motion.div
            key={pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className={cn(
              "w-full min-w-0 flex-1 flex flex-col",
              pathname === "/axon" ? "h-full" : undefined,
            )}
          >
            {children}
          </motion.div>

          {/* Rodapé Institucional GRX Soluções Tech em todas as abas */}
          {pathname !== "/axon" ? <EnterprisePageFooter /> : null}
        </main>
      </div>

      {/* Barra de Navegação Inferior Ergonômica para Smartphone */}
      <MobileNavBar
        onOpenMenu={() => setDrawerOpen(true)}
        onOpenAxon={() => router.push("/axon")}
      />

      {/* Copiloto Axon IA Flutuante e Widget Arrastável (oculto na página dedicada /axon) */}
      {pathname !== "/axon" ? (
        <div className="hidden lg:block">
          <AxonFab isOpen={pathname === "/axon"} onOpen={() => router.push("/axon")} />
        </div>
      ) : null}
    </div>
    </ValuesVisibilityProvider>
  );
}
