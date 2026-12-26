"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  BarChart3,
  Calendar,
  Compass,
  Dices,
  Heart,
  Library,
  ListFilter,
  Play,
  Search,
  Settings2,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import type { MediaItem, MediaType, TrackingStatus, UserEntry, WatchLog } from "@kinetix/core";
import { evaluateSmartFilter, formatScore, formatTotalEpisodes } from "@kinetix/core";
import { BurstButton } from "@/components/BurstButton";
import { CommandSearch } from "@/components/CommandSearch";
import { HoloPosterCard } from "@/components/HoloPosterCard";
import { KinetixLogo } from "@/components/KinetixLogo";
import { MediaModal } from "@/components/MediaModal";
import { PortabilityModal } from "@/components/PortabilityModal";
import { StatsView } from "@/components/StatsView";
import { ToastStack, type ToastMessage } from "@/components/ToastStack";
import {
  LOCAL_STORAGE_KEY,
  flushLocalStore,
  loadLocalStore,
  parseLocalStoreJson,
  scheduleSaveLocalStore,
  type LocalStoreState,
} from "@/lib/local-store";
import { triggerHaptic } from "@/lib/haptics";

type TabKey = "home" | "library" | "calendar" | "lists" | "stats";
type SortKey = "recent" | "score" | "year" | "title";

const NAV_ITEMS = [
  { key: "home", label: "Up Next & Discover", mobileLabel: "Home", icon: Compass },
  { key: "library", label: "Library", mobileLabel: "Library", icon: Library },
  { key: "calendar", label: "Airing Calendar", mobileLabel: "Calendar", icon: Calendar },
  { key: "lists", label: "Lists & Spin", mobileLabel: "Lists", icon: ListFilter },
  { key: "stats", label: "Stats & Wrapped", mobileLabel: "Stats", icon: BarChart3 },
] as const;

