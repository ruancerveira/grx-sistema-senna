import { NextResponse } from "next/server";
import { getBirthdaysToday } from "@/lib/db/repositories/clients";
import { safeNotify } from "@/lib/db/repositories/core";

export async function GET(request: Request): Promise<NextResponse> {
  const CRON_SECRET = process.env.CRON_SECRET;
  if (!CRON_SECRET) {
    console.error("[cron-birthdays] CRON_SECRET não configurado");
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const today = new Date();
  const month = today.getMonth() + 1;
  const day = today.getDate();

  let clients = [];
  try {
    clients = await getBirthdaysToday(month, day);
  } catch (err) {
    console.error("[cron-birthdays] Erro ao buscar aniversariantes do banco", err);
    return NextResponse.json({ sent: 0, errors: 1 }); // Não quebra
  }

  if (clients.length === 0) {
    return NextResponse.json({ sent: 0, errors: 0 });
  }

  let sent = 0;
  let errors = 0;

  // Batch em chunks de 10
  const chunkSize = 10;
  for (let i = 0; i < clients.length; i += chunkSize) {
    const chunk = clients.slice(i, i + chunkSize);
    
    await Promise.all(
      chunk.map(async (client) => {
        try {
          await safeNotify({
            recipientType: "client",
            recipientId: client.phone,
            title: "🎂 Feliz Aniversário!",
            body: `Olá ${client.name}! O Studio Senna deseja a você um excelente aniversário cheio de estilo e conquistas!`,
            category: "system",
          });
          sent++;
        } catch (err) {
          console.error(`[cron-birthdays] Falha ao enviar para ${client.id}:`, err);
          errors++;
        }
      })
    );

    if (i + chunkSize < clients.length) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  return NextResponse.json({ sent, errors });
}
