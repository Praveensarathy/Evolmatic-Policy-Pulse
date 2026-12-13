import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap", weight: ["600", "700", "800"] });

export const metadata: Metadata = {
  title: "PolicyPulse | Evolmatic",
  description: "Automatic follow-up for policies that have a notice of cancellation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${inter.variable} ${interTight.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
