"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import "./axon-ia.css";
import type { ActionCard, CopilotResponse } from "@/lib/axon/types";
import { AxonActionCard } from "@/components/axon/axon-action-card";
import { AxonMarkdown } from "@/components/axon/axon-markdown";
import ClaudeChatInput, {
  AXON_DEFAULT_MODELS,
  type AxonModelId,
  type ClaudeChatInputPayload,
} from "@/components/ui/claude-style-chat-input";
import {
  Trash2,
  Search,
  Copy,
  Check,
  Sun,
  Moon,
  Plus,
  PanelLeft,
  X,
  TrendingUp,
  Package,
  Users,
  Calendar,
  DollarSign,
  Scissors,
  Zap,
  Pin,
  ChevronDown,
  SlidersHorizontal,
  FolderKanban,
  Shapes,
  Code2,
  Briefcase,
} from "lucide-react";

export type { AxonModelId };

const EMBLEM_SRC = "/assets/axon-brand-emblem.png?v=20261111_pure3d";

const QUICK_PROMPTS = [
  {
    label: "Curva ABC & LTV",
    tag: "BI",
    prompt: "Qual é o diagnóstico da Curva ABC e quem são os clientes de maior LTV na base?",
    icon: Users,
  },
  {
    label: "Simular Combo",
    tag: "PRICING",
    prompt: "Como precificar um combo de 2 cortes e 2 barbas mantendo margem segura?",
    icon: Scissors,
  },
  {
    label: "Lançar Despesa",
    tag: "FIN",
    prompt: "Quero lançar uma despesa de R$ 350 para manutenção de máquinas da barbearia.",
    icon: DollarSign,
  },
  {
    label: "Break-Even & DRE",
    tag: "DRE",
    prompt: "Qual meu ponto de equilíbrio (Break-Even) e faturamento total consolidado?",
    icon: TrendingUp,
  },
  {
    label: "Ocupação Agenda",
    tag: "AGENDA",
    prompt: "Como está a ocupação dos horários de terça e quarta-feira na agenda?",
    icon: Calendar,
  },
  {
    label: "Estoque & Compras",
    tag: "OPS",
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
  reapSummary?: {
    r_reconhece: string;
    e_explora: string;
    a_analisa: string;
    p_pergunta: string;
  } | null;
  isHumanHandoff?: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  pinned?: boolean;
  messages: ChatMessage[];
}

interface PendingInsightItem {
  id: string;
  title: string;
  summary: string;
  severity: string;
  action_card?: ActionCard | null;
}

const STORAGE_KEY = "axon_barber_chats_v2";
const THEME_KEY = "axon_barber_theme";
const MODEL_KEY = "axon_selected_model";

const DEFAULT_SESSION: ChatSession = {
  id: "chat_init",
  title: "Nova conversa",
  createdAt: 0,
  pinned: false,
  messages: [],
};

export default function AxonAssistantPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSession[]>([DEFAULT_SESSION]);
  const [currentSessionId, setCurrentSessionId] = useState<string>("chat_init");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [railOpen, setRailOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [greeting, setGreeting] = useState("Bom dia");
  const [selectedModel, setSelectedModel] = useState<AxonModelId>("Axon 5.2 High");
  const [isHydrated, setIsHydrated] = useState(false);

  // Estados das opções avançadas da Sidebar
  const [pendingInsights, setPendingInsights] = useState<PendingInsightItem[]>([]);
  const [hitlExpanded, setHitlExpanded] = useState(false);
  const [playbooksExpanded, setPlaybooksExpanded] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [runningProactive, setRunningProactive] = useState(false);
  const [proactiveFeedback, setProactiveFeedback] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchPendingInsights = useCallback(async () => {
    try {
      const res = await fetch("/api/copilot/insights/pending");
      if (!res.ok) return;
      const data = (await res.json()) as { insights?: PendingInsightItem[] };
      if (Array.isArray(data.insights)) {
        setPendingInsights(data.insights);
      }
    } catch {
      // Silencioso em caso de offline
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (window.innerWidth >= 1024) {
        setRailOpen(true);
      }
      const currentHour = new Date().getHours();
      if (currentHour >= 12 && currentHour < 18) {
        setGreeting("Boa tarde");
      } else if (currentHour >= 18 || currentHour < 5) {
        setGreeting("Boa noite");
      } else {
        setGreeting("Bom dia");
      }
    }
    void fetchPendingInsights();
  }, [fetchPendingInsights]);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY) as "dark" | "light" | null;
      if (savedTheme) {
        setTheme(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      } else {
        document.documentElement.classList.add("dark");
      }

      const savedModel = localStorage.getItem(MODEL_KEY) as AxonModelId | null;
      if (savedModel && AXON_DEFAULT_MODELS.some((m) => m.id === savedModel)) {
        setSelectedModel(savedModel);
      }

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ChatSession[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sanitized: ChatSession[] = parsed.map((s) => ({
            ...s,
            pinned: Boolean(s.pinned),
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
                  model:
                    m.model ||
                    (inferredTier === "HIGH"
                      ? "Axon 5.2 High"
                      : inferredTier === "MEDIUM"
                      ? "Axon 5.2 Medium"
                      : "Axon 5.2 Low"),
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
      pinned: false,
      messages: [],
    };
    setSessions([initialSession]);
    setCurrentSessionId(initialSession.id);
    setIsHydrated(true);
  }, []);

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
    try {
      localStorage.setItem(MODEL_KEY, modelId);
    } catch {
      // Ignora
    }
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next === "dark");
    }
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
      pinned: false,
      messages: [],
    };
    setSessions((prev) => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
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

  function togglePinChat(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)),
    );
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

  async function handleRunProactiveCycle() {
    if (runningProactive) return;
    setRunningProactive(true);
    setProactiveFeedback(null);
    try {
      const res = await fetch("/api/copilot/proactive/run", {
        method: "POST",
      });
      const data = (await res.json()) as { generated_count?: number };
      await fetchPendingInsights();
      setHitlExpanded(true);
      setProactiveFeedback(
        `Varredura concluída (${data.generated_count ?? 0} alertas ativos)`,
      );
      setTimeout(() => setProactiveFeedback(null), 4000);
    } catch {
      setProactiveFeedback("Falha ao executar ciclo proativo");
    } finally {
      setRunningProactive(false);
    }
  }

  function openInsightInChat(insight: PendingInsightItem) {
    const insightMsg: ChatMessage = {
      id: insight.id,
      sender: "axon",
      text: `### 🔔 Decisão Pendente: ${insight.title}\n\n${insight.summary}\n\nAvalie o cartão de decisão abaixo para autorizar ou rejeitar a operação com segurança (HITL).`,
      actionCard: insight.action_card || null,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      tier: "HIGH",
      model: "Axon 5.2 High",
    };

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === activeSession.id) {
          return {
            ...s,
            title: s.messages.length === 0 ? insight.title.slice(0, 28) : s.title,
            messages: [...s.messages, insightMsg],
          };
        }
        return s;
      }),
    );
  }

  async function handleSend(textToSend: string, modelOverride?: AxonModelId) {
    const text = textToSend.trim();
    if (!text || loading || !activeSession) return;

    const activeModel = modelOverride ?? selectedModel;
    if (modelOverride && modelOverride !== selectedModel) {
      selectModel(modelOverride);
    }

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
    const newTitle = isFirst
      ? text.length > 28
        ? `${text.slice(0, 28)}...`
        : text
      : activeSession.title;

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
        throw new Error(
          (data as unknown as { error?: string }).error ||
            "Falha na comunicação com a Axon IA.",
        );
      }

      const axonMsg: ChatMessage = {
        id: data.id || `axon_${Date.now()}`,
        sender: "axon",
        text: data.message,
        actionCard: data.action_card,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        tier: activeTier,
        model: activeModel,
        reapSummary: data.reap_summary,
        isHumanHandoff: Boolean(
          data.is_human_handoff || data.type === "transbordo_humano",
        ),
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

  function handleClaudeInputSend(payload: ClaudeChatInputPayload) {
    const effectiveModel = payload.isThinkingEnabled
      ? ("Axon 5.2 High" as AxonModelId)
      : payload.model;
    void handleSend(payload.message, effectiveModel);
  }

  function handleCopy(id: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const filteredSessions = useMemo(() => {
    const base = !searchQuery.trim()
      ? sessions
      : sessions.filter((s) =>
          s.title.toLowerCase().includes(searchQuery.toLowerCase()),
        );
    return [...base].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }, [sessions, searchQuery]);

  const isEmptyChat = !activeSession || activeSession.messages.length === 0;

  return (
    <div className={theme === "dark" ? "dark" : ""}>
      <div className="flex h-screen w-full overflow-hidden bg-[#F5F2EB] dark:bg-[#202123] text-text-100 font-sans transition-colors duration-200">
        {/* 1. SIDEBAR LATERAL — MODELO CLAUDE ADAPTADO ÀS FONTES E CORES AXON AI */}
        <aside
          className={`${
            railOpen ? "w-72 translate-x-0" : "w-0 -translate-x-full overflow-hidden"
          } fixed inset-y-0 left-0 z-40 lg:static flex flex-col border-r border-[#DDD8CC] dark:border-[#242623] bg-[#EDE9DF] dark:bg-[#141514] transition-all duration-200 shrink-0 select-none`}
        >
          {/* TOPO: ÍCONE DE RECOLHER + NOME DA MARCA EM SERIF */}
          <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setRailOpen(false)}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#73726C] dark:text-[#9CA399] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                title="Recolher barra lateral"
              >
                <PanelLeft className="h-4 w-4 lg:block hidden" />
                <X className="h-4 w-4 lg:hidden block" />
              </button>
              <span className="font-serif text-[21px] font-medium tracking-tight text-[#1F1E1D] dark:text-[#ECECEC] leading-none">
                Axon
              </span>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#73726C] dark:text-[#9CA399] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              title="Alternar tema Claro/Escuro"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-[#94ab62]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#5b7134]" />
              )}
            </button>
          </div>

          {/* NAVEGAÇÃO PRINCIPAL (MODELO CLAUDE: CRIAR, PROJETOS, ARTEFATOS, CODE, PERSONALIZAÇÃO) */}
          <div className="px-2.5 pt-1 pb-3 space-y-0.5">
            {/* Botão Principal: + Criar */}
            <button
              type="button"
              onClick={newChat}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-[#E1DDD2] dark:bg-[#2A2C29] hover:bg-[#D7D2C5] dark:hover:bg-[#323531] text-[#1F1E1D] dark:text-[#ECECEC] text-[13.5px] font-medium transition-colors text-left mb-1"
            >
              <Plus className="h-4 w-4 text-[#5b7134] dark:text-[#94ab62] shrink-0" />
              <span>Criar</span>
            </button>

            {/* Item: Projetos (Command Center / KPIs) */}
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-[#1F211F] text-[#3D3D3A] dark:text-[#D4D4D0] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] text-[13.5px] transition-colors text-left"
            >
              <span className="flex items-center gap-3 min-w-0">
                <FolderKanban className="h-4 w-4 text-[#73726C] dark:text-[#9CA399] shrink-0" />
                <span className="truncate">Projetos</span>
              </span>
            </button>

            {/* Item: Artefatos (Playbooks & Diagnósticos) */}
            <button
              type="button"
              onClick={() => setPlaybooksExpanded((prev) => !prev)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-[#1F211F] text-[13.5px] transition-colors text-left ${
                playbooksExpanded
                  ? "bg-black/5 dark:bg-[#1F211F] text-[#1F1E1D] dark:text-[#ECECEC]"
                  : "text-[#3D3D3A] dark:text-[#D4D4D0] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC]"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Shapes className="h-4 w-4 text-[#73726C] dark:text-[#9CA399] shrink-0" />
                <span className="truncate">Artefatos</span>
              </span>
              {playbooksExpanded && (
                <ChevronDown className="h-3.5 w-3.5 text-[#73726C] dark:text-[#9CA399]" />
              )}
            </button>

            {playbooksExpanded && (
              <div className="pl-9 pr-2 py-1 space-y-0.5">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSend(item.prompt)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-[#3D3D3A] dark:text-[#B4B4B4] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-[#1F211F] transition-colors text-left disabled:opacity-50"
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="text-[10px] font-mono text-[#5b7134] dark:text-[#94ab62]">
                      {item.tag}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Item: Code + Pill lateral adaptada às cores do sistema */}
            <button
              type="button"
              onClick={() => void handleRunProactiveCycle()}
              disabled={runningProactive}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-[#1F211F] text-[#3D3D3A] dark:text-[#D4D4D0] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] text-[13.5px] transition-colors text-left disabled:opacity-60"
            >
              <span className="flex items-center gap-3 min-w-0">
                <Code2 className="h-4 w-4 text-[#73726C] dark:text-[#9CA399] shrink-0" />
                <span className="truncate">Code</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#5b7134]/15 dark:bg-[#768f45]/18 text-[#5b7134] dark:text-[#94ab62] border border-[#5b7134]/30 dark:border-[#768f45]/35 shrink-0">
                {runningProactive ? "Auditando..." : "Motor R.E.A.P"}
              </span>
            </button>

            {/* Item: Personalização (Guardrails & HITL) */}
            <button
              type="button"
              onClick={() => setHitlExpanded((prev) => !prev)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-black/5 dark:hover:bg-[#1F211F] text-[13.5px] transition-colors text-left ${
                hitlExpanded
                  ? "bg-black/5 dark:bg-[#1F211F] text-[#1F1E1D] dark:text-[#ECECEC]"
                  : "text-[#3D3D3A] dark:text-[#D4D4D0] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC]"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Briefcase className="h-4 w-4 text-[#73726C] dark:text-[#9CA399] shrink-0" />
                <span className="truncate">Personalização</span>
              </span>
              {pendingInsights.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-[#768f45]/20 text-[#5b7134] dark:text-[#94ab62]">
                  {pendingInsights.length}
                </span>
              )}
            </button>

            {hitlExpanded && (
              <div className="pl-9 pr-2 py-1 space-y-1">
                {pendingInsights.length === 0 ? (
                  <div className="px-2 py-1.5 text-[11px] text-[#73726C] dark:text-[#8A8A88] flex items-center justify-between">
                    <span>Guardrails ativos (≥20%)</span>
                    <button
                      type="button"
                      onClick={() => void handleRunProactiveCycle()}
                      className="text-[11px] font-medium text-[#5b7134] dark:text-[#94ab62] hover:underline"
                    >
                      Escanear
                    </button>
                  </div>
                ) : (
                  pendingInsights.map((ins) => (
                    <button
                      key={ins.id}
                      type="button"
                      onClick={() => openInsightInChat(ins)}
                      className="w-full text-left rounded-md px-2.5 py-1.5 text-xs text-[#3D3D3A] dark:text-[#D4D4D0] hover:bg-black/5 dark:hover:bg-[#1F211F] transition-colors truncate"
                    >
                      • {ins.title}
                    </button>
                  ))
                )}
              </div>
            )}

            {proactiveFeedback && (
              <div className="mx-2 mt-1 px-2.5 py-1.5 rounded-md bg-[#768f45]/15 border border-[#768f45]/35 text-[11px] text-[#47572b] dark:text-[#b8c98e]">
                {proactiveFeedback}
              </div>
            )}
          </div>

          {/* CABEÇALHO DA LISTA: "Conversas e tarefas" + ÍCONE DE FILTRO */}
          <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
            <span className="text-[12px] font-normal text-[#73726C] dark:text-[#8A8A88]">
              Conversas e tarefas
            </span>
            <button
              type="button"
              onClick={() => setSearchExpanded((prev) => !prev)}
              className="p-1 rounded-md text-[#73726C] dark:text-[#8A8A88] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              title="Filtrar conversas"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>

          {searchExpanded && (
            <div className="px-3 pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#73726C] dark:text-[#8A8A88] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Filtrar conversas..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-bg-300 dark:border-[#2C2E2B] bg-white dark:bg-[#1B1C1B] pl-8 pr-7 py-1 text-xs text-[#1F1E1D] dark:text-[#ECECEC] placeholder:text-[#8A8A88] outline-none focus:border-[#768f45]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8A88] hover:text-[#ECECEC]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* LISTA CONTÍNUA COM MARCADOR CIRCULAR VAZADO "o" (EXATAMENTE COMO NO MODELO) */}
          <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-0.5 custom-scrollbar">
            {filteredSessions.length === 0 ? (
              <div className="px-3 py-4 text-xs text-[#73726C] dark:text-[#8A8A88]">
                Nenhuma conversa encontrada.
              </div>
            ) : (
              filteredSessions.map((item) => {
                const isActive = item.id === currentSessionId;
                return (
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
                    className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-[13.5px] cursor-pointer transition-colors ${
                      isActive
                        ? "bg-[#E1DDD2] dark:bg-[#232522] text-[#1F1E1D] dark:text-[#ECECEC] font-medium"
                        : "text-[#3D3D3A] dark:text-[#C4C4C0] hover:bg-black/5 dark:hover:bg-[#1C1E1C] hover:text-[#1F1E1D] dark:hover:text-[#ECECEC]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-2 h-2 rounded-full border shrink-0 transition-colors ${
                          isActive
                            ? "border-[#5b7134] dark:border-[#94ab62] bg-[#5b7134]/25 dark:bg-[#94ab62]/25"
                            : item.pinned
                            ? "border-[#768f45] bg-[#768f45]"
                            : "border-[#8A8A88]/70 dark:border-[#6B6B65] group-hover:border-[#5b7134] dark:group-hover:border-[#94ab62]"
                        }`}
                      />
                      <span className="truncate leading-snug">
                        {item.title || "Sem título"}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 pl-1">
                      <button
                        type="button"
                        title={item.pinned ? "Desafixar" : "Fixar conversa"}
                        onClick={(e) => togglePinChat(item.id, e)}
                        className={`p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 ${
                          item.pinned
                            ? "text-[#768f45]"
                            : "text-[#8A8A88] hover:text-[#94ab62]"
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Excluir conversa"
                        onClick={(e) => deleteChat(item.id, e)}
                        className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-[#8A8A88] hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* 2. ÁREA PRINCIPAL */}
        <div className="flex-1 flex flex-col min-w-0 h-full">
          {/* TOPBAR PRINCIPAL DE ALTO CONTRASTE */}
          <header className="flex items-center justify-between px-4 py-2.5 border-b border-[#DDD8CC] dark:border-[#2A2C2A] bg-[#F1EDE4] dark:bg-[#18191A]">
            <div className="flex items-center gap-2.5 min-w-0">
              {!railOpen && (
                <button
                  type="button"
                  onClick={toggleHistory}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#D8D3C7] dark:border-[#2E302E] bg-[#FAF8F3] dark:bg-[#222524] text-[#3F3F46] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-white hover:border-[#768f45]/50 transition-colors shrink-0"
                  title="Expandir menu lateral"
                >
                  <PanelLeft className="h-4 w-4 text-[#768f45]" />
                </button>
              )}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative flex items-center justify-center w-7 h-7 shrink-0">
                  <span
                    className="absolute -inset-1 rounded-full bg-radial from-[#d4af37]/30 via-[#10b981]/15 to-transparent blur-xs pointer-events-none"
                    aria-hidden="true"
                  />
                  <img
                    src={EMBLEM_SRC}
                    alt="AXON AI"
                    className="relative w-7 h-7 object-contain brightness-110 contrast-115 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)]"
                  />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                    {activeSession?.title || "AXON Oráculo"}
                  </span>
                  <span className="hidden md:inline-flex items-center gap-1 rounded-md border border-[#768f45]/40 bg-[#768f45]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3f4f22] dark:text-[#d8e6b5] shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
                    {selectedModel}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#768f45]/45 bg-[#768f45]/15 text-[#3f4f22] dark:text-[#d8e6b5] hover:bg-[#768f45]/25 transition-colors"
              >
                <Zap className="h-3.5 w-3.5 text-[#768f45] dark:text-[#b8c98e]" />
                <span>Command Center</span>
              </button>
              <button
                type="button"
                onClick={newChat}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3C7] dark:border-[#2E302E] bg-[#FAF8F3] dark:bg-[#222524] text-xs font-medium text-[#27272A] dark:text-[#E4E4E7] hover:border-[#768f45]/50 transition-colors"
                title="Nova conversa"
              >
                <Plus className="h-3.5 w-3.5 text-[#768f45]" />
                <span className="hidden sm:inline">Novo</span>
              </button>
            </div>
          </header>

          {/* CONTEÚDO: HERO INICIAL (COM SÍMBOLO AXON EM ALTO CONTRASTE DIRETAMENTE SOBRE O FUNDO) OU THREAD */}
          {isEmptyChat ? (
            <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center p-4">
              {/* Greeting Section com Símbolo AXON AI puro e contrastado em relação ao fundo */}
              <div className="w-full max-w-3xl mb-8 sm:mb-10 text-center animate-fade-in">
                <div className="relative w-32 h-32 mx-auto mb-5 flex items-center justify-center">
                  {/* Halo de contraste dourado/esmeralda suave atrás do emblema (sem caixa quadrada) */}
                  <div
                    className="absolute -inset-3 rounded-full bg-radial from-[#d4af37]/32 via-[#10b981]/18 to-transparent blur-2xl pointer-events-none"
                    aria-hidden="true"
                  />
                  <img
                    src={EMBLEM_SRC}
                    alt="AXON AI Emblem"
                    className="relative w-28 h-28 object-contain brightness-110 contrast-115 drop-shadow-[0_0_24px_rgba(212,175,55,0.38)] select-none"
                  />
                </div>
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-text-200 dark:text-[#ECECEC] mb-3 tracking-tight">
                  {greeting},{" "}
                  <span className="relative inline-block pb-2">
                    Gestor
                    <svg
                      className="absolute w-[140%] h-[20px] -bottom-1 -left-[5%] text-[#768f45]"
                      viewBox="0 0 140 24"
                      fill="none"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M6 16 Q 70 24, 134 14"
                        stroke="#768f45"
                        strokeWidth="3"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </span>
                </h1>
                <p className="text-sm text-text-300 dark:text-[#B4B4B4]">
                  Como posso gerar lucro e otimizar sua operação hoje?
                </p>
              </div>

              <ClaudeChatInput
                onSendMessage={handleClaudeInputSend}
                selectedModel={selectedModel}
                onSelectModel={selectModel}
                models={AXON_DEFAULT_MODELS}
                disabled={loading}
              />

              {/* Pills Rápidas abaixo do Input */}
              <div className="flex flex-wrap justify-center gap-2 mt-4 max-w-2xl mx-auto px-4">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleSend(item.prompt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-text-300 dark:text-[#B4B4B4] bg-transparent border border-bg-300 dark:border-[#3f3f3c] rounded-full hover:border-[#768f45]/60 hover:bg-[#768f45]/15 hover:text-text-100 dark:hover:text-[#ECECEC] transition-colors duration-150"
                  >
                    <item.icon className="w-3.5 h-3.5 text-[#768f45]" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* THREAD DE MENSAGENS */}
              <div className="flex-1 overflow-y-auto px-4 py-6">
                <div className="max-w-2xl mx-auto space-y-6">
                  {activeSession.messages.map((msg) => (
                    <div key={msg.id} className="w-full animate-fade-in">
                      {msg.sender === "user" ? (
                        <div className="flex flex-col items-end w-full">
                          <div className="max-w-[85%] rounded-2xl bg-[#E6E2D7] dark:bg-[#30302E] border border-[#D6D1C4] dark:border-[#3f3f3c] px-4 py-3 text-sm text-[#18181B] dark:text-[#ECECEC] leading-relaxed shadow-2xs">
                            {msg.text}
                          </div>
                          <span className="mt-1 pr-1 text-[10px] font-mono text-[#73726C] dark:text-[#8A8A88]">
                            {msg.timestamp}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-start gap-3.5 w-full">
                          <div className="relative w-8 h-8 flex items-center justify-center shrink-0 mt-0.5">
                            <span
                              className="absolute -inset-1 rounded-full bg-radial from-[#d4af37]/30 via-[#10b981]/15 to-transparent blur-xs pointer-events-none"
                              aria-hidden="true"
                            />
                            <img
                              src={EMBLEM_SRC}
                              alt="AXON"
                              className="relative w-8 h-8 object-contain brightness-110 contrast-115 drop-shadow-[0_0_8px_rgba(212,175,55,0.38)]"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <span className="text-xs font-semibold text-[#18181B] dark:text-[#ECECEC]">
                                AXON AI
                              </span>
                              <span className="rounded-full border border-[#5b7134]/40 dark:border-[#768f45]/40 bg-[#5b7134]/12 dark:bg-[#768f45]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3f4f22] dark:text-[#b8c98e]">
                                {msg.model || selectedModel}
                              </span>
                            </div>

                            {msg.actionCard && (
                              <div className="mb-3">
                                <AxonActionCard
                                  id={msg.id}
                                  card={msg.actionCard}
                                  compact
                                />
                              </div>
                            )}

                            <div className="text-sm text-[#1F1E1D] dark:text-[#ECECEC] leading-relaxed">
                              <AxonMarkdown content={msg.text} />
                            </div>

                            <div className="flex items-center gap-3 mt-2.5 text-[11px] text-[#73726C] dark:text-[#8A8A88]">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 hover:text-[#18181B] dark:hover:text-[#ECECEC] transition-colors"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-[#5b7134] dark:text-[#94ab62]" />
                                    <span>Copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copiar</span>
                                  </>
                                )}
                              </button>
                              <span className="font-mono text-[10px]">{msg.timestamp}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {loading && (
                    <div className="flex items-center gap-3 text-xs text-text-300 animate-fade-in">
                      <div className="relative w-8 h-8 flex items-center justify-center">
                        <span
                          className="absolute -inset-1 rounded-full bg-radial from-[#d4af37]/30 via-[#10b981]/15 to-transparent blur-xs pointer-events-none"
                          aria-hidden="true"
                        />
                        <img
                          src={EMBLEM_SRC}
                          alt="AXON"
                          className="relative w-8 h-8 object-contain brightness-110 contrast-115 drop-shadow-[0_0_8px_rgba(212,175,55,0.38)] animate-pulse"
                        />
                      </div>
                      <span className="font-mono text-xs text-text-300">
                        Processando com {selectedModel}...
                      </span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* COMPOSER FIXO NO RODAPÉ USANDO O CLAUDE CHAT INPUT */}
              <div className="px-4 pt-2 pb-4 border-t border-[#DDD8CC]/70 dark:border-[#2C2D2A] bg-[#F5F2EB]/92 dark:bg-[#202123]/90 backdrop-blur">
                <ClaudeChatInput
                  onSendMessage={handleClaudeInputSend}
                  selectedModel={selectedModel}
                  onSelectModel={selectModel}
                  models={AXON_DEFAULT_MODELS}
                  disabled={loading}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
