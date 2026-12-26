"use client";

import { useEffect, useRef, useState } from "react";

const PARTICLE_COLORS = ["#a78bfa", "#22d3ee", "#fb7185", "#fbbf24", "#34d399", "#f472b6"];

interface Burst {
  id: number;
  label: string;
}

interface BurstButtonProps {
  label?: string;
  onTrigger: () => boolean | void;
  className?: string;
  title?: string;
}

/**
 * Tactile action button that emits a lightweight GPU-composited confetti burst
 * and floating +1 / DONE! pop badge when clicked.
 */
export function BurstButton({
  label = "+1 Ep",
  onTrigger,
  className = "",
  title,
}: BurstButtonProps) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const t of timers.current) window.clearTimeout(t);
    };
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const finished = onTrigger();
    const id = nextId.current++;
    setBursts((prev) => [...prev.slice(-2), { id, label: finished ? "DONE!" : "+1!" }]);
    const timer = window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 820);
    timers.current.push(timer);
  };

  return (
    <button
      type="button"
      title={title}
      onClick={handleClick}
      className={`burst-anchor relative shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/30 transition-transform duration-150 active:scale-90 hover:scale-105 cursor-pointer ${className}`}
    >
      <span className="relative z-10">{label}</span>

      {bursts.map((burst) => (
        <span key={burst.id} className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="float-plus-one">{burst.label}</span>
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i / 8) * Math.PI * 2 + 0.3;
            const dist = 28 + (i % 2) * 14;
            const tx = Math.cos(angle) * dist;
            const ty = Math.sin(angle) * dist - 8;
            const color = PARTICLE_COLORS[i % PARTICLE_COLORS.length];
            return (
              <span
                key={i}
                className="burst-particle"
                style={
                  {
                    "--tx": `${tx.toFixed(1)}px`,
                    "--ty": `${ty.toFixed(1)}px`,
                    "--p-color": color,
                    "--p-dur": `${520 + (i % 3) * 90}ms`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </span>
      ))}
    </button>
  );
}
