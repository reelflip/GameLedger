import type { GameItem } from '../types.ts';
import { GameArtwork } from './GameArtwork.tsx';

interface GameCardProps {
  game: GameItem;
  onNavigate: (path: string) => void;
}

export function GameCard({ game, onNavigate }: GameCardProps) {
  const hasRatings = game.totalRatings > 0;
  const platformSummary = game.platforms.slice(0, 3).map((p) => p.name).join(' / ');
  const extraPlatforms = game.platforms.length > 3 ? ` +${game.platforms.length - 3}` : '';
  const genreSummary = game.genres.slice(0, 2).map((g) => g.name).join(' · ');

  return (
    <article className="group bg-[#111218] border border-white/[0.08] rounded-xl overflow-hidden transition-colors duration-150 hover:border-indigo-500/40 flex flex-col">
      <button
        type="button"
        onClick={() => onNavigate(`/games/${game.slug}`)}
        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 flex flex-col h-full cursor-pointer"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#0D0E14]">
          <GameArtwork
            title={game.title}
            coverImage={game.coverImage}
            genres={game.genres}
            releaseYear={game.releaseYear}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#09090D]/90 via-[#09090D]/40 to-transparent pointer-events-none" />
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
            <div className="font-mono text-xs tabular-nums text-slate-200 bg-[#09090D]/80 backdrop-blur-sm border border-white/10 px-2.5 py-1 rounded-md">
              {hasRatings ? (
                <span>
                  <strong className="text-indigo-400 font-semibold">
                    {game.communityRating.toFixed(1)}
                  </strong>
                  <span className="text-slate-400"> / 10</span>
                </span>
              ) : (
                <span className="text-slate-300">Unrated</span>
              )}
            </div>
            {game.isFree ? (
              <span className="text-[11px] font-medium text-blue-300 bg-[#09090D]/80 backdrop-blur-sm border border-white/10 px-2 py-1 rounded-md">
                Free
              </span>
            ) : null}
          </div>
        </div>

        <div className="p-4 flex flex-col flex-1 gap-2">
          <h3 className="font-display text-base font-semibold text-white group-hover:text-indigo-300 transition-colors line-clamp-1">
            {game.title}
          </h3>

          <p className="text-xs text-slate-400 line-clamp-1">
            {genreSummary || 'Game'}
            {genreSummary && game.releaseYear ? ' · ' : ''}
            <span className="tabular-nums">{game.releaseYear}</span>
          </p>

          <div className="mt-auto pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">
              {platformSummary}
              {extraPlatforms}
            </span>
            <span className="font-mono tabular-nums shrink-0 text-slate-300">
              {game.totalReviews} {game.totalReviews === 1 ? 'review' : 'reviews'}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
