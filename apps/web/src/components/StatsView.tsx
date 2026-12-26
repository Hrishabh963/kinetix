"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { Clock, Film, Flame, Sparkles, Trophy, Tv } from "lucide-react";
import type { ScoreScale, TrackedMedia, WatchLog } from "@kinetix/core";
import { computeLibraryStats, formatScore } from "@kinetix/core";

interface StatsViewProps {
  items: TrackedMedia[];
  logs: WatchLog[];
  scoreScale: ScoreScale;
  isActive?: boolean;
}

function useCountUp(target: number, durationMs = 680, enabled = true): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (!enabled) {
      setValue(target);
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setValue(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, enabled]);

  return value;
}

export const StatsView = memo(function StatsView({
  items,
  logs,
  scoreScale,
  isActive = true,
}: StatsViewProps) {
  const stats = useMemo(() => computeLibraryStats(items, logs), [items, logs]);
  const totalHours = Math.round(stats.totalMinutesWatched / 60);
  const totalDays = (totalHours / 24).toFixed(1);

  const animatedHours = useCountUp(totalHours, 650, isActive);
  const animatedCompleted = useCountUp(stats.completedCount, 580, isActive);
  const animatedEpisodes = useCountUp(stats.totalEpisodesWatched, 720, isActive);

  const [hoveredDay, setHoveredDay] = useState<{ date: string; count: number } | null>(null);

  const days = useMemo(() => {
    const today = Date.now();
    const list: Array<{ date: string; count: number }> = [];
    for (let i = 34; i >= 0; i--) {
      const d = new Date(today - i * 86400000).toISOString().slice(0, 10);
      list.push({ date: d, count: stats.heatmapDays[d] ?? 0 });
    }
    return list;
  }, [stats.heatmapDays]);

  const maxBucket = useMemo(
    () => Math.max(1, ...stats.scoreBuckets.map((b) => b.count)),
    [stats.scoreBuckets],
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="stagger-grid grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          style={{ "--sibling-index": 1 } as React.CSSProperties}
          className="stagger-item rounded-2xl bg-gradient-to-br from-violet-500/[0.12] to-white/[0.03] border border-violet-400/20 p-4 hover:border-violet-400/40 transition"
        >
          <div className="flex items-center justify-between text-zinc-300 text-xs font-medium">
            <span>Total Watch Time</span>
            <Clock className="w-4 h-4 text-violet-400" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-white">
            {animatedHours}h
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">{totalDays} days of screen time</div>
        </div>

        <div
          style={{ "--sibling-index": 2 } as React.CSSProperties}
          className="stagger-item rounded-2xl bg-gradient-to-br from-emerald-500/[0.12] to-white/[0.03] border border-emerald-400/20 p-4 hover:border-emerald-400/40 transition"
        >
          <div className="flex items-center justify-between text-zinc-300 text-xs font-medium">
            <span>Completed Titles</span>
            <Trophy className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-white">
            {animatedCompleted}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">
            {stats.watchingCount} currently watching
          </div>
        </div>

        <div
          style={{ "--sibling-index": 3 } as React.CSSProperties}
          className="stagger-item rounded-2xl bg-gradient-to-br from-sky-500/[0.12] to-white/[0.03] border border-sky-400/20 p-4 hover:border-sky-400/40 transition"
        >
          <div className="flex items-center justify-between text-zinc-300 text-xs font-medium">
            <span>Episodes Logged</span>
            <Tv className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-white">
            {animatedEpisodes}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">Across TV shows &amp; anime</div>
        </div>

        <div
          style={{ "--sibling-index": 4 } as React.CSSProperties}
          className="stagger-item rounded-2xl bg-gradient-to-br from-amber-500/[0.12] to-white/[0.03] border border-amber-400/20 p-4 hover:border-amber-400/40 transition"
        >
          <div className="flex items-center justify-between text-zinc-300 text-xs font-medium">
            <span>Mean Score</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-amber-300">
            {formatScore(stats.meanScore, scoreScale)}
          </div>
          <div className="mt-0.5 text-xs text-zinc-400">Across {stats.totalTracked} tracked</div>
        </div>
      </div>

      {/* Heatmap + Top Genres */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-sm font-semibold text-white">Watch Activity Heatmap</h3>
            <span className="font-mono-num text-[11px] text-violet-300 min-h-[1rem]">
              {hoveredDay
                ? `${hoveredDay.date} • ${hoveredDay.count} log${hoveredDay.count === 1 ? "" : "s"}`
                : "Last 35 days"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mb-4">Hover cells to inspect daily activity</p>
          <div
            className="grid grid-cols-7 gap-2"
            onMouseLeave={() => setHoveredDay(null)}
          >
            {days.map((d) => {
              const intensity =
                d.count === 0
                  ? "bg-white/[0.05] hover:bg-white/[0.12]"
                  : d.count === 1
                    ? "bg-violet-500/45 shadow-sm shadow-violet-500/20"
                    : d.count === 2
                      ? "bg-violet-500/75 shadow-sm shadow-violet-500/35"
                      : "bg-fuchsia-400 shadow-md shadow-fuchsia-400/40";
              return (
                <div
                  key={d.date}
                  onMouseEnter={() => setHoveredDay(d)}
                  title={`${d.date}: ${d.count} logs`}
                  className={`h-8 rounded-lg ${intensity} border border-white/5 transition-transform duration-150 hover:scale-110 cursor-pointer`}
                />
              );
            })}
          </div>
        </div>

        {/* Top Genres */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5">
          <h3 className="text-sm font-semibold text-white mb-1">Top Genres</h3>
          <p className="text-xs text-zinc-400 mb-4">Your strongest taste affinities</p>
          <div className="space-y-3">
            {stats.topGenres.length === 0 ? (
              <p className="text-xs text-zinc-500">Track more titles to unlock genre analytics.</p>
            ) : (
              stats.topGenres.slice(0, 5).map((g, idx) => {
                const max = stats.topGenres[0]?.count || 1;
                const pct = Math.round((g.count / max) * 100);
                return (
                  <div key={g.genre} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-200 font-medium">{g.genre}</span>
                      <span className="font-mono-num text-zinc-400">{g.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="bar-grow h-full rounded-full bg-gradient-to-r from-violet-500 via-cyan-400 to-fuchsia-400"
                        style={{
                          width: `${pct}%`,
                          animationDelay: `${idx * 65}ms`,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Rating Distribution Mini-Chart */}
      <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5">
        <h3 className="text-sm font-semibold text-white mb-1">Score Distribution</h3>
        <p className="text-xs text-zinc-400 mb-4">How generously (or ruthlessly) you rate</p>
        <div className="flex items-end gap-2 h-24">
          {stats.scoreBuckets.map((bucket) => {
            const pct = bucket.count === 0 ? 6 : Math.max(16, Math.round((bucket.count / maxBucket) * 100));
            return (
              <div
                key={bucket.label}
                className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
              >
                <span className="font-mono-num text-[10px] text-zinc-400 opacity-0 group-hover:opacity-100 transition">
                  {bucket.count}
                </span>
                <div
                  title={`${bucket.label}/10: ${bucket.count} titles`}
                  className={`w-full rounded-t-md transition-all duration-300 ${
                    bucket.count === 0
                      ? "bg-white/[0.06]"
                      : "bg-gradient-to-t from-violet-600/80 via-fuchsia-500/80 to-cyan-300/90 group-hover:brightness-125"
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="font-mono-num text-[10px] text-zinc-500">{bucket.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Kinetix Wrapped Card */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-400/35 bg-gradient-to-br from-violet-950/75 via-[#131426] to-sky-950/60 p-6 shadow-2xl shadow-violet-950/40">
        <div
          className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-fuchsia-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 border border-violet-400/30 px-3 py-1 text-xs font-semibold text-violet-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Kinetix Year-in-Review Card
            </span>
            <h3 className="mt-3 text-xl sm:text-2xl font-extrabold rainbow-text">
              {totalHours} Hours • {stats.byMediaType.movie.count} Movies •{" "}
              {stats.byMediaType.tv.count} Shows • {stats.byMediaType.anime.count} Anime
            </h3>
            <p className="mt-1 text-xs text-zinc-300">
              Top Genre: {stats.topGenres[0]?.genre ?? "Explorer"} • Mean Rating:{" "}
              {formatScore(stats.meanScore, scoreScale)}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-200 bg-black/35 rounded-xl px-4 py-3 border border-white/10 shrink-0">
            <Film className="w-4 h-4 text-cyan-400" />
            <span>100% Local-First Stats</span>
          </div>
        </div>
      </div>
    </div>
  );
});
