import { useState } from "react";
import type { IntegratedGameConfig } from "../types/integratedGames";

type CoverSize = "sm" | "lg";

const SIZE_CLASSES: Record<CoverSize, { box: string; text: string }> = {
  sm: { box: "w-12 rounded-md", text: "text-xs" },
  lg: { box: "w-28 md:w-32 rounded-xl", text: "text-3xl" },
};

/** Steam CDN art, portrait first, then the landscape header as a fallback. */
function steamArtUrls(appId: number): string[] {
  const base = `https://cdn.akamai.steamstatic.com/steam/apps/${appId}`;
  return [`${base}/library_600x900.jpg`, `${base}/header.jpg`];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z0-9]/.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

type CoverGame = Pick<IntegratedGameConfig, "name" | "steamAppId" | "coverImage">;

/**
 * Game cover art (2:3 portrait). Prefers a bundled `coverImage`, then Steam
 * library art when a Steam app ID exists, otherwise a neutral initials tile.
 */
export function GameCover({ game, size = "sm" }: { game: CoverGame; size?: CoverSize }) {
  const sources = [
    ...(game.coverImage ? [game.coverImage] : []),
    ...(game.steamAppId ? steamArtUrls(game.steamAppId) : []),
  ];
  const [sourceIndex, setSourceIndex] = useState(0);
  const src = sources[sourceIndex];
  const { box, text } = SIZE_CLASSES[size];

  if (!src) {
    return (
      <div
        aria-hidden
        className={`${box} aspect-[2/3] flex shrink-0 items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900 ring-1 ring-white/10 font-semibold tracking-wide text-slate-300 ${text}`}
      >
        {initials(game.name)}
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={`${game.name} cover art`}
      loading="lazy"
      onError={() => setSourceIndex((i) => i + 1)}
      className={`${box} aspect-[2/3] shrink-0 object-cover bg-slate-800 ring-1 ring-white/10`}
    />
  );
}
