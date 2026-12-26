"use client";

import { useId } from "react";

interface KinetixLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom geometric Kinetix brand mark:
 * A kinetic faceted "K" intersecting a glowing play-prism inside a rounded squircle.
 */
export function KinetixLogo({ size = 36, className = "" }: KinetixLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `kx-bg-${uid}`;
  const strokeId = `kx-stroke-${uid}`;
  const prismId = `kx-prism-${uid}`;
  const wingId = `kx-wing-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1b1438" />
          <stop offset="52%" stopColor="#101324" />
          <stop offset="100%" stopColor="#0a1f2c" />
        </linearGradient>
        <linearGradient id={strokeId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="50%" stopColor="#e879f9" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id={prismId} x1="16" y1="14" x2="36" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <linearGradient id={wingId} x1="26" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="52%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>

      {/* Rounded squircle badge */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke={`url(#${strokeId})`}
        strokeWidth="1.5"
        strokeOpacity="0.85"
      />

      {/* Left kinetic pillar (stem of "K" / pause-bar motif) */}
      <rect x="16" y="14" width="8.5" height="36" rx="4.25" fill={`url(#${prismId})`} />

      {/* Top angled wing (upper arm of "K") */}
      <path
        d="M27.5 31.2L41.8 15.8C43.2 14.3 45.6 14.2 47.1 15.6C48.7 17 48.8 19.4 47.4 20.9L36.8 32L27.5 31.2Z"
        fill={`url(#${wingId})`}
      />

      {/* Bottom angled wing */}
      <path
        d="M27.5 32.8L36.8 32L47.4 43.1C48.8 44.6 48.7 47 47.1 48.4C45.6 49.8 43.2 49.7 41.8 48.2L27.5 32.8Z"
        fill={`url(#${wingId})`}
      />

      {/* Center right-facing play prism nested in the K */}
      <path
        d="M29.5 27.6C29.5 26.7 30.5 26.1 31.3 26.6L39.6 31.1C40.4 31.5 40.4 32.5 39.6 32.9L31.3 37.4C30.5 37.9 29.5 37.3 29.5 36.4V27.6Z"
        fill="#f8fafc"
        fillOpacity="0.95"
      />

      {/* Tiny cinema spark star */}
      <circle cx="49" cy="14" r="2.2" fill="#67e8f9" />
    </svg>
  );
}
