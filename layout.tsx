import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "KAIRON — Precision Crypto Signal Engine",
  description:
    "KAIRON scans every Binance coin on the 15m timeframe, ranks the highest-conviction setups, and gives calculated TP/SL, max-leverage position plans and live trade tracking. Runs 24/7.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#060912] text-slate-200 antialiased">{children}</body>
    </html>
  );
}
