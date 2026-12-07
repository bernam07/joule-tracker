import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Joule — Calorias & Amazfit Helio Strap",
  description:
    "PWA pessoal para registo de calorias por foto (IA), código de barras e sincronização com a Amazfit Helio Strap via Apple Health.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Joule",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#F7F8F5",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-PT" className={`${plusJakarta.variable} h-full antialiased`}>
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--ink-primary)] font-sans selection:bg-emerald-200 selection:text-emerald-950">
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
