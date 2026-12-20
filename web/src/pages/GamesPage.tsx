import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { getIntegratedGamesSorted, filterIntegratedGames } from "../data/integratedGames";
import type { IntegratedGameConfig } from "../types/integratedGames";
import { GameCover } from "../components/GameCover";

const chipBase = "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium";

function GameRow({ game }: { game: IntegratedGameConfig }) {
  return (
    <Link
      to={`/games/${game.id}`}
      className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-slate-800/70"
    >
      <GameCover game={game} size="sm" />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-slate-100 group-hover:text-white">
            {game.name}
          </span>
          {game.vest && (
            <span className={`${chipBase} bg-emerald-500/10 text-emerald-300/90`}>Vest</span>
          )}
          {game.recoil && (
            <span className={`${chipBase} bg-sky-500/10 text-sky-300/90`}>Recoil</span>
          )}
          {game.requiresMod && (
            <span className={`${chipBase} bg-amber-500/10 text-amber-300/90`}>Mod</span>
          )}
          {game.tags?.includes("beta") && (
            <span className={`${chipBase} bg-violet-500/10 text-violet-300/90`}>Beta</span>
          )}
        </div>
      </div>

      <svg
        className="h-4 w-4 shrink-0 text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-slate-300"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  );
}

/**
 * Main games page with filterable list of integrations
 */
export function GamesPage() {
  const [searchQuery, setSearchQuery] = useState("");

  const allGames = useMemo(() => getIntegratedGamesSorted(), []);
  const filteredGames = useMemo(
    () => filterIntegratedGames(allGames, searchQuery),
    [allGames, searchQuery]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Games</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {filteredGames.length} of {allGames.length} integrations
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter games..."
            className="w-full rounded-lg bg-slate-900/70 py-1.5 pl-9 pr-8 text-sm text-white placeholder-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
              aria-label="Clear search"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Games list */}
      {filteredGames.length > 0 ? (
        <div className="overflow-hidden rounded-xl bg-slate-900/50 ring-1 ring-white/10 divide-y divide-white/5">
          {filteredGames.map((game) => (
            <GameRow key={game.id} game={game} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-900/50 p-10 text-center ring-1 ring-white/10">
          <p className="text-sm text-slate-400">
            No games matching "{searchQuery}"
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-2 text-xs text-blue-400 hover:text-blue-300"
          >
            Clear filter
          </button>
        </div>
      )}
    </div>
  );
}
