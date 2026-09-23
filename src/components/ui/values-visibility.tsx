"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Context & Hook
// ---------------------------------------------------------------------------

interface ValuesVisibilityContextValue {
  visible: boolean;
  toggle: () => void;
}

const ValuesVisibilityContext = createContext<ValuesVisibilityContextValue>({
  visible: true,
  toggle: () => {},
});

const STORAGE_KEY = "grx:values-visible";

export function ValuesVisibilityProvider({
  children,
}: {
  children: ReactNode;
}): ReactNode {
  const [visible, setVisible] = useState<boolean>(true);

  // Hidratar do localStorage somente no client
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored === "false") setVisible(false);
    } catch {
      /* SSR ou storage indisponível */
    }
  }, []);

  const toggle = useCallback(() => {
    setVisible((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        /* silêncio */
      }
      return next;
    });
  }, []);

  return (
    <ValuesVisibilityContext.Provider value={{ visible, toggle }}>
      {children}
    </ValuesVisibilityContext.Provider>
  );
}

export function useValuesVisibility(): ValuesVisibilityContextValue {
  return useContext(ValuesVisibilityContext);
}

// ---------------------------------------------------------------------------
// Botão Toggle (olhinho)
// ---------------------------------------------------------------------------

interface ToggleValuesButtonProps {
  className?: string;
}

export function ToggleValuesButton({
  className,
}: ToggleValuesButtonProps): ReactNode {
  const { visible, toggle } = useValuesVisibility();

  return (
    <motion.button
      type="button"
      onClick={toggle}
      aria-label={visible ? "Ocultar valores" : "Mostrar valores"}
      title={visible ? "Ocultar valores" : "Mostrar valores"}
      whileTap={{ scale: 0.9 }}
      className={cn(
        "relative flex items-center justify-center h-9 w-9 rounded-xl",
        "border transition-all duration-200",
        visible
          ? "border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08] hover:border-white/20"
          : "border-army-700/50 bg-army-950/40 text-army-400 hover:text-army-300 hover:bg-army-950/60",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        {visible ? (
          <motion.span
            key="eye"
            initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.6, rotate: 30 }}
            transition={{ duration: 0.15 }}
          >
            <Eye className="h-4 w-4" />
          </motion.span>
        ) : (
          <motion.span
            key="eye-off"
            initial={{ opacity: 0, scale: 0.6, rotate: 30 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.6, rotate: -30 }}
            transition={{ duration: 0.15 }}
          >
            <EyeOff className="h-4 w-4" />
          </motion.span>
        )}
      </AnimatePresence>

      {/* Micro-indicador neon quando oculto */}
      {!visible && (
        <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-army-400 animate-pulse ring-2 ring-ink-900" />
      )}
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// CurrencyDisplay — substitui {formatBRL(x)} nos JSX
// ---------------------------------------------------------------------------

const MASKED_VALUE = "R$\u00A0•\u00A0•\u00A0•\u00A0•";

interface CurrencyDisplayProps {
  /** Valor já formatado (ex: "R$ 1.500,00") */
  value: string;
  className?: string;
}

/**
 * Renderiza o valor monetário ou asteriscos de acordo com a visibilidade.
 * Usa transição suave entre os estados.
 */
export function CurrencyDisplay({
  value,
  className,
}: CurrencyDisplayProps): ReactNode {
  const { visible } = useValuesVisibility();

  return (
    <span className={cn("inline-block transition-all duration-200", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {visible ? (
          <motion.span
            key="value"
            initial={{ opacity: 0, filter: "blur(6px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: "blur(6px)" }}
            transition={{ duration: 0.2 }}
          >
            {value}
          </motion.span>
        ) : (
          <motion.span
            key="masked"
            initial={{ opacity: 0, filter: "blur(6px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: "blur(6px)" }}
            transition={{ duration: 0.2 }}
            className="select-none text-zinc-600"
          >
            {MASKED_VALUE}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Hook utilitário para formatação condicional (uso em strings / hints)
// ---------------------------------------------------------------------------

/**
 * Retorna uma função que formata o valor ou retorna asteriscos.
 * Útil para hints, tooltips e textos interpolados.
 */
export function useMaskedBRL(): (formatted: string) => string {
  const { visible } = useValuesVisibility();
  return useCallback(
    (formatted: string) => (visible ? formatted : "R$ ••••"),
    [visible],
  );
}
