import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EnterpriseWatermark } from "@/components/ui/enterprise-watermark";
import { STUDIO_NAME } from "@/lib/brand";
import { getAppUrl } from "@/lib/config";

const canonical = `${getAppUrl()}/agendar`;

export const metadata: Metadata = {
  title: "Agendar horário",
  description:
    "Escolha o serviço, o dia e o horário. Sem cadastro — só nome e WhatsApp. Pagamento no salão.",
  alternates: { canonical },
  manifest: "/manifest-client.json",
  icons: {
    icon: [
      { url: "/favicon-client.png?v=senna-s-1", type: "image/png", sizes: "32x32" },
      { url: "/assets/client-app-icon-512.png?v=senna-s-1", type: "image/png", sizes: "512x512" },
      { url: "/favicon.ico?v=senna-s-1", sizes: "any" },
    ],
    apple: [
      { url: "/apple-touch-icon-client.png?v=senna-s-1", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon-client.png?v=senna-s-1",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: STUDIO_NAME,
  },
  openGraph: {
    title: "Agendar horário",
    description: "Reserve seu corte em poucos toques. Sem login. Pagamento no salão.",
    url: canonical,
    locale: "pt_BR",
    type: "website",
    siteName: STUDIO_NAME,
  },
  twitter: {
    card: "summary",
    title: `Agendar horário | ${STUDIO_NAME}`,
    description: "Reserve seu corte em poucos toques. Sem login. Pagamento no salão.",
  },
};

export default function AgendarLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="relative min-h-screen min-w-0 overflow-x-hidden bg-[#060806]">
      {/* Fundo Preto com Tom Sutil de Verde Militar — Idêntico ao Gestor */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 bg-[#060806]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% -10%, rgba(71, 87, 43, 0.12), transparent 60%), radial-gradient(circle at 100% 100%, rgba(35, 48, 22, 0.09), transparent 50%)",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none fixed -right-32 -top-32 h-96 w-96 rounded-full bg-army-700/10 blur-[130px] z-0" />
      <div aria-hidden="true" className="pointer-events-none fixed -left-32 -bottom-32 h-96 w-96 rounded-full bg-army-900/15 blur-[130px] z-0" />

      {/* Marca d'água corporativa de proveniência GRX Soluções Tech */}
      <EnterpriseWatermark />
      {children}
    </div>
  );
}
