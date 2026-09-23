"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ClientPortalProps {
  children: ReactNode;
  selector?: string;
}

/**
 * Renderiza o conteúdo diretamente em document.body (ou em um seletor específico),
 * desacoplando o elemento de qualquer Stacking Context do componente pai
 * (como backdrop-filter, transform, filtros CSS ou containers sticky/overflow).
 */
export function ClientPortal({ children, selector }: ClientPortalProps): ReactNode {
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  const container = selector ? document.querySelector(selector) : document.body;
  if (!container) return null;

  return createPortal(children, container);
}
