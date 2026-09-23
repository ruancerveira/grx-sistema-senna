"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Alternador Dinâmico de Favicon e Ícones do Sistema no Google Chrome / Navegadores.
 *
 * Baseado em padrões técnicos validados (Reddit r/nextjs, GitHub Next.js Issues #49925 e Chrome Dev Docs):
 * 1. Em SPAs (Single Page Applications), a transição entre rotas não força reload do DOM do <head>.
 * 2. O Chrome mantém o cache do favicon.ico de forma ultra agressiva.
 * 3. Este componente detecta a transição entre o Portal do Gestor e o Portal do Cliente (/agendar)
 *    e atualiza cirurgicamente os elementos <link rel="icon"> e <link rel="shortcut icon">
 *    com parâmetro de versionamento (?v=senna-2), forçando o Chrome a renderizar o ícone correspondente.
 */
export function DynamicFavicon(): ReactNode {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof document === "undefined") return;

    const isClientPortal = pathname.startsWith("/agendar");

    const targetIcon = isClientPortal
      ? "/favicon-client.png?v=senna-s-1"
      : "/favicon-gestor.png?v=senna-s-1";

    const targetAppleIcon = isClientPortal
      ? "/apple-touch-icon-client.png?v=senna-s-1"
      : "/apple-touch-icon-gestor.png?v=senna-s-1";

    // 1. Atualizar ou criar <link rel="icon">
    let linkIcon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!linkIcon) {
      linkIcon = document.createElement("link");
      linkIcon.rel = "icon";
      document.head.appendChild(linkIcon);
    }
    linkIcon.type = "image/png";
    linkIcon.href = targetIcon;

    // 2. Atualizar ou criar <link rel="shortcut icon">
    let linkShortcut = document.querySelector<HTMLLinkElement>("link[rel='shortcut icon']");
    if (!linkShortcut) {
      linkShortcut = document.createElement("link");
      linkShortcut.rel = "shortcut icon";
      document.head.appendChild(linkShortcut);
    }
    linkShortcut.type = "image/png";
    linkShortcut.href = targetIcon;

    // 3. Atualizar ou criar <link rel="apple-touch-icon">
    let linkApple = document.querySelector<HTMLLinkElement>("link[rel='apple-touch-icon']");
    if (!linkApple) {
      linkApple = document.createElement("link");
      linkApple.rel = "apple-touch-icon";
      document.head.appendChild(linkApple);
    }
    linkApple.href = targetAppleIcon;

    // 4. Atualizar ou alternar <link rel="manifest">
    let linkManifest = document.querySelector<HTMLLinkElement>("link[rel='manifest']");
    if (!linkManifest) {
      linkManifest = document.createElement("link");
      linkManifest.rel = "manifest";
      document.head.appendChild(linkManifest);
    }
    linkManifest.href = isClientPortal ? "/manifest-client.json" : "/manifest-manager.json";
  }, [pathname]);

  return null;
}

