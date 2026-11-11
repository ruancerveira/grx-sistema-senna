"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import "./axon-ia.css";
import type { ActionCard, CopilotResponse } from "@/lib/axon/types";
import { AxonActionCard } from "@/components/axon/axon-action-card";
import { AxonMarkdown } from "@/components/axon/axon-markdown";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  ArrowUp,
  Trash2,
  Search,
  Copy,
  Check,
  ChevronDown,
  Sun,
  Moon,
  Plus,
  PanelLeft,
  MessageSquare,
  X,
  TrendingUp,
  Package,
  Users,
  Calendar,
  ShieldAlert,
  DollarSign,
  Scissors,
  Layers,
} from "lucide-react";

export type AxonModelId = "Axon 5.2 High" | "Axon 5.2 Medium" | "Axon 5.2 Low";

interface AxonModelOption {
  id: AxonModelId;
  label: string;
  badge: string;
  description: string;
}

const AXON_MODELS: AxonModelOption[] = [
  {
    id: "Axon 5.2 High",
    label: "Axon 5.2 High",
    badge: "Profundo",
    description: "Raciocínio analítico avançado, DRE e simulação de combos estratégicos",
  },
  {
    id: "Axon 5.2 Medium",
    label: "Axon 5.2 Medium",
    badge: "Equilibrado",
    description: "Respostas rápidas e precisas para gestão, despesas e estoque",
  },
  {
    id: "Axon 5.2 Low",
    label: "Axon 5.2 Low",
    badge: "Ultra Rápido",
    description: "Consultas diretas e baixa latência para tarefas operacionais",
  },
];

const QUICK_PROMPTS = [
  {
    label: "Curva ABC & LTV",
    prompt: "Qual é o diagnóstico da Curva ABC e quem são os clientes de maior LTV na base?",
    icon: Users,
  },
  {
    label: "Simular Combo",
    prompt: "Como precificar um combo de 2 cortes e 2 barbas mantendo margem segura?",
    icon: Scissors,
  },
  {
    label: "Lançar Despesa",
    prompt: "Quero lançar uma despesa de R$ 350 para manutenção de máquinas da barbearia.",
    icon: DollarSign,
  },
  {
    label: "Break-Even & DRE",
    prompt: "Qual meu ponto de equilíbrio (Break-Even) e faturamento total consolidado?",
    icon: TrendingUp,
  },
  {
    label: "Ocupação Terça/Quarta",
    prompt: "Como está a ocupação dos horários de terça e quarta-feira na agenda?",
    icon: Calendar,
  },
  {
    label: "Estoque & Compras",
    prompt: "Quais produtos de bar ou insumos estão em nível crítico de estoque?",
    icon: Package,
  },
];

interface ChatMessage {
  id: string;
  sender: "user" | "axon";
  text: string;
  actionCard?: ActionCard | null;
  timestamp: string;
  tier?: "HIGH" | "MEDIUM" | "LOW";
  model?: AxonModelId;
  reapSummary?: { r_reconhece: string; e_explora: string; a_analisa: string; p_pergunta: string } | null;
  isHumanHandoff?: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
}

const STORAGE_KEY = "axon_barber_chats_v2";
const THEME_KEY = "axon_barber_theme";
const MODEL_KEY = "axon_selected_model";

const DEFAULT_SESSION: ChatSession = {
  id: "chat_init",
  title: "Nova conversa",
  createdAt: Date.now(),
  messages: [],
};

