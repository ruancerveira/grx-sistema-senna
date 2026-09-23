"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Link2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function subscribeNoop(): () => void {
  return () => undefined;
}

function bookingUrlClient(): string {
  return `${window.location.origin}/agendar`;
}

function bookingUrlServer(): string {
  return "";
}

export function BookingLinkCard(): ReactNode {
  const url = useSyncExternalStore(subscribeNoop, bookingUrlClient, bookingUrlServer);
  const [copied, setCopied] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function copyLink(): Promise<void> {
    if (url.length === 0) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Falha ao copiar o link de agendamento.", error);
    }
  }

  const whatsappHref =
    url.length > 0
      ? `https://wa.me/?text=${encodeURIComponent(`Marque seu horário: ${url}`)}`
      : undefined;

  return (
    <Card interactive className="p-4 sm:p-5">
      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-widest text-army-400">
            Link para agendamentos
          </p>
          <p className="text-sm text-zinc-300">
            Copie e envie no WhatsApp, Instagram ou recado. O cliente marca sozinho, sem entrar no
            sistema.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:max-w-xl lg:justify-end">
          <p
            className="min-w-0 truncate rounded-lg border border-white/10 bg-ink-900/80 px-3 py-2 font-mono text-xs text-zinc-400"
            title={url.length > 0 ? url : undefined}
          >
            {url.length > 0 ? url : "Carregando link…"}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              onClick={() => void copyLink()}
              disabled={url.length === 0}
              aria-label="Copiar link para agendamentos"
            >
              {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
            <Button
              variant="outline"
              disabled={whatsappHref === undefined}
              onClick={() => {
                if (whatsappHref) window.open(whatsappHref, "_blank", "noopener,noreferrer");
              }}
              aria-label="Enviar link no WhatsApp"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
