import { db } from "@/db";
import { signals, trades, type Signal, type Trade } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getScan } from "@/lib/scanner";
import { getMarket } from "@/lib/market";
import { getNews } from "@/lib/news";
import { startPriceWarmer } from "@/lib/warmer";
import { Dashboard } from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // Start the background price warmer immediately (idempotent).
  startPriceWarmer();
  let scan = null;
  let scanError: string | null = null;
  let market = null;
  let news: Awaited<ReturnType<typeof getNews>> = [];
  let history: Signal[] = [];
  let openTrades: Trade[] = [];

  // Server-side initial render. Each source degrades independently so the
  // dashboard always paints even if one upstream is briefly unavailable.
  try {
    scan = await getScan();
  } catch (e) {
    scanError = e instanceof Error ? e.message : "scan failed";
  }
  try {
    market = await getMarket();
  } catch {
    /* ignore */
  }
  try {
    news = await getNews();
  } catch {
    /* ignore */
  }
  try {
    history = await db.select().from(signals).orderBy(desc(signals.createdAt)).limit(40);
  } catch {
    /* ignore — table may not exist yet on first boot */
  }
  try {
    openTrades = await db.select().from(trades).where(eq(trades.status, "open")).orderBy(desc(trades.openedAt));
  } catch {
    /* ignore */
  }

  return (
    <Dashboard
      initialScan={scan}
      initialMarket={market}
      initialNews={news}
      initialHistory={history}
      initialOpenTrades={openTrades}
      scanError={scanError}
    />
  );
}
