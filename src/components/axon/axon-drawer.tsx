"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Bot,
  Send,
  Sparkles,
  Loader2,
  RefreshCw,
  TrendingUp,
  Package,
  Users,
  Calendar,
  ShieldCheck,
} from "lucide-react";
import type { ActionCard, CopilotResponse } from "@/lib/axon/types";
import { AxonActionCard } from "@/components/axon/axon-action-card";
import { cn } from "@/lib/utils";

interface ChatMessage {
  readonly id: string;
  readonly sender: "user" | "axon";
  readonly text: string;
  readonly actionCard?: ActionCard | null;
  readonly timestamp: string;
}

interface AxonDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onPendingCountChanged?: () => void;
}

const QUICK_PROMPTS = [
  { label: "Lucro & Caixa", prompt: "Qual meu faturamento total e lucro líquido atual?", icon: TrendingUp },
  { label: "Estoque Crítico", prompt: "Quais itens de bar ou insumos estão em nível crítico de estoque?", icon: Package },
  { label: "Clientes Sumidos", prompt: "Quais clientes frequentes estão sumidos há mais de 30 dias?", icon: Users },
  { label: "Ocupação Terça", prompt: "Como está a ocupação dos horários de terça e quarta-feira?", icon: Calendar },
];

export function AxonDrawer({ isOpen, onClose, onPendingCountChanged }: AxonDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "initial",
      sender: "axon",
      text: "Olá! Sou a AXON, sua Copiloto de Gestão e Decisão da Barbearia. Estou conectada aos fatos em tempo real do seu negócio. Como posso gerar lucro para você hoje?",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [proactiveRunning, setProactiveRunning] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, messages]);

  async function sendMessage(textToSend: string) {
    if (!textToSend.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: "user",
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: userMsg.text }),
      });

      const data: CopilotResponse = await res.json();
      if (!res.ok) {
        throw new Error((data as any).error || "Erro ao consultar Oráculo.");
      }

      const axonMsg: ChatMessage = {
        id: data.id || `axon_${Date.now()}`,
        sender: "axon",
        text: data.message,
        actionCard: data.action_card,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, axonMsg]);
      if (data.action_card && onPendingCountChanged) {
        onPendingCountChanged();
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: "axon",
          text: `Desculpe, ocorreu uma instabilidade momentânea: ${err.message}`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function triggerProactiveRun() {
    setProactiveRunning(true);
    try {
      const res = await fetch("/api/copilot/proactive/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun: false }),
      });
      const data = await res.json();
      if (res.ok && data.actionCard) {
        setMessages((prev) => [
          ...prev,
          {
            id: `proactive_${Date.now()}`,
            sender: "axon",
            text: `Rodada Proativa Executada! O agente identificou uma oportunidade operacional: ${data.decision.reasoning}`,
            actionCard: data.actionCard,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        if (onPendingCountChanged) onPendingCountChanged();
      }
    } catch {
      // Ignora
    } finally {
      setProactiveRunning(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop escuro opaco */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md"
          />

          {/* Drawer Lateral 100% Opaco */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 350, damping: 35 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-army-700/40 bg-[#080b09] text-white shadow-2xl"
          >
            {/* Header Sólido com Estética High-Tech */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0c100d] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-army-500/50 bg-army-500/10 text-army-400">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold leading-none text-white">AXON</h3>
                  <p className="mt-1 font-mono text-[10px] text-zinc-400">
                    Copiloto de Decisões • Barbearia Senna
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="Disparar varredura proativa agora"
                  disabled={proactiveRunning}
                  onClick={triggerProactiveRun}
                  className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={cn("h-4 w-4", proactiveRunning && "animate-spin text-army-400")} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar"
                  className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quick Chips Prompts */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/5 bg-ink-900/40 px-3 py-2 scrollbar-none">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendMessage(item.prompt)}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-all hover:border-army-500/50 hover:bg-army-500/10 hover:text-army-300 active:scale-95"
                >
                  <item.icon className="h-3 w-3 text-army-400" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {/* Lista de Mensagens */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    msg.sender === "user" ? "items-end" : "items-start",
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl p-3.5 text-xs leading-relaxed",
                      msg.sender === "user"
                        ? "rounded-tr-sm bg-army-600/90 text-white shadow-lg shadow-army-950/40"
                        : "rounded-tl-sm border border-white/10 bg-ink-900/90 text-zinc-200 shadow-md",
                    )}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {/* Action Card embutido se houver */}
                    {msg.actionCard ? (
                      <div className="mt-3">
                        <AxonActionCard
                          id={msg.id}
                          card={msg.actionCard}
                          onDecided={() => {
                            if (onPendingCountChanged) onPendingCountChanged();
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                  <span className="px-1 font-mono text-[10px] text-zinc-500">{msg.timestamp}</span>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-ink-900/50 p-3 text-xs text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin text-army-400" />
                  <span>Axon está analisando os fatos da barbearia...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Rodapé e Input */}
            <div className="border-t border-white/10 bg-[#0c100d] p-3">
              <div className="relative flex items-center">
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Pergunte ao Oráculo Axon... (ex: Lucro da semana)"
                  className="w-full resize-none rounded-xl border border-white/10 bg-ink-950 px-3.5 py-2.5 pr-11 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none focus:ring-1 focus:ring-army-400"
                />
                <button
                  type="button"
                  disabled={!input.trim() || loading}
                  onClick={() => void sendMessage(input)}
                  className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-lg bg-army-500 text-white transition-all hover:bg-army-400 active:scale-95 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between px-1 font-mono text-[10px] text-zinc-500">
                <span>Pressione Enter para enviar</span>
                <span className="flex items-center gap-1 text-army-400/80">
                  <ShieldCheck className="h-3 w-3" /> Governança HITL Ativa
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
