import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { StoreSync } from "@/components/store-sync";
import { DynamicFavicon } from "@/components/ui/dynamic-favicon";
import { STUDIO_NAME, BRAND_COMPANY, BRAND_EMAIL } from "@/lib/brand";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#060806",
};

export const metadata: Metadata = {
  title: {
    default: `${STUDIO_NAME} — Agendamentos & Barbearia`,
    template: `%s | ${STUDIO_NAME}`,
  },
  description:
    `Agendamentos online, planos de assinatura e serviços da Barbearia ${STUDIO_NAME}. Desenvolvido por ${BRAND_COMPANY}.`,
  authors: [{ name: BRAND_COMPANY, url: `mailto:${BRAND_EMAIL}` }],
  creator: BRAND_COMPANY,
  publisher: BRAND_COMPANY,
  manifest: "/manifest-manager.json",
  icons: {
    icon: [
      { url: "/favicon.ico?v=senna-s-1", sizes: "any" },
      { url: "/favicon-32x32.png?v=senna-s-1", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png?v=senna-s-1", type: "image/png", sizes: "16x16" },
      { url: "/assets/gestor-app-icon-512.png?v=senna-s-1", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-touch-icon-gestor.png?v=senna-s-1", sizes: "180x180", type: "image/png" },
      { url: "/apple-touch-icon.png?v=senna-s-1", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=senna-s-1",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GRX Gestor",
  },
};

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ink-950 text-zinc-100">
        <DynamicFavicon />
        <StoreSync />
        {children}
      </body>
    </html>
  );
}

