"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { X, CalendarDays, Clock, MessageCircle } from "lucide-react";
import { todayISO } from "@/lib/utils";

interface AgendaClosureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (payload: { date: string; startTime: string; endTime: string; reason: string }) => Promise<void>;
}

export function AgendaClosureModal({ isOpen, onClose, onConfirm }: AgendaClosureModalProps) {
  const [date, setDate] = useState(() => todayISO());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !startTime || !endTime) return;
    setIsSubmitting(true);
    try {
      await onConfirm({ date, startTime, endTime, reason });
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal open={isOpen} title="Fechar Agenda" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col max-h-[85vh]">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-300">
                <CalendarDays className="h-4 w-4" /> Data
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-md border border-white/10 bg-zinc-900/50 px-3 py-2.5 text-white shadow-sm focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Clock className="h-4 w-4" /> Início
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-md border border-white/10 bg-zinc-900/50 px-3 py-2.5 text-white shadow-sm focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
                />
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Clock className="h-4 w-4" /> Fim
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-md border border-white/10 bg-zinc-900/50 px-3 py-2.5 text-white shadow-sm focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-300">
              <MessageCircle className="h-4 w-4" /> Observação para Clientes (Opcional)
            </label>
            <p className="mb-2 text-xs text-zinc-500">
              Se preenchido, enviaremos um aviso para todos os clientes informando sobre o fechamento.
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Estaremos fechados para reforma..."
              className="w-full resize-none rounded-md border border-white/10 bg-zinc-900/50 px-3 py-2.5 text-white shadow-sm placeholder:text-zinc-500 focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-white/10 p-6 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? "Fechando..." : "Confirmar Fechamento"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
