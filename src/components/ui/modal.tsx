"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientPortal } from "@/components/ui/portal";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Largura máxima do painel (classe Tailwind). */
  maxWidth?: string;
}

export function Modal({ open, title, onClose, children, maxWidth = "max-w-lg" }: ModalProps): ReactNode {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handler = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handler);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handler);
    };
  }, [open]);

  return (
    <ClientPortal>
      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            {/* Backdrop Escuro Opaco — Zero transpassamento de conteúdo do fundo */}
            <motion.button
              type="button"
              aria-label="Fechar modal"
              className="fixed inset-0 bg-black/90 backdrop-blur-md cursor-default"
              onClick={onClose}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            {/* Container do Modal 100% Opaco com Estética Militar Tática */}
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className={`relative z-10 w-full ${maxWidth} max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-army-600/30 bg-[#0a0d0b] text-white shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.06)] overflow-hidden my-auto`}
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            >
              <div className="flex items-center justify-between border-b border-army-900/50 bg-[#0e1310] px-4 sm:px-5 py-3.5 sm:py-4 shrink-0">
                <h2 className="text-sm sm:text-base font-semibold text-white truncate pr-2">{title}</h2>
                <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar modal" className="h-8 w-8 p-0">
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="max-h-[calc(85vh-4rem)] overflow-y-auto bg-[#0a0d0b] p-4 sm:p-5">{children}</div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </ClientPortal>
  );
}
