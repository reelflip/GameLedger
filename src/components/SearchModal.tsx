import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { GameItem } from '../types.ts';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function SearchModal({ isOpen, onClose, onNavigate }: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await apiFetch<{ games: GameItem[] }>(
        `/api/games?q=${encodeURIComponent(trimmed)}&limit=8`,
      );
      if (res.ok) {
        setResults(res.data.games || []);
      }
      setLoading(false);
    }, 180);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search games"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#111218] border border-white/[0.12] rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                onClose();
                onNavigate(`/discover?q=${encodeURIComponent(query.trim())}`);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search games by title, developer, or publisher..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-white/[0.06]">
          {loading ? (
            <div className="p-6 text-sm text-slate-400">Searching catalogue...</div>
          ) : results.length === 0 ? (
            <div className="p-6 text-sm text-slate-400">
              No matching games found. Press Enter to view the full catalogue.
            </div>
          ) : (
            results.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(`/games/${game.slug}`);
                }}
                className="w-full text-left px-4 py-3 hover:bg-white/[0.04] flex items-center justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{game.title}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {game.developer} · {game.releaseYear} ·{' '}
                    {game.platforms.map((p) => p.name).join(' / ')}
                  </p>
                </div>
                <div className="shrink-0 font-mono text-xs tabular-nums text-indigo-300">
                  {game.totalRatings > 0 ? `${game.communityRating.toFixed(1)}/10` : 'Unrated'}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#0D0E14] border-t border-white/[0.06] flex items-center justify-between text-xs text-slate-400">
          <span>Press Enter to search full catalogue</span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('/discover');
            }}
            className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
          >
            Browse All Filters
          </button>
        </div>
      </div>
    </div>
  );
}
