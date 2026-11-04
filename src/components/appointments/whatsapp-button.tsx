"use client";

import type { ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import { formatISODate } from "@/lib/utils";

export interface AppointmentWhatsAppProps {
  phone: string | null | undefined;
  clientName: string;
  date: string;
  time: string;
  serviceName?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Normaliza número de telefone para o padrão WhatsApp internacional E.164 brasileiro:
 * 55 + DDD (2 dígitos) + 9 dígitos (celular) ou 8 dígitos (fixo).
 */
export function normalizePhoneForWhatsApp(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;

  // Se já tiver DDI do Brasil (55) com 12 ou 13 dígitos
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  // Se tiver DDD + número (10 ou 11 dígitos), prefixa com 55
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

/**
 * Gera URL oficial do WhatsApp com mensagem amigável de confirmação.
 */
export function buildAppointmentWhatsAppUrl(params: {
  phone: string | null | undefined;
  clientName: string;
  date: string;
  time: string;
  serviceName?: string;
}): string | null {
  const cleanPhone = normalizePhoneForWhatsApp(params.phone);
  if (!cleanPhone) return null;

  const dateFormatted = formatISODate(params.date);
  const serviceSuffix = params.serviceName ? ` para ${params.serviceName}` : "";

  const message = `Olá, ${params.clientName.trim()}! Passando para confirmar seu agendamento no dia ${dateFormatted} às ${params.time}${serviceSuffix}. Qualquer dúvida ou necessidade de ajuste, estamos à disposição! 💈`;

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function AppointmentWhatsAppButton({
  phone,
  clientName,
  date,
  time,
  serviceName,
  size = "sm",
  className = "",
}: AppointmentWhatsAppProps): ReactNode {
  const url = buildAppointmentWhatsAppUrl({ phone, clientName, date, time, serviceName });

  if (!url) {
    return null;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Confirmar agendamento com ${clientName} no WhatsApp`}
      aria-label={`Confirmar horário com ${clientName} via WhatsApp`}
      className={`inline-flex items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-950/30 text-emerald-400 hover:bg-emerald-900/50 hover:text-emerald-200 transition-all active:scale-95 shadow-sm ${
        size === "sm" ? "h-8 px-2 text-xs gap-1.5" : "h-9 px-3 text-sm gap-2"
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <MessageCircle className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
      <span className="font-medium">WhatsApp</span>
    </a>
  );
}
