import { useState } from 'react';
import { ArrowRight, Search, ThumbsUp } from 'lucide-react';
import { GameCard } from '../components/GameCard.tsx';
import { SponsoredSlot } from '../components/SponsoredSlot.tsx';
import type {
  CommunityListSummary,
  GameItem,
  LatestReviewSummary,
  PublicConfig,
  TopContributor,
} from '../types.ts';

interface HomePageProps {
  config: PublicConfig | null;
  trending: GameItem[];
  topRated: GameItem[];
  recentlyReviewed: GameItem[];
  recommended: GameItem[];
  latestReviews: LatestReviewSummary[];
  followingReviews: LatestReviewSummary[];
  featuredLists: CommunityListSummary[];
  topContributors: TopContributor[];
  recentlyViewedSlugs: string[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

const SEO_CATEGORIES = [
  {
    slug: 'best-pc-games',
    title: 'Best PC Games',
    subtitle: 'Top community-ranked desktop releases across Steam, Epic, and indie storefronts.',
  },
  {
    slug: 'best-android-games',
    title: 'Best Android Games',
    subtitle: 'Cross-platform mobile hits and native Android titles rated by players.',
  },
  {
    slug: 'best-racing-games',
    title: 'Best Racing Games',
    subtitle: 'Arcade racers and simulation motorsport championships.',
  },
  {
    slug: 'best-multiplayer-games',
    title: 'Best Multiplayer Games',
    subtitle: 'Competitive 5v5 arenas, co-op campaigns, and online sandboxes.',
  },
  {
    slug: 'best-free-games',
    title: 'Best Free Games',
    subtitle: 'Free-to-play and browser-accessible experiences with zero entry cost.',
  },
  {
    slug: 'highest-rated-games',
    title: 'Highest Rated Games',
    subtitle: 'Overall community consensus leaders across all platforms.',
  },
];

export function HomePage({
  config,
  trending,
  topRated,
  recentlyReviewed,
  recommended,
  latestReviews,
  followingReviews,
  featuredLists,
  topContributors,
  recentlyViewedSlugs,
  loading,
  onNavigate,
}: HomePageProps) {
  const [heroSearch, setHeroSearch] = useState('');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    onNavigate(q ? `/discover?q=${encodeURIComponent(q)}` : '/discover');
  };

  const bannerSponsored = config?.sponsoredListings.find(
    (s) => s.placementSlot === 'homepage_banner',
  );
  const betweenSponsored = config?.sponsoredListings.find(
    (s) => s.placementSlot === 'between_content',
  );

  const allPool = [...trending, ...topRated, ...recommended];
  const uniquePool = Array.from(new Map(allPool.map((g) => [g.id, g])).values());
  const personalizedGames = recentlyViewedSlugs.length
    ? uniquePool.filter((g) => !recentlyViewedSlugs.includes(g.slug)).slice(0, 4)
    : recommended.slice(0, 4);

  return (
    <div className="space-y-16">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <div className="absolute inset-0">
          <img
            src="/src/assets/images/hero_gaming_panorama_1797167736356.jpg"
            alt="Atmospheric dark obsidian landscape gaming artwork"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/75 to-[#09090D]/55" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090D] via-[#09090D]/70 to-transparent" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs font-medium tracking-wide text-indigo-300">
              PC · PlayStation · Xbox · Nintendo · Android · iOS · Browser
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]">
              Discover Games. Share Opinions. Find Your Next Favourite.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              An international, player-driven database where every score and review comes from
              real gamers. Rate instantly as a guest or build your reviewer profile.
            </p>

            <form
              onSubmit={handleHeroSearch}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search games, studios, or genres..."
                  className="w-full pl-11 pr-4 py-3.5 bg-[#111218]/95 border border-white/[0.14] rounded-xl text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore Games</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Optional Sponsored Banner */}
        <SponsoredSlot
          listing={bannerSponsored}
          adsEnabled={config?.monetization.adsEnabled && config?.monetization.placements?.homepage_banner}
          slotName="homepage_banner"
          onNavigate={onNavigate}
        />

        {/* 2. Trending Games */}
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Trending Games
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Most active titles across the community right now.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/discover?sort=trending')}
              className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap cursor-pointer"
            >
              View all
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] rounded-xl bg-[#111218] border border-white/[0.06]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {trending.slice(0, 8).map((game) => (
                <GameCard key={game.id} game={game} onNavigate={onNavigate} />
              ))}
            </div>
          )}
        </section>

        {/* 3. Top Rated Games */}
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Top Rated Games
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Ranked dynamically from submitted player ratings out of 10.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/discover?sort=top_rated')}
              className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap cursor-pointer"
            >
              See rankings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {topRated.slice(0, 4).map((game) => (
              <GameCard key={game.id} game={game} onNavigate={onNavigate} />
            ))}
          </div>
        </section>

        {/* Between-content monetization slot */}
        <SponsoredSlot
          listing={betweenSponsored}
          adsEnabled={config?.monetization.adsEnabled && config?.monetization.placements?.between_content}
          slotName="between_content"
          onNavigate={onNavigate}
        />

        {/* 4. Popular Gaming Categories */}
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Popular Gaming Categories
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Explore curated rankings built from live community scores.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SEO_CATEGORIES.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => onNavigate(`/categories/${cat.slug}`)}
                className="text-left p-5 bg-[#111218] border border-white/[0.08] hover:border-indigo-500/40 rounded-xl transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-white group-hover:text-indigo-300 transition-colors">
                    {cat.title}
                  </h3>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition-colors" />
                </div>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{cat.subtitle}</p>
              </button>
            ))}
          </div>
        </section>

        {/* 5. Recently Reviewed & Latest Community Reviews */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-white">
                  Latest Community Reviews
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Written exclusively by verified community members—never editorial placeholders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/discover?sort=most_reviewed')}
                className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap cursor-pointer"
              >
                Browse games
              </button>
            </div>

            {latestReviews.length === 0 ? (
              <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-8 space-y-3">
                <h3 className="font-display text-lg font-semibold text-white">
                  Be the First to Publish a Community Review
                </h3>
                <p className="text-sm text-slate-400 max-w-xl leading-relaxed">
                  We never display fabricated reviews or synthetic scores. Open any game page to
                  submit a quick guest rating or sign in to write the platform&apos;s first full review.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/games/grand-theft-auto-v')}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <span>Rate or Review a Game</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {latestReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/games/${rev.gameSlug}`)}
                        className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                      >
                        {rev.gameTitle}
                        {rev.platformPlayed ? ` · ${rev.platformPlayed}` : ''}
                      </button>
                      <span className="font-mono text-xs tabular-nums text-white bg-indigo-600/20 border border-indigo-500/30 px-2 py-0.5 rounded">
                        {rev.overallScore}/10
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-white">
                      {rev.headline}
                    </h3>
                    <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                      {rev.containsSpoilers
                        ? 'Marked as containing spoilers — open game page to read.'
                        : rev.body}
                    </p>
                    <div className="pt-1 flex items-center justify-between text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/users/${rev.username}`)}
                        className="hover:text-white cursor-pointer"
                      >
                        by {rev.displayName} (@{rev.username})
                      </button>
                      <span className="font-mono tabular-nums">
                        {rev.helpfulCount} helpful ·{' '}
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                Top Contributors
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Players recognized for helpful community reviews.
              </p>
            </div>

            <div className="bg-[#111218] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
              {topContributors.length === 0 ? (
                <div className="p-5 text-sm text-slate-400">
                  Community leaderboard populates automatically as reviewers earn helpful votes.
                </div>
              ) : (
                topContributors.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigate(`/users/${c.username}`)}
                    className="w-full text-left p-4 hover:bg-white/[0.03] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-slate-500 w-5 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{c.displayName}</p>
                        <p className="text-xs text-slate-400 truncate">@{c.username}</p>
                      </div>
                    </div>
                    <div className="text-right text-xs font-mono tabular-nums text-slate-300 shrink-0">
                      {c.reviewCount} reviews · {c.helpfulTotal} helpful
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Followed Reviewers Feed (signed-in users following reviewers) */}
        {followingReviews.length > 0 ? (
          <section className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                From Reviewers You Follow
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Recent critiques from players in your personal feed.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {followingReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/games/${rev.gameSlug}`)}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                    >
                      {rev.gameTitle}
                      {rev.platformPlayed ? ` · ${rev.platformPlayed}` : ''}
                    </button>
                    <span className="font-mono text-xs tabular-nums text-white bg-indigo-600/20 border border-indigo-500/30 px-2 py-0.5 rounded">
                      {rev.overallScore}/10
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {rev.headline}
                  </h3>
                  <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                    {rev.containsSpoilers
                      ? 'Marked as containing spoilers — open game page to read.'
                      : rev.body}
                  </p>
                  <div className="pt-1 flex items-center justify-between text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/users/${rev.username}`)}
                      className="hover:text-white cursor-pointer"
                    >
                      by {rev.displayName} (@{rev.username})
                    </button>
                    <span className="font-mono tabular-nums">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {/* Featured Community Lists */}
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Community Lists &amp; Collections
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Curated game collections ranked and upvoted by players.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/lists')}
              className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap cursor-pointer"
            >
              Browse all lists
            </button>
          </div>

          {featuredLists.length === 0 ? (
            <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Start the First Community Collection
                </h3>
                <p className="text-sm text-slate-400 mt-0.5">
                  Group hidden gems, co-op campaigns, or platform essentials and let players vote.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/lists')}
                className="px-4 py-2 bg-[#161822] hover:bg-indigo-600 border border-white/[0.1] text-xs font-medium text-white rounded-lg whitespace-nowrap transition-colors cursor-pointer"
              >
                Explore Community Lists
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {featuredLists.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => onNavigate(`/lists/${list.slug}`)}
                  className="text-left bg-[#111218] border border-white/[0.08] hover:border-indigo-500/40 rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-400">
                      by @{list.curatorUsername} ·{' '}
                      <span className="font-mono tabular-nums">{list.itemCount} games</span>
                    </p>
                    <h3 className="font-display text-base font-semibold text-white">
                      {list.title}
                    </h3>
                    {list.description ? (
                      <p className="text-xs text-slate-400 line-clamp-2">{list.description}</p>
                    ) : null}
                  </div>
                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs text-indigo-300">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <ThumbsUp className="w-3 h-3" />
                      <span>{list.upvotesCount}</span>
                    </span>
                    <span>View collection</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 6. Recently Reviewed & Games You May Like */}
        <section className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {recentlyViewedSlugs.length > 0 ? 'Games You May Like' : 'Recently Reviewed & Highlighted'}
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Explore additional multi-platform titles across PC, console, mobile, and browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/compare')}
              className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap cursor-pointer"
            >
              Compare two games
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(personalizedGames.length ? personalizedGames : recentlyReviewed.slice(0, 4)).map(
              (game) => (
                <GameCard key={game.id} game={game} onNavigate={onNavigate} />
              ),
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
