import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EnterpriseWatermark } from "@/components/ui/enterprise-watermark";
import { STUDIO_NAME } from "@/lib/brand";
import { getAppUrl } from "@/lib/config";

const canonical = `${getAppUrl()}/assinatura`;

export const metadata: Metadata = {
  title: "Assinar plano",
  description:
    "Assine o Studio Senna no Mercado Pago. Cortes no mês com preço fechado. Pix, cartão ou saldo.",
  alternates: { canonical },
  openGraph: {
    title: "Assinar plano",
    description: "Escolha o plano e pague no Mercado Pago. Sem cadastro no sistema.",
    url: canonical,
    locale: "pt_BR",
    type: "website",
    siteName: STUDIO_NAME,
  },
  twitter: {
    card: "summary",
    title: `Assinar plano | ${STUDIO_NAME}`,
    description: "Escolha o plano e pague no Mercado Pago. Sem cadastro no sistema.",
  },
};

export default function AssinaturaLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="relative min-h-screen bg-ink-950">
      <EnterpriseWatermark />
      <div aria-hidden className="tactical-grid pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-army-700/15 blur-[120px]"
      />
      {children}
    </div>
  );
}
