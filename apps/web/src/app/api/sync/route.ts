import { NextRequest, NextResponse } from "next/server";
import { createDbClient, ensureTursoSchema, userEntries } from "@kinetix/db";
import { UserEntrySchema } from "@kinetix/core";
import { z } from "zod";

const SyncPayloadSchema = z.object({
  userId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9._-]+$/),
  entries: z.array(UserEntrySchema).max(500),
});

export async function POST(req: NextRequest) {
  const db = createDbClient();
  if (!db) {
    return NextResponse.json({
      synced: false,
      mode: "local-only",
      message: "TURSO_DATABASE_URL not configured. Data remains safely stored locally on device.",
    });
  }

  try {
    await ensureTursoSchema();
    const body = await req.json();
    const parsed = SyncPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid sync payload" }, { status: 400 });
    }

    const { userId, entries } = parsed.data;
    if (entries.length > 0) {
      const statements = entries.map((entry) =>
        db
          .insert(userEntries)
          .values({
            id: entry.id,
            userId,
            mediaId: entry.mediaId,
            status: entry.status,
            score: entry.score,
            progressEpisode: entry.progressEpisode,
            progressSeason: entry.progressSeason,
            rewatchCount: entry.rewatchCount,
            audioPref: entry.audioPref,
            isFavorite: entry.isFavorite,
            notes: entry.notes,
            hasSpoiler: entry.hasSpoiler,
            tagsJson: JSON.stringify(entry.tags),
            watchedWith: entry.watchedWith ?? null,
            startedAt: entry.startedAt,
            completedAt: entry.completedAt,
            updatedAt: entry.updatedAt,
            deletedAt: entry.deletedAt,
          })
          .onConflictDoUpdate({
            target: userEntries.id,
            set: {
              status: entry.status,
              score: entry.score,
              progressEpisode: entry.progressEpisode,
              progressSeason: entry.progressSeason,
              rewatchCount: entry.rewatchCount,
              audioPref: entry.audioPref,
              isFavorite: entry.isFavorite,
              notes: entry.notes,
              hasSpoiler: entry.hasSpoiler,
              tagsJson: JSON.stringify(entry.tags),
              watchedWith: entry.watchedWith ?? null,
              startedAt: entry.startedAt,
              completedAt: entry.completedAt,
              updatedAt: entry.updatedAt,
              deletedAt: entry.deletedAt,
            },
          }),
      );

      // Single atomic round-trip to Turso instead of N sequential awaits
      const [first, ...rest] = statements;
      if (first) {
        await db.batch([first, ...rest]);
      }
    }

    return NextResponse.json({
      synced: true,
      mode: "turso-cloud",
      count: entries.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[sync] failed:", err);
    return NextResponse.json(
      { error: "Sync failed. Please try again later." },
      { status: 500 },
    );
  }
}
