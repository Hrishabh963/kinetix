import { NextResponse } from "next/server";
import { fetchTrendingAniList } from "@kinetix/metadata";

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  // Vercel Cron endpoint to warm AniList airing schedule cache
  const trending = await fetchTrendingAniList(12);
  return NextResponse.json({
    ok: true,
    refreshed: trending.length,
    timestamp: new Date().toISOString(),
  });
}
