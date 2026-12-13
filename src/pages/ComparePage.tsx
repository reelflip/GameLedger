import { useEffect, useState } from 'react';
import { GameArtwork } from '../components/GameArtwork.tsx';
import { apiFetch } from '../lib/api.ts';
import type { GameItem } from '../types.ts';

interface ComparePageProps {
  onNavigate: (path: string) => void;
}

interface CompareResponse {
  catalogue: { id: number; slug: string; title: string }[];
  gameA: GameItem | null;
  gameB: GameItem | null;
}

export function ComparePage({ onNavigate }: ComparePageProps) {
  const [slugA, setSlugA] = useState('grand-theft-auto-v');
  const [slugB, setSlugB] = useState('elden-ring');
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const res = await apiFetch<CompareResponse>(
        `/api/compare?a=${encodeURIComponent(slugA)}&b=${encodeURIComponent(slugB)}`,
      );
      if (active && res.ok) {
        setData(res.data);
      }
      if (active) setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [slugA, slugB]);

  const gameA = data?.gameA;
  const gameB = data?.gameB;

  const metricRows = [
    { label: 'Community Rating', a: gameA?.communityRating || 0, b: gameB?.communityRating || 0 },
    { label: 'Gameplay', a: gameA?.avgGameplay || 0, b: gameB?.avgGameplay || 0 },
    { label: 'Graphics', a: gameA?.avgGraphics || 0, b: gameB?.avgGraphics || 0 },
    { label: 'Story', a: gameA?.avgStory || 0, b: gameB?.avgStory || 0 },
    { label: 'Replayability', a: gameA?.avgReplayability || 0, b: gameB?.avgReplayability || 0 },
    { label: 'Multiplayer', a: gameA?.avgMultiplayer || 0, b: gameB?.avgMultiplayer || 0 },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Compare Games</h1>
        <p className="text-sm sm:text-base text-slate-400">
          Side-by-side breakdown of community ratings, category sub-scores, platforms, and pricing.
        </p>
      </div>

      {/* Game Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-4 space-y-2">
          <label className="block text-xs font-medium text-slate-400">First Game</label>
          <select
            value={gameA?.slug || slugA}
            onChange={(e) => setSlugA(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            {(data?.catalogue || []).map((c) => (
              <option key={c.id} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-4 space-y-2">
          <label className="block text-xs font-medium text-slate-400">Second Game</label>
          <select
            value={gameB?.slug || slugB}
            onChange={(e) => setSlugB(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            {(data?.catalogue || []).map((c) => (
              <option key={c.id} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !gameA || !gameB ? (
        <div className="h-64 bg-[#111218] border border-white/[0.08] rounded-xl flex items-center justify-center text-sm text-slate-400">
          Loading comparison...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[gameA, gameB].map((game) => (
              <div
                key={game.id}
                className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 flex gap-4 items-start"
              >
                <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden shrink-0 border border-white/[0.08]">
                  <GameArtwork
                    title={game.title}
                    coverImage={game.coverImage}
                    genres={game.genres}
                    releaseYear={game.releaseYear}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/games/${game.slug}`)}
                    className="font-display text-xl font-semibold text-white hover:text-indigo-300 text-left cursor-pointer"
                  >
                    {game.title}
                  </button>
                  <p className="text-xs text-slate-400">
                    {game.developer} · {game.releaseDate}
                  </p>
                  <p className="text-xs text-slate-300">
                    {game.platforms.map((p) => p.name).join(' / ')}
                  </p>
                  <div className="pt-1 flex items-center gap-4 text-xs font-mono tabular-nums">
                    <span className="text-indigo-300 font-semibold">
                      {game.totalRatings > 0
                        ? `${game.communityRating.toFixed(1)} / 10`
                        : 'Unrated'}
                    </span>
                    <span className="text-slate-400">{game.totalRatings} ratings</span>
                    <span className="text-slate-300">
                      {game.isFree
                        ? 'Free'
                        : game.priceUsd !== null
                          ? `$${game.priceUsd.toFixed(2)}`
                          : 'Store Pricing'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Score Bars Comparison */}
          <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-6">
            <h2 className="font-display text-lg font-semibold text-white">
              Community Score Comparison
            </h2>

            <div className="space-y-5">
              {metricRows.map((row) => (
                <div key={row.label} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-indigo-300">
                      {row.a > 0 ? row.a.toFixed(1) : '—'}
                    </span>
                    <span className="font-medium text-slate-200">{row.label}</span>
                    <span className="font-mono tabular-nums text-blue-300">
                      {row.b > 0 ? row.b.toFixed(1) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="h-2 bg-[#09090D] rounded-full overflow-hidden flex justify-end">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all"
                        style={{ width: `${(row.a / 10) * 100}%` }}
                      />
                    </div>
                    <div className="h-2 bg-[#09090D] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${(row.b / 10) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Spec Matrix */}
          <div className="bg-[#111218] border border-white/[0.08] rounded-xl overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#0D0E14] border-b border-white/[0.08] text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-5 font-medium">Attribute</th>
                  <th className="py-3 px-5 font-medium text-white">{gameA.title}</th>
                  <th className="py-3 px-5 font-medium text-white">{gameB.title}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-slate-300">
                <tr>
                  <td className="py-3 px-5 text-slate-400">Genres</td>
                  <td className="py-3 px-5">{gameA.genres.map((g) => g.name).join(' · ')}</td>
                  <td className="py-3 px-5">{gameB.genres.map((g) => g.name).join(' · ')}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 text-slate-400">Platforms</td>
                  <td className="py-3 px-5">{gameA.platforms.map((p) => p.name).join(' / ')}</td>
                  <td className="py-3 px-5">{gameB.platforms.map((p) => p.name).join(' / ')}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 text-slate-400">Release Date</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameA.releaseDate}</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameB.releaseDate}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 text-slate-400">Total Ratings</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameA.totalRatings}</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameB.totalRatings}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 text-slate-400">Total Reviews</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameA.totalReviews}</td>
                  <td className="py-3 px-5 font-mono tabular-nums">{gameB.totalReviews}</td>
                </tr>
                <tr>
                  <td className="py-3 px-5 text-slate-400">Modes</td>
                  <td className="py-3 px-5">{gameA.gameModes.join(' · ') || '—'}</td>
                  <td className="py-3 px-5">{gameB.gameModes.join(' · ') || '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
