"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useBarberStore } from "@/lib/store";
import { subscribeAgendaSync } from "@/lib/store-sync";

const POLL_MS = 12000;

/** Bootstrap remoto + poll controlado. Em /agendar só puxa occupancy público, sem PII do painel. */
export function StoreSync(): ReactNode {
  const hydrated = true; // store remoto não precisa de hidratação de localStorage
  const pathname = usePathname();
  const publicSurface = pathname.startsWith("/agendar");

  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;
    let inFlight = false;
    let interval: number | null = null;

    const tick = (): void => {
      if (cancelled || inFlight || typeof document === "undefined" || document.visibilityState !== "visible") {
        return;
      }
      const { session, pullStaffState, pullPublicCatalog } = useBarberStore.getState();
      inFlight = true;
      const run =
        !publicSurface && session !== null ? pullStaffState() : pullPublicCatalog();
      void run.finally(() => {
        inFlight = false;
      });
    };

    void useBarberStore
      .getState()
      .bootstrap(publicSurface)
      .then(() => {
        if (cancelled) return;
        tick();
        interval = window.setInterval(tick, POLL_MS);
      });

    const onVisible = (): void => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    const unsub = subscribeAgendaSync(() => {
    });

    return () => {
      cancelled = true;
      if (interval !== null) window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      unsub();
    };
  }, [hydrated, publicSurface]);

  return null;
}
