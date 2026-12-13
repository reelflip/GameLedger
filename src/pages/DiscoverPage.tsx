import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { GameCard } from '../components/GameCard.tsx';
import { apiFetch } from '../lib/api.ts';
import type { GameItem, PublicConfig } from '../types.ts';

interface DiscoverPageProps {
  config: PublicConfig | null;
  initialQuery?: string;
  initialSort?: string;
  categorySlug?: string;
  onNavigate: (path: string) => void;
}

const CATEGORY_PRESETS: Record<
  string,
  { title: string; subtitle: string; platform?: string; genre?: string; pricing?: string; sort?: string }
> = {
  'best-pc-games': {
    title: 'Best PC Games',
    subtitle: 'Community-ranked desktop releases across Steam, Epic Games, and indie launchers.',
    platform: 'pc',
    sort: 'top_rated',
  },
  'best-android-games': {
    title: 'Best Android Games',
    subtitle: 'Top-rated mobile and cross-platform Android games evaluated by players.',
    platform: 'android',
    sort: 'top_rated',
  },
  'best-racing-games': {
    title: 'Best Racing Games',
    subtitle: 'Arcade and simulation racing games ranked by handling, graphics, and replayability.',
    genre: 'racing',
    sort: 'top_rated',
  },
  'best-multiplayer-games': {
    title: 'Best Multiplayer Games',
    subtitle: 'Competitive and cooperative multiplayer titles ranked by community score.',
    genre: 'multiplayer',
    sort: 'top_rated',
  },
  'best-free-games': {
    title: 'Best Free Games',
    subtitle: 'Free-to-play PC, mobile, and browser titles with zero upfront cost.',
    pricing: 'free',
    sort: 'top_rated',
  },
  'highest-rated-games': {
    title: 'Highest Rated Games',
    subtitle: 'Highest community-consensus games across every platform on the ledger.',
    sort: 'top_rated',
  },
};

export function DiscoverPage({
  config,
  initialQuery = '',
  initialSort = 'trending',
  categorySlug,
  onNavigate,
}: DiscoverPageProps) {
  const preset = categorySlug ? CATEGORY_PRESETS[categorySlug] : undefined;

  const [query, setQuery] = useState(initialQuery);
  const [platform, setPlatform] = useState(preset?.platform || '');
  const [genre, setGenre] = useState(preset?.genre || '');
  const [year, setYear] = useState('');
  const [minRating, setMinRating] = useState('');
  const [pricing, setPricing] = useState(preset?.pricing || '');
  const [sort, setSort] = useState(preset?.sort || initialSort || 'trending');
  const [page, setPage] = useState(1);

  const [games, setGames] = useState<GameItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (preset) {
      setPlatform(preset.platform || '');
      setGenre(preset.genre || '');
      setPricing(preset.pricing || '');
      setSort(preset.sort || 'top_rated');
      setPage(1);
    } else {
      setSort(initialSort || 'trending');
    }
  }, [categorySlug, initialSort]);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setApiError('');
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (platform) params.set('platform', platform);
      if (genre) params.set('genre', genre);
      if (year) params.set('year', year);
      if (minRating) params.set('minRating', minRating);
      if (pricing) params.set('pricing', pricing);
      if (sort) params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '12');

      try {
        const res = await apiFetch<{ games: GameItem[]; total: number; error?: string }>(
          `/api/games?${params.toString()}`,
        );
        if (active && res.ok) {
          setGames(res.data.games || []);
          setTotal(res.data.total || 0);
        } else if (active) {
          setApiError(res.data?.error || 'Could not reach the game catalogue API.');
        }
      } catch {
        if (active) {
          setApiError('Unable to connect to the server to load the game catalogue.');
        }
      }
      if (active) setLoading(false);
    };

    const timer = setTimeout(load, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, platform, genre, year, minRating, pricing, sort, page, reloadKey]);

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          {preset ? preset.title : 'Discover Games'}
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          {preset
            ? preset.subtitle
            : 'Filter the community catalogue by platform, genre, release year, pricing model, and player consensus.'}
        </p>
      </div>

      {/* Platform quick tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#111218] border border-white/[0.08] rounded-xl">
        <button
          type="button"
          onClick={() => {
            setPlatform('');
            setPage(1);
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            platform === ''
              ? 'bg-indigo-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          All Platforms
        </button>
        {(config?.platforms || []).map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => {
              setPlatform(p.slug);
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              platform === p.slug
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Search & Multi-filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search title, studio, or publisher..."
            className="w-full pl-10 pr-3.5 py-2.5 bg-[#111218] border border-white/[0.1] rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <select
          aria-label="Filter by genre"
          value={genre}
          onChange={(e) => {
            setGenre(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 bg-[#111218] border border-white/[0.1] rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
        >
          <option value="">All Genres</option>
          {(config?.genres || []).map((g) => (
            <option key={g.slug} value={g.slug}>
              {g.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by release year"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 bg-[#111218] border border-white/[0.1] rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
        >
          <option value="">Any Year</option>
          {[2025, 2024, 2023, 2022, 2021, 2020, 2017, 2016, 2013].map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by pricing"
          value={pricing}
          onChange={(e) => {
            setPricing(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 bg-[#111218] border border-white/[0.1] rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
        >
          <option value="">Free &amp; Paid</option>
          <option value="free">Free to Play</option>
          <option value="paid">Paid Releases</option>
        </select>

        <select
          aria-label="Sort games"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 bg-[#111218] border border-white/[0.1] rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
        >
          <option value="trending">Sort: Trending</option>
          <option value="top_rated">Sort: Highest Rated</option>
          <option value="newest">Sort: Newest Releases</option>
          <option value="most_reviewed">Sort: Most Reviewed</option>
        </select>
      </div>

      {/* Minimum rating filter row */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <span>Minimum Rating:</span>
          {['', '7', '8', '9'].map((val) => (
            <button
              key={val || 'any'}
              type="button"
              onClick={() => {
                setMinRating(val);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                minRating === val
                  ? 'border-indigo-500 text-indigo-300 bg-indigo-500/10'
                  : 'border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              {val ? `${val}.0+` : 'Any'}
            </button>
          ))}
        </div>
        <span className="font-mono tabular-nums">
          {total} {total === 1 ? 'game' : 'games'} found
        </span>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] rounded-xl bg-[#111218] border border-white/[0.06]"
            />
          ))}
        </div>
      ) : apiError ? (
        <div className="bg-[#111218] border border-rose-500/30 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-white">
            Unable to Load Game Catalogue
          </p>
          <p className="text-sm text-slate-400 max-w-lg mx-auto">{apiError}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : games.length === 0 ? (
        <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-white">
            No games matched your current filters
          </p>
          <p className="text-sm text-slate-400">
            Try clearing the minimum rating filter or selecting all platforms.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPlatform('');
              setGenre('');
              setYear('');
              setMinRating('');
              setPricing('');
              setPage(1);
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {games.map((game) => (
            <GameCard key={game.id} game={game} onNavigate={onNavigate} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3.5 py-2 text-xs font-medium bg-[#111218] border border-white/[0.1] rounded-lg text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-400 px-3">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3.5 py-2 text-xs font-medium bg-[#111218] border border-white/[0.1] rounded-lg text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