export default function AxonAssistantPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSession[]>([DEFAULT_SESSION]);
  const [currentSessionId, setCurrentSessionId] = useState<string>("chat_init");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [railOpen, setRailOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inicializa rail aberta apenas no desktop
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setRailOpen(true);
    }
  }, []);

  // Seleção de Modelo
  const [selectedModel, setSelectedModel] = useState<AxonModelId>("Axon 5.2 High");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // 1. Inicializa sessões, modelo e tema do localStorage com proteção de hidratação
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY) as "dark" | "light" | null;
      if (savedTheme) setTheme(savedTheme);

      const savedModel = localStorage.getItem(MODEL_KEY) as AxonModelId | null;
      if (savedModel && AXON_MODELS.some((m) => m.id === savedModel)) {
        setSelectedModel(savedModel);
      }

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ChatSession[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sanitized: ChatSession[] = parsed.map((s) => ({
            ...s,
            messages: s.messages.map((m) => {
              if (m.sender === "axon" && !m.tier) {
                const modelStr = m.model?.toLowerCase() || "";
                const inferredTier: "HIGH" | "MEDIUM" | "LOW" = modelStr.includes("high")
                  ? "HIGH"
                  : modelStr.includes("medium")
                  ? "MEDIUM"
                  : "LOW";
                return {
                  ...m,
                  tier: inferredTier,
                  model: m.model || (inferredTier === "HIGH" ? "Axon 5.2 High" : inferredTier === "MEDIUM" ? "Axon 5.2 Medium" : "Axon 5.2 Low"),
                };
              }
              return m;
            }),
          }));
          setSessions(sanitized);
          setCurrentSessionId(sanitized[0].id);
          setIsHydrated(true);
          return;
        }
      }
    } catch {
      // Ignora erro de storage
    }

    const initialSession: ChatSession = {
      id: `chat_${Date.now()}`,
      title: "Nova conversa",
      createdAt: Date.now(),
      messages: [],
    };
    setSessions([initialSession]);
    setCurrentSessionId(initialSession.id);
    setIsHydrated(true);
  }, []);

  // Fecha menu do modelo ao clicar fora
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Salva no localStorage somente APÓS hidratação concluída
  useEffect(() => {
    if (!isHydrated) return;
    if (sessions.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
      } catch {
        // Ignora
      }
    }
  }, [sessions, isHydrated]);

  const activeSession: ChatSession =
    sessions.find((s) => s.id === currentSessionId) || sessions[0] || DEFAULT_SESSION;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages, loading]);

  function selectModel(modelId: AxonModelId) {
    setSelectedModel(modelId);
    setModelMenuOpen(false);
    try {
      localStorage.setItem(MODEL_KEY, modelId);
    } catch {
      // Ignora
    }
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignora
    }
  }

  function toggleHistory() {
    setRailOpen((prev) => !prev);
  }

  function newChat() {
    const newSession: ChatSession = {
      id: `chat_${Date.now()}`,
      title: "Nova conversa",
      createdAt: Date.now(),
      messages: [],
    };
    setSessions((prev) => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setInput("");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setRailOpen(false);
    }
  }

  function selectChat(id: string) {
    setCurrentSessionId(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setRailOpen(false);
    }
  }

  function deleteChat(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const filtered = sessions.filter((s) => s.id !== id);
    if (filtered.length === 0) {
      newChat();
    } else {
      setSessions(filtered);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      } catch {
        // Ignora
      }
      if (currentSessionId === id) {
        setCurrentSessionId(filtered[0].id);
      }
    }
  }

  async function handleSend(textToSend: string) {
    const text = textToSend.trim();
    if (!text || loading || !activeSession) return;

    // Trava de forma imutável o modelo e o tier selecionado no momento deste envio
    const activeModel = selectedModel;
    const modelStr = activeModel.toLowerCase();
    const activeTier: "HIGH" | "MEDIUM" | "LOW" = modelStr.includes("high")
      ? "HIGH"
      : modelStr.includes("medium")
      ? "MEDIUM"
      : "LOW";

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      tier: activeTier,
      model: activeModel,
    };

    const isFirst = activeSession.messages.length === 0;
    const newTitle = isFirst ? (text.length > 28 ? `${text.slice(0, 28)}...` : text) : activeSession.title;

    setSessions((prev) => {
      const updated = prev.map((s) => {
        if (s.id === activeSession.id) {
          return {
            ...s,
            title: newTitle,
            messages: [...s.messages, userMsg],
          };
        }
        return s;
      });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignora erro de quota
      }
      return updated;
    });

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setLoading(true);

    try {
      const previousMessages = (activeSession?.messages ?? []).map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

      const res = await fetch("/api/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text,
          model: activeModel,
          messages: previousMessages,
        }),
      });

      const data: CopilotResponse = await res.json();
      if (!res.ok) {
        throw new Error((data as unknown as { error?: string }).error || "Falha na comunicação com a Axon IA.");
      }

      const axonMsg: ChatMessage = {
        id: `axon_${Date.now()}`,
        sender: "axon",
        text: data.message,
        actionCard: data.action_card,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        tier: activeTier,
        model: activeModel,
        reapSummary: data.reap_summary,
        isHumanHandoff: Boolean(data.is_human_handoff || data.type === "transbordo_humano"),
      };

      setSessions((prev) => {
        const updated = prev.map((s) => {
          if (s.id === activeSession.id) {
            return {
              ...s,
              messages: [...s.messages, axonMsg],
            };
          }
          return s;
        });
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignora erro de quota
        }
        return updated;
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Instabilidade temporária";
      const errorMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        sender: "axon",
        text: `Ocorreu uma instabilidade: ${msg}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        tier: activeTier,
        model: activeModel,
      };
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === activeSession.id) {
            return {
              ...s,
              messages: [...s.messages, errorMsg],
            };
          }
          return s;
        }),
      );
    } finally {
      setLoading(false);
    }
  }

  function handleCopy(id: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function handleInputResize(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend(input);
    }
  }

  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return sessions;
    const q = searchQuery.toLowerCase();
    return sessions.filter((s) => s.title.toLowerCase().includes(q));
  }, [sessions, searchQuery]);

  return (
    <div className="view" id="view-ai-assistant">
      <div className="axon-shell axon-page" data-axon-theme={theme} data-axon-root="page">
        {/* 1. SIDEBAR LATERAL / HISTÓRICO DE CONVERSAS */}
        <aside className={`axon-rail ${railOpen ? "is-open" : ""}`} data-axon-history>
          {/* Logo Oficial Axon IA Aprimorada */}
          <div className="axon-rail-brand">
            <div className="axon-rail-brand-container">
              <div className="axon-rail-brand-img-wrap">
                <img
                  src="/assets/axon-brand-logo.png?v=20260911_axon_core"
                  alt="AXON IA"
                  className="axon-rail-brand-img"
                />
              </div>
              <div className="axon-rail-brand-pill">
                <span className="axon-rail-brand-dot" />
                <span className="axon-rail-brand-status">INTELIGÊNCIA ARTIFICIAL</span>
              </div>
            </div>
          </div>

          <div className="axon-rail-top">
            <button
              type="button"
              className="axon-btn-new"
              onClick={newChat}
              aria-label="Nova conversa"
            >
              <Plus className="h-4 w-4 text-army-400" />
              <span>Nova conversa</span>
            </button>
            <button
              type="button"
              className="axon-icon-btn"
              title="Alternar tema"
              onClick={toggleTheme}
              aria-label="Alternar tema"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              className="axon-icon-btn lg:hidden ml-auto"
              title="Fechar histórico"
              onClick={() => setRailOpen(false)}
              aria-label="Fechar histórico"
            >
              <X className="h-4 w-4 text-zinc-300" />
            </button>
          </div>

          {/* Campo de Busca no Histórico */}
          <div className="axon-rail-search">
            <div className="axon-rail-search-wrap">
              <Search className="axon-rail-search-icon" />
              <input
                type="text"
                placeholder="Buscar conversas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="axon-rail-label-row">
            <span className="axon-rail-label-text">
              <span className="axon-rail-dot" />
              Conversas Recentes
            </span>
            <span className="axon-rail-badge">{filteredSessions.length}</span>
          </div>

          {/* Lista dinâmica de conversas */}
          <div className="axon-history-list" data-axon-history-list>
            {filteredSessions.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--axon-muted)] flex flex-col items-center gap-2">
                <MessageSquare className="h-5 w-5 opacity-30" />
                <span>Nenhuma conversa encontrada.</span>
              </div>
            ) : (
              filteredSessions.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectChat(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectChat(item.id);
                    }
                  }}
                  className={`axon-history-item ${item.id === currentSessionId ? "is-active" : ""}`}
                >
                  <MessageSquare className="h-3.5 w-3.5 opacity-50 shrink-0 mr-2" />
                  <span className="truncate">{item.title || "Nova conversa"}</span>
                  <button
                    type="button"
                    title="Excluir conversa"
                    className="axon-history-delete"
                    onClick={(e) => deleteChat(item.id, e)}
                    aria-label="Excluir"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Rodapé Tático de Status do Motor */}
          <div className="axon-rail-status-foot">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-army-400 animate-pulse shadow-[0_0_6px_rgba(148,171,98,0.8)]" />
              <span className="text-[11px] font-mono font-medium text-zinc-300">AXON Core v5.2</span>
            </div>
            <span className="text-[9.5px] font-mono font-bold tracking-wider text-army-400 uppercase px-2 py-0.5 rounded-full bg-army-500/10 border border-army-500/30">
              OPERACIONAL
            </span>
          </div>
        </aside>

        {/* Backdrop escuro no mobile ao abrir a rail de histórico */}
        {railOpen ? (
          <div
            className="axon-rail-backdrop lg:hidden"
            onClick={() => setRailOpen(false)}
            aria-hidden="true"
          />
        ) : null}

        {/* 2. ÁREA PRINCIPAL DO CHAT */}
        <div className="axon-main">
          {/* BARRA SUPERIOR (TOPBAR INTEGRADA ENCLAVE) */}
          <header className="axon-topbar">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                className="axon-icon-btn text-zinc-300 hover:text-white"
                title="Voltar ao Painel"
                onClick={() => router.push("/")}
                aria-label="Voltar ao Painel"
              >
                <ArrowLeft className="h-4 w-4 text-army-400" />
              </button>

              <button
                type="button"
                className="axon-icon-btn"
                title="Alternar histórico"
                onClick={toggleHistory}
                aria-label="Alternar histórico"
              >
                <PanelLeft className="h-4 w-4" />
              </button>

              <div className="axon-topbar-title">
                <img src="/assets/axon-brand-emblem.png?v=20261111" alt="AXON" className="w-5 h-5 object-contain drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                <span>AXON</span>
              </div>
            </div>

            <div className="axon-topbar-actions">
              <button
                type="button"
                className="axon-icon-btn"
                title="Alternar tema"
                onClick={toggleTheme}
                aria-label="Alternar tema"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                className="axon-icon-btn"
                title="Nova conversa"
                onClick={newChat}
                aria-label="Nova conversa"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* ÁREA DE CONVERSA E MENSAGENS */}
          <div className="axon-chat">
            {/* Thread de mensagens */}
            <div className="axon-messages" data-axon-messages id="ai-chat-messages">
              {!activeSession || activeSession.messages.length === 0 ? (
                <div className="axon-gemini-hero w-full flex flex-col items-center justify-center">
                  {/* Esfumaçado Verde estilo Gemini */}
                  <div className="axon-gemini-smoke-glow" aria-hidden="true" />
                  <div className="axon-gemini-smoke-core" aria-hidden="true" />

                  <h1 className="axon-gemini-title mb-10">Como posso te ajudar hoje?</h1>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl relative z-10 px-4">
                    {QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void handleSend(item.prompt)}
                        className="flex items-center gap-4 rounded-2xl border border-white/5 bg-white/5 backdrop-blur-md p-4 transition-all duration-300 hover:border-army-500/40 hover:bg-army-900/30 hover:shadow-[0_0_20px_rgba(118,143,69,0.15)] active:scale-[0.98] text-left group"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/40 text-army-400 group-hover:bg-army-500/20 group-hover:text-army-300 transition-colors">
                          <item.icon className="h-5 w-5" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold text-zinc-200 group-hover:text-white transition-colors">{item.label}</span>
                          <span className="text-xs text-zinc-500 truncate mt-0.5 group-hover:text-zinc-400 transition-colors">{item.prompt}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                (activeSession?.messages ?? []).map((msg) => (
                  <div key={msg.id} className="w-full">
                    {msg.sender === "user" ? (
                      /* BALÃO DO USUÁRIO — ESTILO EXATO DA REFERÊNCIA */
                      <div className="flex flex-col items-end w-full mb-5">
                        <div className="flex items-center gap-1.5 mb-1.5 pr-1 select-none">
                          <span className="text-[11px] font-semibold text-zinc-300">Você</span>
                          <div className="w-5 h-5 rounded-full bg-[#0c120f] border border-army-500/40 flex items-center justify-center text-[8.5px] font-bold text-army-300 shadow-[0_0_8px_rgba(118,143,69,0.3)]">
                            Você
                          </div>
                        </div>
                        <div className="axon-bubble-user">
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      /* RESPOSTA DA AXON — ESTILO EXATO ORIGINAL */
                      <div className="flex items-start gap-3 w-full mb-6">
                        <div className="w-8 h-8 rounded-full bg-[#0a0d0b] border border-emerald-400/40 shadow-[0_0_14px_rgba(16,185,129,0.3)] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                          <img src="/assets/axon-brand-emblem.png?v=20261111" alt="AXON" className="w-6 h-6 object-contain" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className="text-[13.5px] font-bold text-white tracking-wide">AXON</span>
                            <span className="rounded-full border border-army-500/30 bg-army-500/10 px-2 py-0.5 font-mono text-[9px] font-bold text-army-300">
                              {msg.tier || (msg.model?.toLowerCase().includes("high") ? "HIGH" : msg.model?.toLowerCase().includes("medium") ? "MEDIUM" : "LOW")}
                            </span>
                          </div>

                          {msg.actionCard && (
                            <div className="mb-3">
                              <AxonActionCard
                                id={`card_${msg.id}`}
                                card={msg.actionCard}
                                compact
                              />
                            </div>
                          )}

                          <div className="axon-ia-stream">
                            <AxonMarkdown content={msg.text} />
                          </div>

                          <div className="flex items-center gap-3 mt-2 text-[11px] text-zinc-500 opacity-80 hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              className="axon-tool-btn"
                              onClick={() => handleCopy(msg.id, msg.text)}
                              title="Copiar resposta"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-army-400" />
                                  <span>Copiado!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                            <span className="text-[10px] text-zinc-500 font-mono">{msg.timestamp}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}

              {/* ANIMAÇÃO DE DOWNLOAD TECNOLÓGICA & CLEAN */}
              {loading && (
                <div className="flex items-start gap-3 w-full mb-6">
                  <div className="w-8 h-8 rounded-full bg-[#0a0d0b] border border-emerald-400/40 shadow-[0_0_14px_rgba(16,185,129,0.3)] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                    <img src="/assets/axon-brand-emblem.png?v=20261111" alt="AXON" className="w-6 h-6 object-contain animate-pulse" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[13.5px] font-bold text-white tracking-wide">AXON</span>
                      <span className="rounded-full border border-army-500/30 bg-army-500/10 px-2 py-0.5 font-mono text-[9px] font-bold text-army-300">
                        {selectedModel.toLowerCase().includes("high") ? "HIGH" : selectedModel.toLowerCase().includes("medium") ? "MEDIUM" : "LOW"}
                      </span>
                      <span className="ml-1 text-[10px] font-mono text-army-400 uppercase tracking-wider animate-pulse">
                        SINCRONIZANDO
                      </span>
                    </div>

                    <div className="axon-download-box">
                      <div className="axon-download-header">
                        <div className="axon-download-title">
                          <span className="h-2 w-2 rounded-full bg-army-400 animate-ping" />
                          <span>Baixando Raciocínio Neural</span>
                        </div>
                        <span className="axon-download-speed">
                          {selectedModel} • 24.8 MB/s
                        </span>
                      </div>

                      <div className="axon-download-bar-track">
                        <div className="axon-download-bar-fill" />
                      </div>

                      <div className="axon-download-meta">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--axon-accent)] animate-pulse" />
                          Processando sinapses e base vetorial...
                        </span>
                        <span className="font-mono">LATÊNCIA: 12ms</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* 3. COMPOSER (BARRA DE DIGITAÇÃO COM SELETOR DE MODELO INTEGRADO) */}
            <div className="axon-composer">
              <div className="axon-composer-card">
                <textarea
                  ref={textareaRef}
                  className="axon-input"
                  id="axon-page-input"
                  placeholder="Pergunte à AXON ou envie uma instrução de gestão..."
                  rows={1}
                  value={input}
                  onChange={handleInputResize}
                  onKeyDown={handleKeyDown}
                />

                <div className="axon-composer-toolbar">
                  {/* Seletor de Modelo Integrado na Barra de Chat */}
                  <div className="relative shrink-0" ref={modelMenuRef}>
                    <button
                      type="button"
                      onClick={() => setModelMenuOpen((prev) => !prev)}
                      className="axon-composer-model-pill"
                      aria-expanded={modelMenuOpen}
                      title="Selecionar modelo de IA"
                    >
                      <span>{selectedModel}</span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 text-zinc-400 transition-transform duration-150",
                          modelMenuOpen && "rotate-180",
                        )}
                      />
                    </button>

                    {modelMenuOpen && (
                      <div className="axon-model-menu-up">
                        <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 border-b border-white/5 mb-1">
                          Modelos Axon 5.2
                        </div>
                        {AXON_MODELS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => selectModel(m.id)}
                            className={cn(
                              "axon-model-opt",
                              selectedModel === m.id && "is-selected",
                            )}
                          >
                            <div className="axon-model-opt-title">
                              <span>{m.label}</span>
                              <span className="text-[9.5px] font-mono opacity-60">
                                {m.badge}
                              </span>
                            </div>
                            <span className="axon-model-opt-desc">{m.description}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-zinc-500 select-none hidden sm:inline">
                      Shift + Enter para pular linha
                    </span>
                    <button
                      type="button"
                      className="axon-send-arrow"
                      data-axon-send
                      disabled={!input.trim() || loading}
                      onClick={() => void handleSend(input)}
                      aria-label="Enviar"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
              <p className="axon-disclaimer">
                AXON 5.2 • Inteligência Estratégica & Financeira para Barbearias Senna
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
