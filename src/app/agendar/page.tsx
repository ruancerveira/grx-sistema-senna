import type { ReactNode } from "react";
import { CustomerPortal } from "@/components/booking/customer-portal";
import { STUDIO_NAME } from "@/lib/brand";
import { getAppUrl } from "@/lib/config";

function bookingJsonLd(): string {
  const url = `${getAppUrl()}/agendar`;
  const payload = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: STUDIO_NAME,
    url,
    description:
      "Portal do Cliente Studio Senna. Agendamentos online, histórico de cortes e planos de assinatura.",
    address: {
      "@type": "PostalAddress",
      addressCountry: "BR",
    },
    potentialAction: {
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: url,
        inLanguage: "pt-BR",
        actionPlatform: [
          "http://schema.org/DesktopWebPlatform",
          "http://schema.org/MobileWebPlatform",
        ],
      },
      result: {
        "@type": "Reservation",
        name: `Agendamento ${STUDIO_NAME}`,
      },
    },
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export default function AgendarPage(): ReactNode {
  const jsonLd = bookingJsonLd();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <CustomerPortal />
    </>
  );
}
