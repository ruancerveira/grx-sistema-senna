/**
 * Sincronização da agenda entre abas do mesmo navegador (modo local).
 * Dois aparelhos compartilham horário via Postgres + poll em StoreSync.
 */

export const STORE_PERSIST_KEY = "barber-dash-store-v2";
export const AGENDA_SYNC_CHANNEL = "barber-dash-agenda";

const TAB_ID: string =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `tab-${Date.now().toString(36)}`;

function isSyncPayload(value: unknown): value is { type: "agenda-updated"; tabId: string } {
  if (typeof value !== "object" || value === null) return false;
  if (!("type" in value) || !("tabId" in value)) return false;
  return value.type === "agenda-updated" && typeof value.tabId === "string";
}

export function notifyAgendaUpdated(): void {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  const channel = new BroadcastChannel(AGENDA_SYNC_CHANNEL);
  channel.postMessage({ type: "agenda-updated", tabId: TAB_ID });
  channel.close();
}

export function subscribeAgendaSync(onRemote: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  let debounceId: number | null = null;
  const scheduleRemote = (): void => {
    if (debounceId !== null) window.clearTimeout(debounceId);
    debounceId = window.setTimeout(() => {
      debounceId = null;
      onRemote();
    }, 50);
  };

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== STORE_PERSIST_KEY) return;
    scheduleRemote();
  };
  window.addEventListener("storage", onStorage);

  let channel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(AGENDA_SYNC_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>): void => {
      if (!isSyncPayload(event.data) || event.data.tabId === TAB_ID) return;
      scheduleRemote();
    };
  }

  return () => {
    if (debounceId !== null) window.clearTimeout(debounceId);
    window.removeEventListener("storage", onStorage);
    channel?.close();
  };
}
