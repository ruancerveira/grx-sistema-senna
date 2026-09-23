"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CalendarCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Service } from "@/lib/types";
import { formatBRL, formatISODate } from "@/lib/utils";

interface BookingConfirmationProps {
  name: string;
  service: Service;
  date: string;
  time: string;
  onReset: () => void;
  hasActivePlan?: boolean;
  isCovered?: boolean;
  isRescheduled?: boolean;
}

export function BookingConfirmation({
  name,
  service,
  date,
  time,
  onReset,
  hasActivePlan = false,
  isCovered = false,
  isRescheduled = false,
}: BookingConfirmationProps): ReactNode {
  const router = useRouter();
  const firstName = name.trim().split(/\s+/)[0] ?? "você";

  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 24 }}
      className="shiny-border rounded-2xl p-8 text-center"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-army-800/70 text-army-200">
        <CalendarCheck2 className="h-7 w-7" aria-hidden />
      </div>
      <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">
        {isRescheduled ? `Horário remarcado, ${firstName}!` : `Horário reservado, ${firstName}!`}
      </h2>
      <p className="mt-2 text-sm text-zinc-400">
        {isRescheduled
          ? "Seu agendamento foi transferido com sucesso para a nova data e horário."
          : isCovered
          ? "Seu agendamento está 100% coberto pelo seu plano ativo. Compareça no horário marcado!"
          : hasActivePlan
            ? "Este serviço não está incluso no seu plano. Pagamento do valor avulso diretamente no salão."
            : "Compareça no horário marcado. Pagamento do corte avulso diretamente no salão."}
      </p>
      <dl className="mx-auto mt-6 max-w-sm space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Serviço</dt>
          <dd className="font-medium text-white">{service.name}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Quando</dt>
          <dd className="font-medium text-white">
            {formatISODate(date)} às {time}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Duração</dt>
          <dd className="font-medium text-white">{service.durationMin} min</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Valor</dt>
          <dd className="font-medium">
            {isCovered ? (
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                R$ 0,00
                <span className="text-[11px] font-normal text-emerald-300/80">(Incluso no Plano)</span>
              </span>
            ) : (
              <span className="text-army-300">{formatBRL(service.price)}</span>
            )}
          </dd>
        </div>
      </dl>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button variant="secondary" onClick={onReset}>
          Agendar outro horário
        </Button>
        {!hasActivePlan && (
          <Button onClick={() => router.push("/agendar?tab=plans")}>Ver planos</Button>
        )}
      </div>
    </motion.section>
  );
}
