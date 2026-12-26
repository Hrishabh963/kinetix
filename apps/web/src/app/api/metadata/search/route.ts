import { NextRequest, NextResponse } from "next/server";
import type { MediaType } from "@kinetix/core";
import { getTrendingMedia, searchUnifiedMedia } from "@kinetix/metadata";

export const runtime = "nodejs";

const ALLOWED_TYPES = new Set<MediaType | "all">(["all", "movie", "tv", "anime"]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q")?.trim() ?? "").slice(0, 120);
  const rawType = searchParams.get("type") ?? "all";
  const typeParam: MediaType | "all" = ALLOWED_TYPES.has(rawType as MediaType | "all")
    ? (rawType as MediaType | "all")
    : "all";
  const tmdbToken = process.env.TMDB_API_KEY;

  if (!query) {
    const trending = await getTrendingMedia(tmdbToken);
    return NextResponse.json(
      { items: trending, source: tmdbToken ? "live" : "anilist+demo" },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  }

  const items = await searchUnifiedMedia({
    query,
    mediaType: typeParam,
    tmdbToken,
    limit: 20,
  });

  return NextResponse.json(
    { items, source: tmdbToken ? "live" : "anilist+demo" },
    {
      headers: {
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=43200",
      },
    },
  );
}
