"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Download, Monitor, Share, PlusSquare, Check, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

/**
 * Banner de instalação PWA exclusivo para o painel do gestor.
 * Quando instalado, o app abre em "/" (dashboard) em vez de "/agendar" (portal cliente).
 */
export function InstallManagerAppBanner(): ReactNode {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);
  const [showIosModal, setShowIosModal] = useState<boolean>(false);
  const [installed, setInstalled] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const checkStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (checkStandalone) {
      setIsStandalone(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleMobile = /iphone|ipad|ipod/.test(ua);
    setIsIos(isAppleMobile);

    const handleBeforeInstallPrompt = (e: Event): void => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = (): void => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick(): Promise<void> {
    if (isIos) {
      setShowIosModal(true);
      return;
    }

    if (!deferredPrompt) {
      setShowIosModal(true);
      return;
    }

    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  }

  if (isStandalone || installed || dismissed) {
    return null;
  }

  return (
    <>
      <div className="rounded-2xl border border-army-500/30 bg-gradient-to-r from-army-950/80 via-ink-900/90 to-army-950/60 p-3.5 sm:p-4 backdrop-blur-xl shadow-lg shadow-army-950/40 flex items-center justify-between gap-3 animate-in fade-in duration-300">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-army-600/20 text-army-400 border border-army-500/30">
            <Monitor className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              Instalar Painel do Gestor
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              Acesse o painel de gestão direto da tela inicial
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            onClick={() => void handleInstallClick()}
            className="h-8 rounded-lg bg-army-600 hover:bg-army-500 text-white font-medium text-xs px-3 shadow-md shadow-army-900/50 flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Instalar</span>
          </Button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dispensar aviso de instalação"
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Modal explicativo para iOS Safari ou navegadores sem API direta */}
      <AnimatePresence>
        {showIosModal ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setShowIosModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              className="relative w-full max-w-sm rounded-3xl border border-white/10 bg-ink-900/95 p-6 backdrop-blur-2xl shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-army-800 text-army-300">
                    <Download className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Instalar Painel do Gestor</h3>
                    <p className="text-[11px] text-zinc-400">Adicione o painel à tela de início</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIosModal(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
                <Monitor className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  Certifique-se de que você está na <strong>tela do painel</strong> (não no portal do cliente) antes de instalar.
                </span>
              </div>

              <div className="space-y-3 pt-2 text-xs text-zinc-300">
                <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white font-bold text-[11px]">
                    1
                  </div>
                  <div>
                    <p className="font-semibold text-white">Toque no botão de Compartilhar</p>
                    <p className="text-zinc-400 text-[11px] mt-0.5">
                      No Safari (barra inferior do iPhone) ou no menu dos 3 pontinhos no Chrome.
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-army-300">
                      <Share className="h-3 w-3" />
                      <span>Ícone de Compartilhar</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white font-bold text-[11px]">
                    2
                  </div>
                  <div>
                    <p className="font-semibold text-white">Adicionar à Tela de Início</p>
                    <p className="text-zinc-400 text-[11px] mt-0.5">
                      Role as opções para baixo e toque em &quot;Adicionar à Tela de Início&quot;.
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-army-300">
                      <PlusSquare className="h-3 w-3" />
                      <span>Adicionar à Tela de Início</span>
                    </div>
                  </div>
                </div>
              </div>

              <Button
                size="lg"
                onClick={() => setShowIosModal(false)}
                className="w-full rounded-xl bg-army-600 hover:bg-army-500 text-white font-semibold text-xs"
              >
                <Check className="h-4 w-4 mr-1.5" />
                Entendi
              </Button>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
