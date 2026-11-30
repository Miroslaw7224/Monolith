import type { Metadata } from "next";
import "./globals.css";
import "@/src/features/cards/cards.css";
import { ThemeScript } from "@/src/components/theme/ThemeScript";
import { ThemeProvider } from "@/src/components/theme/ThemeProvider";
import { I18nProvider } from "@/src/i18n/I18nProvider";

export const metadata: Metadata = {
  title: "Monolith",
  description:
    "Jedno miejsce na dokumenty i notatki. Chat z AI po swojej bazie wiedzy — odpowiedzi w sekundach, ze wskazaniem źródła. Dla freelancerów.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta
          key="coop"
          httpEquiv="Cross-Origin-Opener-Policy"
          content="same-origin-allow-popups"
        />
      </head>
      <body>
        <ThemeScript />
        <ThemeProvider>
          <I18nProvider>{children}</I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
