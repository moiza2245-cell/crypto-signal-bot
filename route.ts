import { NextResponse } from "next/server";
import { getAccuracy, getFactorLeaderboard, getModelMeta } from "@/lib/selflearn";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Self-improvement dashboard: rolling accuracy + which indicators are winning.
export async function GET() {
  try {
    const [accuracy, leaderboard] = await Promise.all([getAccuracy(), getFactorLeaderboard()]);
    return NextResponse.json({ ok: true, accuracy, leaderboard, model: getModelMeta() }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "perf failed" },
      { status: 503 },
    );
  }
}
