import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { MarketProvider } from "@/context/MarketContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Smart Profit — Institutional OI & Derivatives Trading Analytics",
  description:
    "High-density derivatives analytics terminal featuring Futures OI, Trending OI, Big OI Movement, Option Chain, OI Statistics, and Historical Analytics.",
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
