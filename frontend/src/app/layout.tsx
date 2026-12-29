import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { MarketProvider } from "@/context/MarketContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Smart Profit — Algo Trading & SP Analytics",
  description:
    "High-density derivatives analytics terminal featuring Futures SP, Trending SP, Big SP Movement, Option Chain, SP Statistics, and Historical Analytics.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/smart-profit-icon-light.png", type: "image/png", sizes: "256x256" },
    ],
    shortcut: "/favicon.ico",
    apple: "/smart-profit-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="font-sans antialiased bg-[#070c18] text-[#e6ecf8]">
        <ThemeProvider>
          <AuthProvider>
            <MarketProvider>
              <AppShell>{children}</AppShell>
            </MarketProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
