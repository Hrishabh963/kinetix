import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kinetix — Local-First Movie, Show & Anime Tracker",
  description:
    "Open-source, local-first tracker for movies, TV shows, and anime with personalised storage, instant search, and zero-latency UX.",
};

export const viewport: Viewport = {
  themeColor: "#08090d",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://s4.anilist.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        <link rel="dns-prefetch" href="https://s4.anilist.co" />
      </head>
      <body className="min-h-dvh overflow-x-clip cinematic-grid-bg selection:bg-violet-500/35 selection:text-violet-100">
        {/* Ambient drifting aurora orbs (pure compositor transforms) */}
        <div className="ambient-aurora" aria-hidden="true">
          <div className="aurora-orb aurora-orb-1" />
          <div className="aurora-orb aurora-orb-2" />
          <div className="aurora-orb aurora-orb-3" />
          <div className="film-grain" />
        </div>
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
