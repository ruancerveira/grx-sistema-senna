"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronsUpDown, Phone, Plus, Search, User, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Client, Plan } from "@/lib/types";

interface ClientSearchComboboxProps {
  clients: readonly Client[];
  plans?: readonly Plan[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onRequestCreateNew?: (initialName: string) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * Remove acentos e normaliza para minúsculas para busca insensível a acentuação.
 */
function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Pontua relevância do cliente em relação ao termo digitado:
 * - 100: Nome começa exatamente com o termo digitado (letras iniciais prioritárias)
 * - 80: Alguma palavra do nome começa com o termo digitado
 * - 60: Termo é substring em qualquer posição do nome
 * - 40: Dígitos batem com o telefone do cliente
 * - 0: Sem correspondência
 */
function calculateMatchScore(client: Client, query: string, rawDigits: string): number {
  if (!query) return 1;

  const normalizedName = normalizeText(client.name);
  const words = normalizedName.split(/\s+/);

  // 1. Início exato do nome (ex: digitou "al" e o nome é "Alan")
  if (normalizedName.startsWith(query)) {
    return 100;
  }

  // 2. Início de qualquer uma das palavras (ex: digitou "sil" e o nome é "João Silva")
  if (words.some((w) => w.startsWith(query))) {
    return 80;
  }

  // 3. Substring no nome
  if (normalizedName.includes(query)) {
    return 60;
  }

  // 4. Busca por dígitos do telefone
  if (rawDigits.length >= 2) {
    const phoneDigits = client.phone.replace(/\D/g, "");
    if (phoneDigits.includes(rawDigits)) {
      return 40;
    }
  }

  return 0;
}

/**
 * Destaca visualmente no texto as partes que deram match com o termo digitado.
 */
function HighlightMatchedText({ text, query }: { text: string; query: string }): ReactNode {
  if (!query) {
    return <span>{text}</span>;
  }

  const normalizedText = normalizeText(text);
  const normalizedQuery = normalizeText(query);
  const index = normalizedText.indexOf(normalizedQuery);

  if (index === -1) {
    return <span>{text}</span>;
  }

  const start = text.slice(0, index);
  const match = text.slice(index, index + query.length);
  const end = text.slice(index + query.length);

  return (
    <span>
      {start}
      <span className="rounded bg-army-500/25 px-0.5 font-bold text-army-300 underline decoration-army-400/60">
        {match}
      </span>
      {end}
    </span>
  );
}

export function ClientSearchCombobox({
  clients,
  plans = [],
  selectedClientId,
  onSelectClient,
  onRequestCreateNew,
  error,
  disabled = false,
}: ClientSearchComboboxProps): ReactNode {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  // Mapeamento dos planos por ID
  const planMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of plans) {
      map.set(p.id, p.name);
    }
    return map;
  }, [plans]);

  // Lista filtrada e ordenada por score de relevância com prefix matching prioritário
  const filteredClients = useMemo(() => {
    const query = normalizeText(searchTerm);
    const rawDigits = searchTerm.replace(/\D/g, "");

    if (!query && !rawDigits) {
      return [...clients].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    }

    const scored = clients
      .map((client) => ({
        client,
        score: calculateMatchScore(client, query, rawDigits),
      }))
      .filter((item) => item.score > 0);

    // Ordena: maior score primeiro; se empatar, ordem alfabética
    scored.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.client.name.localeCompare(b.client.name, "pt-BR");
    });

    return scored.map((item) => item.client);
  }, [clients, searchTerm]);

  // Fecha o menu ao clicar fora do componente
  useEffect(() => {
    function handleClickOutside(event: MouseEvent): void {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Índice ativo seguro para evitar overflow caso a lista mude de tamanho
  const safeHighlightedIndex =
    filteredClients.length === 0
      ? 0
      : Math.min(highlightedIndex, filteredClients.length - 1);

  // Rola automaticamente a lista para o item destacado pelo teclado
  useEffect(() => {
    if (!isOpen || !listboxRef.current) return;
    const activeItem = listboxRef.current.children[safeHighlightedIndex] as HTMLElement | undefined;
    if (activeItem) {
      activeItem.scrollIntoView({ block: "nearest" });
    }
  }, [safeHighlightedIndex, isOpen]);

  const handleSelect = useCallback(
    (client: Client) => {
      onSelectClient(client.id);
      setSearchTerm("");
      setIsOpen(false);
    },
    [onSelectClient],
  );

  const handleClear = useCallback(() => {
    onSelectClient("");
    setSearchTerm("");
    setIsOpen(true);
    inputRef.current?.focus();
  }, [onSelectClient]);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (disabled) return;

    if (!isOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter") {
        event.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setHighlightedIndex((prev) =>
          prev < filteredClients.length - 1 ? prev + 1 : prev,
        );
        break;
      case "ArrowUp":
        event.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
        break;
      case "Enter":
        event.preventDefault();
        if (filteredClients[safeHighlightedIndex]) {
          handleSelect(filteredClients[safeHighlightedIndex]);
        } else if (onRequestCreateNew && searchTerm.trim().length > 0) {
          onRequestCreateNew(searchTerm.trim());
          setIsOpen(false);
        }
        break;
      case "Escape":
        event.preventDefault();
        setIsOpen(false);
        break;
      case "Tab":
        setIsOpen(false);
        break;
    }
  }

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5 sm:col-span-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor={listboxId}
          className="text-xs font-semibold uppercase tracking-wider text-zinc-300"
        >
          Cliente <span className="text-army-400">*</span>
        </label>
        {selectedClient ? (
          <span className="text-[11px] font-medium text-army-400/90">
            ✓ Cliente selecionado
          </span>
        ) : (
          <span className="text-[11px] text-zinc-500">
            Filtro inteligente por letras iniciais
          </span>
        )}
      </div>

      {/* Se houver cliente selecionado E o dropdown estiver fechado, exibe card elegante */}
      {selectedClient && !isOpen ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-army-600/40 bg-army-950/40 p-2.5 transition-all duration-200 hover:border-army-500/60">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-army-500/30 bg-army-900/80 text-sm font-bold text-army-200 shadow-[0_0_12px_-2px_rgba(118,143,69,0.3)]">
              {selectedClient.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-white">
                  {selectedClient.name}
                </p>
                {selectedClient.planId ? (
                  <Badge tone="army">
                    {planMap.get(selectedClient.planId) ?? "Plano"}
                  </Badge>
                ) : (
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider">
                    Avulso
                  </span>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Phone className="h-3 w-3 text-army-400" />
                {selectedClient.phone}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(true);
                setSearchTerm("");
                setTimeout(() => inputRef.current?.focus(), 50);
              }}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              Trocar
            </button>
            <button
              type="button"
              onClick={handleClear}
              aria-label="Limpar cliente selecionado"
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
              title="Remover seleção"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Campo de Busca Interativo */
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-army-400" />
          <input
            ref={inputRef}
            id={listboxId}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            aria-controls={isOpen ? `${listboxId}-listbox` : undefined}
            disabled={disabled}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setHighlightedIndex(0);
              if (!isOpen) setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={
              selectedClient
                ? `Selecionado: ${selectedClient.name} (digite para trocar)`
                : "Digite as letras iniciais do nome ou WhatsApp…"
            }
            className={cn(
              "h-11 w-full rounded-xl border border-white/15 bg-ink-900/90 pl-9.5 pr-10 text-sm text-zinc-100 placeholder:text-zinc-500",
              "transition-all duration-200",
              "hover:border-white/25 focus:border-army-500 focus:outline-none focus:ring-2 focus:ring-army-500/30",
              isOpen && "border-army-500/80 shadow-[0_0_15px_-3px_rgba(118,143,69,0.25)]",
              error && "border-red-500/60 focus:border-red-500 focus:ring-red-500/20",
            )}
          />

          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {searchTerm.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  inputRef.current?.focus();
                }}
                className="rounded p-1 text-zinc-400 hover:text-white"
                title="Limpar texto"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setIsOpen((prev) => !prev);
                inputRef.current?.focus();
              }}
              className="rounded p-1 text-zinc-500 hover:text-zinc-300"
              tabIndex={-1}
            >
              <ChevronsUpDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Dropdown Inteligente de Clientes */}
      {isOpen ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-army-600/40 bg-[#0c100e] text-white shadow-[0_20px_50px_rgba(0,0,0,0.95),0_0_0_1px_rgba(118,143,69,0.15)] backdrop-blur-xl">
          {/* Cabeçalho da Lista com contagem e dica */}
          <div className="flex items-center justify-between border-b border-white/5 bg-white/[0.02] px-3.5 py-2 text-[11px] text-zinc-400">
            <span>
              {filteredClients.length === 1
                ? "1 cliente encontrado"
                : `${filteredClients.length} clientes encontrados`}
            </span>
            <span className="hidden sm:inline text-zinc-500">
              Use ↑ ↓ para navegar · Enter para selecionar
            </span>
          </div>

          <ul
            ref={listboxRef}
            id={`${listboxId}-listbox`}
            role="listbox"
            className="max-h-60 overflow-y-auto p-1.5 divide-y divide-white/[0.03]"
          >
            {filteredClients.length > 0 ? (
              filteredClients.map((client, index) => {
                const isSelected = client.id === selectedClientId;
                const isHighlighted = index === safeHighlightedIndex;
                const planName = client.planId ? planMap.get(client.planId) : null;

                return (
                  <li
                    key={client.id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(client)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={cn(
                      "group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 transition-colors",
                      isHighlighted
                        ? "bg-army-950/70 text-white"
                        : "text-zinc-300 hover:bg-white/5",
                      isSelected && "border border-army-500/40 bg-army-900/30",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                          isSelected
                            ? "bg-army-500 text-white"
                            : isHighlighted
                              ? "bg-army-800 text-army-200"
                              : "bg-white/10 text-zinc-300",
                        )}
                      >
                        {client.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          <HighlightMatchedText
                            text={client.name}
                            query={searchTerm}
                          />
                        </p>
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3 text-zinc-500" />
                            <HighlightMatchedText
                              text={client.phone}
                              query={searchTerm}
                            />
                          </span>
                          {planName ? (
                            <span className="rounded bg-army-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-army-300">
                              {planName}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isSelected ? (
                        <Check className="h-4 w-4 text-army-400" />
                      ) : null}
                    </div>
                  </li>
                );
              })
            ) : (
              <li className="p-4 text-center">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-zinc-500">
                  <User className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-zinc-300">
                  Nenhum cliente com &ldquo;{searchTerm}&rdquo;
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Verifique a digitação ou cadastre o cliente agora mesmo.
                </p>

                {onRequestCreateNew && searchTerm.trim().length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      onRequestCreateNew(searchTerm.trim());
                      setIsOpen(false);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-army-500/40 bg-army-950/60 px-3 py-1.5 text-xs font-semibold text-army-300 transition-colors hover:border-army-400 hover:bg-army-900/60 hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Cadastrar &ldquo;{searchTerm.trim()}&rdquo; agora
                  </button>
                ) : null}
              </li>
            )}
          </ul>
        </div>
      ) : null}

      {error ? (
        <span className="text-xs font-medium text-red-400">{error}</span>
      ) : null}
    </div>
  );
}
