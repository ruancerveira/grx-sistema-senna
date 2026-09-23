import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

const PUBLIC_VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "BGv6D5ulZxBBCt44aQYsIm7yW2nL-GhCuVwZagF9ZuA5nKds7rDTeBGtbW7oEwz0wmm5kCO1f8nsNGOEuDFP-Ts";
const PRIVATE_VAPID_KEY = process.env.VAPID_PRIVATE_KEY || "DQMzvOC-h3lNYhxVwENPvDQZEIRg3TvdVAav_gXO3zg";
const SUBJECT = process.env.VAPID_SUBJECT || "mailto:contato@studiosenna.com.br";

webpush.setVapidDetails(SUBJECT, PUBLIC_VAPID_KEY, PRIVATE_VAPID_KEY);

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const db = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function run() {
  const { data: subs, error } = await db.from("push_subscriptions").select("*");
  if (error) {
    console.error("DB Error:", error);
    return;
  }
  
  if (!subs || subs.length === 0) {
    console.log("No subscriptions found.");
    return;
  }

  const pushPayload = JSON.stringify({
    title: "Teste de Notificação",
    body: "Se você recebeu isso, as notificações estão funcionando.",
    url: "/",
    category: "system",
  });

  for (const sub of subs) {
    const pushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.p256dh,
        auth: sub.auth,
      },
    };
    try {
      console.log(`Enviando para ${sub.recipient_type} (${sub.recipient_id}) - ${sub.endpoint.substring(0, 40)}...`);
      const res = await webpush.sendNotification(pushSubscription, pushPayload);
      console.log("Sucesso, statusCode:", res.statusCode);
    } catch (err: any) {
      console.error("Erro no envio:", err.statusCode, err.body || err.message);
    }
  }
}

run();