export default function HomePage() {
  const [store, setStore] = useState<LocalStoreState | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [visitedTabs, setVisitedTabs] = useState<Set<TabKey>>(() => new Set(["home"]));
  const [trending, setTrending] = useState<MediaItem[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [portabilityOpen, setPortabilityOpen] = useState(false);

  // Library filters & search
  const [libTypeFilter, setLibTypeFilter] = useState<MediaType | "all">("all");
  const [libStatusFilter, setLibStatusFilter] = useState<TrackingStatus | "all">("all");
  const [libFavOnly, setLibFavOnly] = useState(false);
  const [libQuery, setLibQuery] = useState("");
  const [libSort, setLibSort] = useState<SortKey>("recent");

  // Funky roulette state
  const [isSpinning, setIsSpinning] = useState(false);
  const [rouletteLabel, setRouletteLabel] = useState<string | null>(null);
  const [spunPick, setSpunPick] = useState<MediaItem | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  // Non-blocking toast queue
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);
  const toastTimersRef = useRef<Map<number, number>>(new Map());

  const pushToast = useCallback(
    (msg: Omit<ToastMessage, "id">, durationMs = 3400) => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { ...msg, id }]);
      const t = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, t);
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    const t = toastTimersRef.current.get(id);
    if (t !== undefined) {
      window.clearTimeout(t);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Hydrate local-first store immediately on mount & keep cross-tab sync live
  useEffect(() => {
    setStore(loadLocalStore());

    const onStorage = (e: StorageEvent) => {
      if (e.key !== LOCAL_STORAGE_KEY) return;
      const synced = parseLocalStoreJson(e.newValue);
      if (synced) setStore(synced);
    };
    const onPageHide = () => flushLocalStore();

    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onPageHide);
      flushLocalStore();
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
      for (const timer of toastTimersRef.current.values()) window.clearTimeout(timer);
    };
  }, []);

  // Coalesced non-blocking localStorage persistence (keeps INP ultra-low)
  const hasHydratedRef = useRef(false);
  useEffect(() => {
    if (!store) return;
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }
    scheduleSaveLocalStore(store);
  }, [store]);

  // Fetch trending media from edge-cached API
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/metadata/search", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: MediaItem[] } | null) => {
        if (data?.items) setTrending(data.items);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Global Cmd+K / Ctrl+K and "/" search shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (!isTyping && e.key === "/" && !searchOpen && !selectedMedia && !portabilityOpen) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, selectedMedia, portabilityOpen]);

  const switchTab = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  const updateStore = useCallback((updater: (prev: LocalStoreState) => LocalStoreState) => {
    setStore((prev) => (prev ? updater(prev) : prev));
  }, []);

  const trackedItems = useMemo(() => {
    if (!store) return [];
    return Object.values(store.entries)
      .filter((e) => !e.deletedAt && store.mediaMap[e.mediaId])
      .map((entry) => ({
        entry,
        media: store.mediaMap[entry.mediaId]!,
      }))
      .sort((a, b) =>
        b.entry.updatedAt > a.entry.updatedAt ? 1 : b.entry.updatedAt < a.entry.updatedAt ? -1 : 0,
      );
  }, [store]);

  const trackedIds = useMemo(
    () => new Set(trackedItems.map((i) => i.media.id)),
    [trackedItems],
  );

  const upNextItems = useMemo(
    () =>
      trackedItems.filter(
        ({ entry }) => entry.status === "watching" || entry.status === "rewatching",
      ),
    [trackedItems],
  );

  const spotlight = upNextItems[0] ?? null;

  const filteredLibrary = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    const list = trackedItems.filter(({ media, entry }) => {
      if (libTypeFilter !== "all" && media.mediaType !== libTypeFilter) return false;
      if (libStatusFilter !== "all" && entry.status !== libStatusFilter) return false;
      if (libFavOnly && !entry.isFavorite) return false;
      if (q) {
        const hitTitle = media.title.toLowerCase().includes(q);
        const hitRomaji = media.titleRomaji?.toLowerCase().includes(q) ?? false;
        const hitGenre = media.genres.some((g) => g.toLowerCase().includes(q));
        const hitTag = entry.tags.some((t) => t.toLowerCase().includes(q));
        if (!hitTitle && !hitRomaji && !hitGenre && !hitTag) return false;
      }
      return true;
    });

    if (libSort === "recent") return list;
    return [...list].sort((a, b) => {
      switch (libSort) {
        case "score":
          return (b.entry.score ?? -1) - (a.entry.score ?? -1);
        case "year":
          return (b.media.releaseYear ?? 0) - (a.media.releaseYear ?? 0);
        case "title":
          return a.media.title.localeCompare(b.media.title);
      }
    });
  }, [trackedItems, libTypeFilter, libStatusFilter, libFavOnly, libQuery, libSort]);

  const airingItems = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const { media } of trackedItems) {
      if (media.airingStatus === "airing" || media.nextAiringAt) map.set(media.id, media);
    }
    for (const media of trending) {
      if (media.airingStatus === "airing" || media.nextAiringAt) map.set(media.id, media);
    }
    return Array.from(map.values());
  }, [trackedItems, trending]);

  const handleSaveEntry = useCallback(
    (entry: UserEntry, media: MediaItem) => {
      let bumped = false;
      updateStore((prev) => {
        const prevEntry = prev.entries[media.id];
        const prevEp = prevEntry?.progressEpisode ?? 0;
        const now = new Date().toISOString();
        const extraLogs: WatchLog[] = [];
        if (media.mediaType !== "movie" && entry.progressEpisode > prevEp) {
          bumped = true;
          extraLogs.push({
            id: `log-${Date.now()}`,
            entryId: entry.id,
            mediaId: media.id,
            seasonNumber: entry.progressSeason,
            episodeNumber: entry.progressEpisode,
            watchedAt: now,
            updatedAt: now,
          });
        }
        return {
          ...prev,
          mediaMap: { ...prev.mediaMap, [media.id]: media },
          entries: { ...prev.entries, [media.id]: entry },
          watchLogs: extraLogs.length > 0 ? [...extraLogs, ...prev.watchLogs] : prev.watchLogs,
        };
      });
      pushToast({
        text:
          entry.status === "completed"
            ? `Completed ${media.title}`
            : bumped
              ? `Updated ${media.title} • Ep ${entry.progressEpisode}`
              : `Saved ${media.title}`,
        tone: entry.status === "completed" ? "celebrate" : "success",
      });
    },
    [updateStore, pushToast],
  );

  const handleDeleteEntry = useCallback(
    (mediaId: string) => {
      const removedTitle = store?.mediaMap[mediaId]?.title ?? "Title";
      updateStore((prev) => {
        const existing = prev.entries[mediaId];
        if (!existing) return prev;
        return {
          ...prev,
          entries: {
            ...prev.entries,
            [mediaId]: { ...existing, deletedAt: new Date().toISOString() },
          },
        };
      });
      pushToast(
        {
          text: `Removed ${removedTitle}`,
          onUndo: () => {
            updateStore((prev) => {
              const existing = prev.entries[mediaId];
              if (!existing) return prev;
              return {
                ...prev,
                entries: {
                  ...prev.entries,
                  [mediaId]: { ...existing, deletedAt: null, updatedAt: new Date().toISOString() },
                },
              };
            });
          },
        },
        5200,
      );
    },
    [store?.mediaMap, updateStore, pushToast],
  );

  const handleQuickIncrementEpisode = useCallback(
    (media: MediaItem, entry: UserEntry): boolean => {
      void triggerHaptic("light");
      const nextEp = entry.progressEpisode + 1;
      const isFinished = media.totalEpisodes ? nextEp >= media.totalEpisodes : false;
      const now = new Date().toISOString();

      const updatedEntry: UserEntry = {
        ...entry,
        progressEpisode: nextEp,
        status: isFinished ? "completed" : entry.status,
        completedAt: isFinished ? now : entry.completedAt,
        updatedAt: now,
      };

      const newLog: WatchLog = {
        id: `log-${Date.now()}`,
        entryId: entry.id,
        mediaId: media.id,
        seasonNumber: entry.progressSeason,
        episodeNumber: nextEp,
        watchedAt: now,
        updatedAt: now,
      };

      updateStore((prev) => ({
        ...prev,
        entries: { ...prev.entries, [media.id]: updatedEntry },
        watchLogs: [newLog, ...prev.watchLogs],
      }));

      pushToast({
        text: isFinished
          ? `Finished ${media.title}! 🎉`
          : `${media.title} • Ep ${nextEp} logged`,
        tone: isFinished ? "celebrate" : "success",
      });
      return isFinished;
    },
    [updateStore, pushToast],
  );

  const handleSpinWheel = useCallback(() => {
    const planned = trackedItems.filter((i) => i.entry.status === "planned");
    if (planned.length === 0) {
      pushToast({ text: "Add a title to Plan to Watch first!" });
      return;
    }
    if (isSpinning) return;
    void triggerHaptic("medium");
    setIsSpinning(true);
    setSpunPick(null);

    const winner = planned[Math.floor(Math.random() * planned.length)]!;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || planned.length === 1) {
      setSpunPick(winner.media);
      setRouletteLabel(null);
      setIsSpinning(false);
      return;
    }

    let step = 0;
    const totalSteps = 14;
    const tick = () => {
      if (step >= totalSteps) {
        setRouletteLabel(null);
        setSpunPick(winner.media);
        setIsSpinning(false);
        pushToast({ text: `Tonight's pick: ${winner.media.title} 🎲`, tone: "celebrate" });
        return;
      }
      const candidate = planned[step % planned.length]!;
      setRouletteLabel(candidate.media.title);
      step++;
      const nextDelay = 55 + Math.pow(step / totalSteps, 2.2) * 210;
      spinTimerRef.current = window.setTimeout(tick, nextDelay);
    };
    tick();
  }, [trackedItems, isSpinning, pushToast]);

  const handleSelectMedia = useCallback((media: MediaItem) => {
    setSelectedMedia(media);
  }, []);

  if (!store) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 text-zinc-400 text-sm">
        <KinetixLogo size={48} className="animate-pulse drop-shadow-[0_0_24px_rgba(139,92,246,0.55)]" />
        <span>Warming up your library...</span>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-24 sm:pb-12">
      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07080d]/75 backdrop-blur-2xl">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => switchTab("home")}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <KinetixLogo
              size={38}
              className="logo-float drop-shadow-[0_6px_18px_rgba(139,92,246,0.45)] shrink-0"
            />
            <div className="text-left">
              <span className="font-extrabold tracking-tight rainbow-text text-base sm:text-lg">
                Kinetix
              </span>
              <span className="hidden sm:inline-block ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/25">
                Local-First
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 hover:border-violet-400/40 px-3 sm:px-4 py-2 text-xs sm:text-sm text-zinc-200 transition cursor-pointer"
            >
              <Search className="w-4 h-4 text-violet-400" />
              <span className="hidden sm:inline">Search movies, shows, anime...</span>
              <span className="sm:hidden">Search</span>
              <kbd className="hidden md:inline-block rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-mono-num text-zinc-400 border border-white/10">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setPortabilityOpen(true)}
              aria-label="Storage and Preferences"
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 hover:border-white/25 p-2 text-zinc-300 hover:text-white transition cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop Nav Tabs with Anchor-Positioned Sliding Glow Indicator */}
        <nav
          aria-label="Primary navigation"
          className="hidden sm:block mx-auto max-w-6xl px-6 pb-2"
        >
          <div role="tablist" className="kinetix-tablist inline-flex items-center gap-1">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const selected = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchTab(key)}
                  className={`kinetix-tab inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? "text-white bg-white/[0.07]"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${selected ? "text-violet-300" : ""}`} />
                  <span>
                    {key === "library" ? `${label} (${trackedItems.length})` : label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content with Cached SPA Views */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 relative">
        {/* HOME VIEW */}
        <div
          className={`spa-view space-y-8 ${activeTab === "home" ? "view-enter" : "is-inactive"}`}
          aria-hidden={activeTab !== "home"}
          {...(activeTab !== "home" ? ({ inert: "" } as Record<string, string>) : {})}
        >
          {/* Ambient Hero Spotlight Card */}
          {spotlight && (
            <section
              className="relative overflow-hidden rounded-3xl border border-white/15 bg-white/[0.04] p-5 sm:p-7 shadow-2xl"
              style={{
                boxShadow: `0 25px 70px -25px ${spotlight.media.dominantColor}55`,
              }}
            >
              {spotlight.media.backdropUrl && (
                <img
                  src={spotlight.media.backdropUrl}
                  alt=""
                  aria-hidden="true"
                  fetchPriority="high"
                  decoding="async"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-28 scale-105"
                />
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(105deg, rgba(7,8,13,0.95) 22%, rgba(7,8,13,0.72) 58%, ${spotlight.media.dominantColor}33 100%)`,
                }}
                aria-hidden="true"
              />
              <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
                {spotlight.media.posterUrl && (
                  <button
                    type="button"
                    onClick={() => handleSelectMedia(spotlight.media)}
                    className="shrink-0 group cursor-pointer"
                  >
                    <img
                      src={spotlight.media.posterUrl}
                      alt={spotlight.media.title}
                      fetchPriority="high"
                      decoding="async"
                      className="w-24 sm:w-28 aspect-[2/3] rounded-2xl object-cover shadow-2xl ring-1 ring-white/20 group-hover:scale-105 transition-transform duration-300"
                    />
                  </button>
                )}

                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/25 border border-violet-400/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-100">
                      <Play className="w-2.5 h-2.5 fill-current" />
                      Continue Watching
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-200">
                      {spotlight.media.mediaType}
                    </span>
                    {spotlight.entry.audioPref && (
                      <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-200">
                        {spotlight.entry.audioPref}
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight rainbow-text truncate">
                    {spotlight.media.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 line-clamp-2 max-w-2xl">
                    {spotlight.media.overview}
                  </p>

                  {(() => {
                    const denom =
                      spotlight.media.totalEpisodes ??
                      (spotlight.media.nextAiringEpisode && spotlight.media.nextAiringEpisode > 1
                        ? spotlight.media.nextAiringEpisode - 1
                        : undefined);
                    const pct = denom
                      ? Math.min(100, Math.round((spotlight.entry.progressEpisode / denom) * 100))
                      : 45;
                    return (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <div className="flex-1 min-w-[160px] max-w-xs space-y-1">
                          <div className="flex justify-between text-[11px] font-mono-num text-zinc-300">
                            <span>
                              Ep {spotlight.entry.progressEpisode} /{" "}
                              {formatTotalEpisodes(spotlight.media)}
                            </span>
                            <span className="text-amber-300">
                              {formatScore(spotlight.entry.score, store.preferences.scoreScale)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                            <div
                              className="progress-shimmer h-full rounded-full bg-gradient-to-r from-violet-400 via-cyan-300 to-fuchsia-400 transition-all duration-500 ease-out"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {spotlight.media.mediaType !== "movie" && (
                          <BurstButton
                            label="+1 Episode"
                            onTrigger={() =>
                              handleQuickIncrementEpisode(spotlight.media, spotlight.entry)
                            }
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectMedia(spotlight.media)}
                          className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </section>
          )}

          {/* Up Next Queue */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Up Next</h2>
                <p className="text-xs text-zinc-400">
                  Instant 0ms optimistic check-off with tactile pop feedback
                </p>
              </div>
            </div>

            {upNextItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-zinc-400">
                Nothing in your watching queue. Press{" "}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">⌘K</kbd> or{" "}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">/</kbd> to track something!
              </div>
            ) : (
              <div className="stagger-grid grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {upNextItems.map(({ media, entry }, idx) => {
                  const denom =
                    media.totalEpisodes ??
                    (media.nextAiringEpisode && media.nextAiringEpisode > 1
                      ? media.nextAiringEpisode - 1
                      : undefined);
                  const pct = denom
                    ? Math.min(100, Math.round((entry.progressEpisode / denom) * 100))
                    : 45;
                  return (
                    <div
                      key={media.id}
                      style={{ "--sibling-index": idx + 1 } as React.CSSProperties}
                      className="stagger-item group relative overflow-hidden rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-center gap-4 hover:border-violet-400/35 hover:bg-white/[0.06] transition"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectMedia(media)}
                        className="shrink-0 cursor-pointer"
                      >
                        {media.posterUrl ? (
                          <img
                            src={media.posterUrl}
                            alt={media.title}
                            loading="eager"
                            decoding="async"
                            className="w-16 h-24 rounded-xl object-cover ring-1 ring-white/15 group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-16 h-24 rounded-xl bg-white/5 flex items-center justify-center">
                            <Tv className="w-5 h-5 text-zinc-500" />
                          </div>
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                            {media.mediaType}
                          </span>
                          {entry.audioPref && (
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200">
                              {entry.audioPref}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectMedia(media)}
                          className="mt-1 block text-left font-semibold text-sm sm:text-base text-white truncate hover:text-violet-300 transition w-full cursor-pointer"
                        >
                          {media.title}
                        </button>
                        <div className="mt-1 flex items-center justify-between text-xs text-zinc-400">
                          <span className="font-mono-num">
                            Ep {entry.progressEpisode} / {formatTotalEpisodes(media)}
                          </span>
                          <span className="font-mono-num text-amber-300">
                            {formatScore(entry.score, store.preferences.scoreScale)}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="progress-shimmer h-full rounded-full bg-gradient-to-r from-violet-500 via-cyan-400 to-fuchsia-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {media.mediaType !== "movie" && (
                        <BurstButton
                          label="+1 Ep"
                          onTrigger={() => handleQuickIncrementEpisode(media, entry)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Trending & Discover */}
          <section className="defer-section space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Trending Now</h2>
                <p className="text-xs text-zinc-400">
                  Live AniList &amp; TMDB feeds with 3D holographic tilt cards
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="text-xs font-semibold text-violet-300 hover:text-cyan-300 transition cursor-pointer"
              >
                Explore all →
              </button>
            </div>

            <div className="stagger-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {trending.map((item, idx) => (
                <HoloPosterCard
                  key={item.id}
                  item={item}
                  index={idx + 1}
                  isTracked={trackedIds.has(item.id)}
                  onSelect={handleSelectMedia}
                />
              ))}
            </div>
          </section>
        </div>

        {/* LIBRARY VIEW */}
        {visitedTabs.has("library") && (
          <div
            className={`spa-view space-y-4 ${activeTab === "library" ? "view-enter" : "is-inactive"}`}
            aria-hidden={activeTab !== "library"}
            {...(activeTab !== "library" ? ({ inert: "" } as Record<string, string>) : {})}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "movie", "tv", "anime"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLibTypeFilter(t)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize border transition cursor-pointer ${
                      libTypeFilter === t
                        ? "bg-violet-500/25 border-violet-400/50 text-white shadow-sm shadow-violet-500/20"
                        : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {t === "tv" ? "Shows" : t}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setLibFavOnly(!libFavOnly)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                    libFavOnly
                      ? "bg-rose-500/20 border-rose-400/50 text-rose-200"
                      : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${libFavOnly ? "fill-rose-400" : ""}`} />
                  Favorites
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={libQuery}
                    onChange={(e) => setLibQuery(e.target.value)}
                    placeholder="Filter library..."
                    className="w-full sm:w-44 rounded-xl bg-white/5 border border-white/10 pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                  />
                  {libQuery && (
                    <button
                      type="button"
                      onClick={() => setLibQuery("")}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <select
                  value={libStatusFilter}
                  onChange={(e) => setLibStatusFilter(e.target.value as TrackingStatus | "all")}
                  aria-label="Filter by status"
                  className="rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-zinc-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="watching">Watching</option>
                  <option value="completed">Completed</option>
                  <option value="planned">Plan to Watch</option>
                  <option value="paused">On Hold</option>
                  <option value="dropped">Dropped</option>
                </select>

                <label className="inline-flex items-center gap-1 rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs text-zinc-200">
                  <ArrowUpDown className="w-3 h-3 text-violet-300" />
                  <select
                    value={libSort}
                    onChange={(e) => setLibSort(e.target.value as SortKey)}
                    aria-label="Sort library"
                    className="bg-transparent focus:outline-none text-xs"
                  >
                    <option value="recent" className="bg-[#11131a]">Recent</option>
                    <option value="score" className="bg-[#11131a]">Highest Rated</option>
                    <option value="year" className="bg-[#11131a]">Newest Year</option>
                    <option value="title" className="bg-[#11131a]">A–Z Title</option>
                  </select>
                </label>
              </div>
            </div>

            {filteredLibrary.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 py-14 text-center text-sm text-zinc-400">
                No matching titles in your library. Try adjusting filters!
              </div>
            ) : (
              <div className="stagger-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredLibrary.map(({ media, entry }, idx) => (
                  <HoloPosterCard
                    key={media.id}
                    item={media}
                    index={idx + 1}
                    badgeText={entry.status}
                    bottomRightText={
                      entry.score !== null
                        ? formatScore(entry.score, store.preferences.scoreScale)
                        : undefined
                    }
                    subtitle={
                      media.mediaType !== "movie"
                        ? `${media.mediaType.toUpperCase()} • Ep ${entry.progressEpisode}/${formatTotalEpisodes(media)}`
                        : `${media.mediaType.toUpperCase()} • ${media.releaseYear ?? "—"}`
                    }
                    onSelect={handleSelectMedia}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* CALENDAR VIEW */}
        {visitedTabs.has("calendar") && (
          <div
            className={`spa-view space-y-4 ${activeTab === "calendar" ? "view-enter" : "is-inactive"}`}
            aria-hidden={activeTab !== "calendar"}
            {...(activeTab !== "calendar" ? ({ inert: "" } as Record<string, string>) : {})}
          >
            <div>
              <h2 className="text-lg font-bold text-white">Airing Schedule</h2>
              <p className="text-xs text-zinc-400">
                Upcoming episodes for currently airing shows and anime
              </p>
            </div>
            <div className="stagger-grid grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {airingItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMedia(item)}
                  style={{ "--sibling-index": idx + 1 } as React.CSSProperties}
                  className="stagger-item flex items-center gap-4 rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-left hover:border-violet-400/45 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  {item.posterUrl && (
                    <img
                      src={item.posterUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-20 rounded-xl object-cover shrink-0 ring-1 ring-white/10"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Airing • {item.mediaType}
                    </span>
                    <h3 className="mt-1.5 font-semibold text-sm text-white truncate">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {item.nextAiringEpisode ? `Episode ${item.nextAiringEpisode}` : "New Episode"}{" "}
                      {item.nextAiringAt
                        ? `• ${new Date(item.nextAiringAt).toLocaleDateString()}`
                        : "• Weekly"}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* LISTS & SPIN VIEW */}
        {visitedTabs.has("lists") && (
          <div
            className={`spa-view space-y-6 ${activeTab === "lists" ? "view-enter" : "is-inactive"}`}
            aria-hidden={activeTab !== "lists"}
            {...(activeTab !== "lists" ? ({ inert: "" } as Record<string, string>) : {})}
          >
            {/* Funky Roulette Random Picker */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-950/65 via-fuchsia-950/40 to-sky-950/55 border border-violet-400/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl shadow-violet-950/30">
              <div className="space-y-1.5 min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Dices
                    className={`w-5 h-5 text-cyan-300 shrink-0 ${isSpinning ? "spin-dice" : ""}`}
                  />
                  Indecisive? Spin Your Plan-to-Watch Queue
                </h2>
                <p className="text-xs text-zinc-300">
                  Let the roulette wheel pick your next movie, show, or anime.
                </p>
                {rouletteLabel && (
                  <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-black/50 px-3.5 py-2 text-xs font-mono-num font-bold text-cyan-200 border border-cyan-400/30">
                    Rolling: {rouletteLabel}
                  </div>
                )}
                {!rouletteLabel && spunPick && (
                  <button
                    type="button"
                    onClick={() => handleSelectMedia(spunPick)}
                    className="winner-pop mt-2 inline-flex items-center gap-2.5 rounded-xl bg-black/55 hover:bg-black/70 px-3.5 py-2 text-xs font-bold text-amber-300 border border-amber-400/40 shadow-lg shadow-amber-500/10 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Picked: {spunPick.title} →
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={isSpinning}
                onClick={handleSpinWheel}
                className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-60 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-violet-600/30 shrink-0 transition active:scale-95 cursor-pointer"
              >
                {isSpinning ? "Spinning..." : "Spin the Wheel"}
              </button>
            </div>

            {/* Smart Lists */}
            <div className="space-y-4">
              {store.lists.map((list) => {
                const matched = list.smartFilter
                  ? evaluateSmartFilter(trackedItems, list.smartFilter)
                  : [];
                return (
                  <div
                    key={list.id}
                    className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-sm text-white">{list.name}</h3>
                        <p className="text-xs text-zinc-400">{list.description}</p>
                      </div>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-mono-num text-zinc-200">
                        {matched.length} items
                      </span>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-1">
                      {matched.map(({ media }) => (
                        <button
                          key={media.id}
                          type="button"
                          onClick={() => handleSelectMedia(media)}
                          className="shrink-0 w-24 text-left group cursor-pointer"
                        >
                          {media.posterUrl && (
                            <img
                              src={media.posterUrl}
                              alt={media.title}
                              loading="lazy"
                              decoding="async"
                              className="w-24 h-36 rounded-xl object-cover ring-1 ring-white/10 group-hover:ring-violet-400 group-hover:scale-105 transition duration-300"
                            />
                          )}
                          <div className="mt-1 text-[11px] font-medium text-zinc-200 truncate">
                            {media.title}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STATS VIEW */}
        {visitedTabs.has("stats") && (
          <div
            className={`spa-view ${activeTab === "stats" ? "view-enter" : "is-inactive"}`}
            aria-hidden={activeTab !== "stats"}
            {...(activeTab !== "stats" ? ({ inert: "" } as Record<string, string>) : {})}
          >
            <StatsView
              items={trackedItems}
              logs={store.watchLogs}
              scoreScale={store.preferences.scoreScale}
              isActive={activeTab === "stats"}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/10 bg-[#07080d]/90 backdrop-blur-2xl px-2 py-1.5 flex justify-around"
      >
        {NAV_ITEMS.map(({ key, mobileLabel, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => switchTab(key)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold transition ${
                active
                  ? "text-violet-200 bg-violet-500/20"
                  : "text-zinc-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              {mobileLabel}
            </button>
          );
        })}
      </nav>

      {/* Floating Toasts */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Native <dialog> Modals */}
      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectMedia={handleSelectMedia}
        trackedIds={trackedIds}
      />

      <MediaModal
        media={selectedMedia}
        entry={selectedMedia ? store.entries[selectedMedia.id] ?? null : null}
        scoreScale={store.preferences.scoreScale}
        animeTitlePref={store.preferences.animeTitlePref}
        onClose={() => setSelectedMedia(null)}
        onSave={(entry) => selectedMedia && handleSaveEntry(entry, selectedMedia)}
        onDelete={handleDeleteEntry}
      />

      <PortabilityModal
        open={portabilityOpen}
        onClose={() => setPortabilityOpen(false)}
        userId={store.userId}
        mediaMap={store.mediaMap}
        entries={store.entries}
        watchLogs={store.watchLogs}
        lists={store.lists}
        preferences={store.preferences}
        lastSyncedAt={store.lastSyncedAt}
        onUpdatePreferences={(preferences) => updateStore((prev) => ({ ...prev, preferences }))}
        onImportLetterboxd={(rows) => {
          updateStore((prev) => {
            const nextMedia = { ...prev.mediaMap };
            const nextEntries = { ...prev.entries };
            const now = new Date().toISOString();
            for (const row of rows) {
              const id = `import:movie:${row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
              nextMedia[id] = {
                id,
                mediaType: row.mediaType,
                externalIds: {},
                title: row.title,
                overview: "Imported from Letterboxd CSV.",
                dominantColor: "#8b5cf6",
                releaseYear: row.year,
                runtimeMins: 110,
                genres: [],
                studios: [],
                watchProviders: [],
                updatedAt: now,
              };
              nextEntries[id] = {
                id: `entry-${id}`,
                mediaId: id,
                status: row.status,
                score: row.score,
                progressEpisode: 1,
                progressSeason: 1,
                rewatchCount: 0,
                audioPref: null,
                isFavorite: false,
                notes: "",
                hasSpoiler: false,
                tags: ["Letterboxd Import"],
                startedAt: row.watchedAt ?? now,
                completedAt: row.watchedAt ?? now,
                updatedAt: now,
                deletedAt: null,
              };
            }
            return { ...prev, mediaMap: nextMedia, entries: nextEntries };
          });
          pushToast({ text: `Imported ${rows.length} entries!`, tone: "success" });
        }}
        onSyncComplete={(syncedAt) => updateStore((prev) => ({ ...prev, lastSyncedAt: syncedAt }))}
      />
    </div>
  );
}
