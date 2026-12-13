import { useEffect, useState } from 'react';
import { ArrowLeft, Plus, ThumbsUp, Trash2 } from 'lucide-react';
import { GameCard } from '../components/GameCard.tsx';
import { apiFetch } from '../lib/api.ts';
import type { CommunityListSummary, GameItem, UserProfile } from '../types.ts';

interface ListsPageProps {
  listSlug?: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
}

interface ListDetailPayload {
  list: CommunityListSummary & { isOwner: boolean; userId: number };
  items: {
    id: number;
    curatorNote: string;
    position: number;
    game: GameItem;
  }[];
}

export function ListsPage({ listSlug, user, onNavigate, onOpenAuth }: ListsPageProps) {
  const [lists, setLists] = useState<CommunityListSummary[]>([]);
  const [detail, setDetail] = useState<ListDetailPayload | null>(null);
  const [catalogue, setCatalogue] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedGames, setSelectedGames] = useState<{ gameId: number; title: string; note: string }[]>([]);
  const [pickGameId, setPickGameId] = useState<string>('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const loadLists = async () => {
    setLoading(true);
    const [listsRes, gamesRes] = await Promise.all([
      apiFetch<{ lists: CommunityListSummary[] }>('/api/lists'),
      apiFetch<{ games: GameItem[] }>('/api/games?limit=48'),
    ]);
    if (listsRes.ok) setLists(listsRes.data.lists || []);
    if (gamesRes.ok) {
      setCatalogue(gamesRes.data.games || []);
      if (gamesRes.data.games?.[0] && !pickGameId) {
        setPickGameId(String(gamesRes.data.games[0].id));
      }
    }
    setLoading(false);
  };

  const loadDetail = async (slug: string) => {
    setLoading(true);
    const res = await apiFetch<ListDetailPayload>(`/api/lists/${encodeURIComponent(slug)}`);
    if (res.ok) {
      setDetail(res.data);
    } else {
      setDetail(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (listSlug) {
      loadDetail(listSlug);
    } else {
      loadLists();
    }
  }, [listSlug, user?.id]);

  const handleVoteList = async (slug: string) => {
    const res = await apiFetch<{ voted: boolean; upvotesCount: number }>(
      `/api/lists/${encodeURIComponent(slug)}/vote`,
      { method: 'POST' },
    );
    if (res.ok) {
      setLists((prev) =>
        prev.map((l) =>
          l.slug === slug
            ? { ...l, upvotesCount: res.data.upvotesCount, hasVoted: res.data.voted }
            : l,
        ),
      );
      if (detail && detail.list.slug === slug) {
        setDetail({
          ...detail,
          list: {
            ...detail.list,
            upvotesCount: res.data.upvotesCount,
            hasVoted: res.data.voted,
          },
        });
      }
    }
  };

  const handleAddGameToDraft = () => {
    const gid = Number(pickGameId);
    const found = catalogue.find((g) => g.id === gid);
    if (!found) return;
    if (selectedGames.some((s) => s.gameId === gid)) return;
    setSelectedGames((prev) => [...prev, { gameId: gid, title: found.title, note: '' }]);
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setCreateError('');
    setCreating(true);
    const res = await apiFetch<{ list?: CommunityListSummary; error?: string }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description,
        items: selectedGames.map((s) => ({ gameId: s.gameId, curatorNote: s.note })),
      }),
    });
    if (!res.ok || !res.data.list) {
      setCreateError(res.data.error || 'Failed to publish list.');
    } else {
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setSelectedGames([]);
      onNavigate(`/lists/${res.data.list.slug}`);
    }
    setCreating(false);
  };

  if (listSlug) {
    if (loading) {
      return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-slate-400">
          Loading community list...
        </div>
      );
    }
    if (!detail) {
      return (
        <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">List Not Found</h1>
          <button
            type="button"
            onClick={() => onNavigate('/lists')}
            className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            Back to Community Lists
          </button>
        </div>
      );
    }

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <button
          type="button"
          onClick={() => onNavigate('/lists')}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Community Lists</span>
        </button>

        <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs text-slate-400">
              Curated by{' '}
              <button
                type="button"
                onClick={() => onNavigate(`/users/${detail.list.curatorUsername}`)}
                className="text-indigo-300 hover:text-indigo-200 cursor-pointer"
              >
                {detail.list.curatorDisplayName} (@{detail.list.curatorUsername})
              </button>{' '}
              · <span className="font-mono tabular-nums">{detail.items.length} games</span>
            </p>
            <h1 className="font-display text-3xl font-bold text-white">{detail.list.title}</h1>
            {detail.list.description ? (
              <p className="text-sm text-slate-300 leading-relaxed">{detail.list.description}</p>
            ) : null}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleVoteList(detail.list.slug)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                detail.list.hasVoted
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                  : 'border-white/[0.1] bg-[#09090D] text-slate-300 hover:text-white'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">
                Upvote ({detail.list.upvotesCount})
              </span>
            </button>

            {detail.list.isOwner ? (
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`/api/lists/${detail.list.id}`, { method: 'DELETE' });
                  if (res.ok) onNavigate('/lists');
                }}
                aria-label="Delete list"
                className="p-2 text-slate-400 hover:text-rose-400 border border-white/[0.1] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {detail.items.map((item) => (
            <div key={item.id} className="space-y-2">
              <GameCard game={item.game} onNavigate={onNavigate} />
              {item.curatorNote ? (
                <p className="text-xs text-slate-300 bg-[#111218] border border-white/[0.06] rounded-lg px-3 py-2">
                  &ldquo;{item.curatorNote}&rdquo;
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Community Lists
          </h1>
          <p className="text-sm sm:text-base text-slate-400 mt-1">
            Player-curated collections, recommendations, and themed rankings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) {
              onOpenAuth();
            } else {
              setShowCreate((s) => !s);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showCreate ? 'Close Builder' : 'Create List'}</span>
        </button>
      </div>

      {showCreate && user ? (
        <form
          onSubmit={handleCreateList}
          className="bg-[#111218] border border-indigo-500/30 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-white">
            Curate a Community Game List
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">List Title</label>
              <input
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Essential Open-World Co-op Games"
                className="w-full px-3.5 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Add Games (minimum 2)</label>
              <div className="flex gap-2">
                <select
                  value={pickGameId}
                  onChange={(e) => setPickGameId(e.target.value)}
                  className="flex-1 px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
                >
                  {catalogue.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddGameToDraft}
                  className="px-3.5 py-2 bg-[#161822] border border-white/[0.1] text-xs font-medium text-white rounded-lg cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what unites these games and who this list is for..."
              className="w-full px-3.5 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
            />
          </div>

          {selectedGames.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-300">
                Selected Games ({selectedGames.length})
              </p>
              {selectedGames.map((sg, idx) => (
                <div
                  key={sg.gameId}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#09090D] border border-white/[0.08] rounded-lg p-3"
                >
                  <span className="text-xs font-medium text-white sm:w-48 truncate">
                    {idx + 1}. {sg.title}
                  </span>
                  <input
                    type="text"
                    value={sg.note}
                    onChange={(e) =>
                      setSelectedGames((prev) =>
                        prev.map((item) =>
                          item.gameId === sg.gameId ? { ...item, note: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Optional curator note (why it's on this list)..."
                    className="flex-1 px-3 py-1.5 bg-[#111218] border border-white/[0.08] rounded text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedGames((prev) => prev.filter((item) => item.gameId !== sg.gameId))
                    }
                    className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer self-end sm:self-center"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {createError ? <p className="text-xs text-rose-400">{createError}</p> : null}

          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            {creating ? 'Publishing...' : 'Publish List'}
          </button>
        </form>
      ) : null}

      {loading ? (
        <div className="text-sm text-slate-400">Loading community lists...</div>
      ) : lists.length === 0 ? (
        <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-8 space-y-2">
          <h2 className="font-display text-lg font-semibold text-white">
            No Community Lists Published Yet
          </h2>
          <p className="text-sm text-slate-400 max-w-xl">
            Be the first player to curate a themed collection—whether it&apos;s best co-op
            campaigns, handheld favorites, or hidden indie gems.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {lists.map((list) => (
            <article
              key={list.id}
              className="bg-[#111218] border border-white/[0.08] hover:border-indigo-500/40 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/users/${list.curatorUsername}`)}
                    className="hover:text-white cursor-pointer"
                  >
                    by @{list.curatorUsername}
                  </button>
                  <span className="font-mono tabular-nums">{list.itemCount} games</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/lists/${list.slug}`)}
                  className="text-left font-display text-lg font-semibold text-white hover:text-indigo-300 transition-colors cursor-pointer"
                >
                  {list.title}
                </button>
                {list.description ? (
                  <p className="text-sm text-slate-400 line-clamp-2">{list.description}</p>
                ) : null}
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleVoteList(list.slug)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                    list.hasVoted
                      ? 'border-indigo-500 text-indigo-300 bg-indigo-500/10'
                      : 'border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span className="font-mono tabular-nums">{list.upvotesCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/lists/${list.slug}`)}
                  className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  View List
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
