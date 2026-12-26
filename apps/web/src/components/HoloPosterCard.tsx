"use client";

import { memo, useRef, useState } from "react";
import { Film, Sparkles } from "lucide-react";
import type { MediaItem } from "@kinetix/core";

interface HoloPosterCardProps {
  item: MediaItem;
  index?: number;
  badgeText?: string;
  bottomRightText?: string;
  subtitle?: string;
  isTracked?: boolean;
  priority?: boolean;
  onSelect: (media: MediaItem) => void;
}

export const HoloPosterCard = memo(function HoloPosterCard({
  item,
  index = 1,
  badgeText,
  bottomRightText,
  subtitle,
  isTracked = false,
  priority = false,
  onSelect,
}: HoloPosterCardProps) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = cardRef.current;
    if (!el) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = (clientX - rect.left) / rect.width;
      const py = (clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 10;
      const ry = (px - 0.5) * 10;
      el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={() => onSelect(item)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        {
          "--sibling-index": index,
          "--card-glow": item.dominantColor || "#8b5cf6",
        } as React.CSSProperties
      }
      className="stagger-item holo-card group text-left rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden hover:border-violet-400/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
    >
      <div className="relative aspect-[2/3] w-full bg-white/[0.04] overflow-hidden">
        {item.posterUrl && !imgFailed ? (
          <img
            src={item.posterUrl}
            alt={item.title}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-zinc-500"
            style={{
              background: `linear-gradient(155deg, ${item.dominantColor || "#6366f1"}33, rgba(10,12,18,0.95))`,
            }}
          >
            <Film className="w-7 h-7 opacity-75" />
            <span className="text-[10px] px-2 text-center line-clamp-2 opacity-80">
              {item.title}
            </span>
          </div>
        )}

        <div className="holo-glare" aria-hidden="true" />

        <span className="absolute top-2 left-2 rounded-md bg-black/75 backdrop-blur-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-100 border border-white/10">
          {badgeText ?? item.mediaType}
        </span>

        {isTracked && (
          <span
            title="In your library"
            className="absolute top-2 right-2 rounded-full bg-emerald-500/90 p-1 text-white shadow-lg shadow-emerald-500/30"
          >
            <Sparkles className="w-3 h-3" />
          </span>
        )}

        {bottomRightText && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/80 backdrop-blur-md px-2 py-0.5 font-mono-num text-xs font-bold text-amber-300 border border-amber-400/20">
            {bottomRightText}
          </span>
        )}
      </div>

      <div className="p-2.5">
        <div className="font-semibold text-xs text-white truncate group-hover:text-violet-200 transition-colors">
          {item.title}
        </div>
        <div className="mt-0.5 text-[11px] text-zinc-400 truncate flex items-center justify-between gap-2">
          {subtitle ?? `${item.releaseYear ?? "—"} • ${item.genres[0] ?? "Media"}`}
        </div>
      </div>
    </button>
  );
});
