/**
 * Studio Senna - Service Worker para Notificações Web Push
 * Suporta Chrome, Firefox, Edge e Safari no iOS 16.4+ (PWA)
 */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) {
    return;
  }

  let payload = {
    title: "Studio Senna",
    body: "Nova atualização na barbearia.",
    url: "/agendar",
    icon: "/assets/client-app-icon-192.png",
    badge: "/favicon-32x32.png",
  };

  try {
    const json = event.data.json();
    payload = { ...payload, ...json };
  } catch (err) {
    payload.body = event.data.text();
  }

  const actions = [
    {
      action: "open",
      title: "Visualizar",
    },
  ];

  // Se for lembrete de agendamento (D-1 ou D-0), adiciona botão nativo de confirmação
  if (payload.data?.reminderType) {
    actions.unshift({
      action: "confirm",
      title: "✓ Confirmar Presença",
    });
  }

  actions.push({
    action: "close",
    title: "Fechar",
  });

  const options = {
    body: payload.body,
    icon: payload.icon || "/assets/client-app-icon-192.png",
    badge: payload.badge || "/favicon-32x32.png",
    data: {
      url: payload.url || "/agendar",
      dateOfArrival: Date.now(),
      ...(payload.data || {}),
    },
  };

  // Suporte condicional a actions e vibrate para compatibilidade total com iOS Safari
  try {
    if (typeof Notification !== "undefined" && "actions" in Notification.prototype) {
      options.actions = actions;
    }
  } catch (e) {}

  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      options.vibrate = [140, 60, 140];
    }
  } catch (e) {}

  event.waitUntil(
    self.registration.showNotification(payload.title, options).catch((err) => {
      console.warn("[SW] Erro ao exibir notificação com options, tentando modo seguro:", err);
      return self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/assets/client-app-icon-192.png",
      });
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "close") {
    return;
  }

  const notificationData = event.notification.data || {};
  const targetUrl = notificationData.url || "/agendar";

  async function handleNotificationClick() {
    // Se o cliente tocou no botão de ação 'confirm', confirma no backend em segundo plano
    if (
      event.action === "confirm" &&
      notificationData.appointmentId &&
      notificationData.clientPhone
    ) {
      try {
        await fetch("/api/public/customer/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: notificationData.appointmentId,
            clientPhone: notificationData.clientPhone,
          }),
        });
      } catch (err) {
        console.error("[SW] Erro ao confirmar presença em background:", err);
      }
    }

    const windowClients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });

    for (const client of windowClients) {
      if (client.url.includes(targetUrl) && "focus" in client) {
        return client.focus();
      }
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
  }

  event.waitUntil(handleNotificationClick());
});
