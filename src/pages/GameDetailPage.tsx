import { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  MessageSquare,
  Pencil,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { GameArtwork } from '../components/GameArtwork.tsx';
import { AffiliateSection, SponsoredSlot } from '../components/SponsoredSlot.tsx';
import { apiFetch } from '../lib/api.ts';
import { updatePageSeo } from '../lib/seo.ts';
import type {
  AffiliateLink,
  GameItem,
  GameQuestionItem,
  PublicConfig,
  RatingRecord,
  ReviewItem,
  UserProfile,
} from '../types.ts';

interface GameDetailPageProps {
  slug: string;
  user: UserProfile | null;
  config: PublicConfig | null;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
  onViewedGame: (slug: string) => void;
}

interface GameDetailPayload {
  game: GameItem;
  distribution: Record<number, number>;
  ratingBreakdown: { registeredCount: number; guestCount: number };
  myRating: RatingRecord | null;
  myReview: {
    id: number;
    overallScore: number;
    headline: string;
    body: string;
    pros: string[];
    cons: string[];
    platformPlayed?: string | null;
    playStatus?: string | null;
    containsSpoilers?: boolean;
  } | null;
  isFavourite: boolean;
  affiliateLinks: AffiliateLink[];
}

function formatPlayStatus(status?: string | null): string {
  if (status === 'playing') return 'Currently Playing';
  if (status === 'dropped') return 'Dropped';
  return 'Completed';
}

export function GameDetailPage({
  slug,
  user,
  config,
  onNavigate,
  onOpenAuth,
  onViewedGame,
}: GameDetailPageProps) {
  const [detail, setDetail] = useState<GameDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Rating Form State
  const [overallScore, setOverallScore] = useState<number>(8);
  const [gameplayScore, setGameplayScore] = useState<string>('');
  const [graphicsScore, setGraphicsScore] = useState<string>('');
  const [storyScore, setStoryScore] = useState<string>('');
  const [replayabilityScore, setReplayabilityScore] = useState<string>('');
  const [multiplayerScore, setMultiplayerScore] = useState<string>('');
  const [showSubScores, setShowSubScores] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [challenge, setChallenge] = useState<{ prompt: string; challengeToken: string } | null>(
    null,
  );
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState('');
  const [ratingError, setRatingError] = useState('');

  // Reviews State
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [reviewSort, setReviewSort] = useState('newest');
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Write / Edit Review State
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revScore, setRevScore] = useState(8);
  const [revHeadline, setRevHeadline] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revPros, setRevPros] = useState('');
  const [revCons, setRevCons] = useState('');
  const [revPlatformPlayed, setRevPlatformPlayed] = useState('');
  const [revPlayStatus, setRevPlayStatus] = useState('completed');
  const [revContainsSpoilers, setRevContainsSpoilers] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<number, boolean>>({});
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState('');

  // Community Tabs & Q&A State
  const [activeTab, setActiveTab] = useState<'reviews' | 'qa'>('reviews');
  const [questions, setQuestions] = useState<GameQuestionItem[]>([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [questionBusy, setQuestionBusy] = useState(false);
  const [questionError, setQuestionError] = useState('');
  const [answerInputs, setAnswerInputs] = useState<Record<number, string>>({});

  // Comments & Reports
  const [commentInputs, setCommentInputs] = useState<Record<number, string>>({});
  const [reportTargetId, setReportTargetId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('Spam or promotion');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const loadGameDetail = async () => {
    setLoading(true);
    setNotFound(false);
    const res = await apiFetch<GameDetailPayload>(`/api/games/${encodeURIComponent(slug)}`);
    if (!res.ok) {
      setNotFound(res.status === 404);
      setLoading(false);
      return;
    }
    const payload = res.data;
    setDetail(payload);
    onViewedGame(slug);

    if (payload.myRating) {
      setOverallScore(payload.myRating.overallScore);
      setGameplayScore(payload.myRating.gameplayScore ? String(payload.myRating.gameplayScore) : '');
      setGraphicsScore(payload.myRating.graphicsScore ? String(payload.myRating.graphicsScore) : '');
      setStoryScore(payload.myRating.storyScore ? String(payload.myRating.storyScore) : '');
      setReplayabilityScore(
        payload.myRating.replayabilityScore ? String(payload.myRating.replayabilityScore) : '',
      );
      setMultiplayerScore(
        payload.myRating.multiplayerScore ? String(payload.myRating.multiplayerScore) : '',
      );
    }

    if (payload.myReview) {
      setRevScore(payload.myReview.overallScore);
      setRevHeadline(payload.myReview.headline);
      setRevBody(payload.myReview.body);
      setRevPros((payload.myReview.pros || []).join('\n'));
      setRevCons((payload.myReview.cons || []).join('\n'));
      setRevPlatformPlayed(
        payload.myReview.platformPlayed || payload.game.platforms[0]?.name || 'PC',
      );
      setRevPlayStatus(payload.myReview.playStatus || 'completed');
      setRevContainsSpoilers(Boolean(payload.myReview.containsSpoilers));
    } else {
      setRevPlatformPlayed((prev) => prev || payload.game.platforms[0]?.name || 'PC');
    }

    const g = payload.game;
    updatePageSeo({
      title: `${g.title} (${g.releaseYear}) – Reviews & Community Rating`,
      description: `${g.title} by ${g.developer}. Read player reviews, inspect category scores, and submit your rating.`,
      path: `/games/${g.slug}`,
      image: g.coverImage,
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'VideoGame',
        name: g.title,
        description: g.description,
        datePublished: g.releaseDate,
        author: { '@type': 'Organization', name: g.developer },
        publisher: { '@type': 'Organization', name: g.publisher },
        gamePlatform: g.platforms.map((p) => p.name),
        genre: g.genres.map((gen) => gen.name),
        ...(g.totalRatings > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: g.communityRating,
                bestRating: 10,
                worstRating: 1,
                ratingCount: g.totalRatings,
              },
            }
          : {}),
      },
    });

    setLoading(false);
  };

  const loadReviews = async () => {
    setReviewsLoading(true);
    const res = await apiFetch<{ reviews: ReviewItem[]; total: number }>(
      `/api/games/${encodeURIComponent(slug)}/reviews?sort=${reviewSort}&page=${reviewPage}&limit=10`,
    );
    if (res.ok) {
      setReviews(res.data.reviews || []);
      setReviewsTotal(res.data.total || 0);
    }
    setReviewsLoading(false);
  };

  const loadQuestions = async () => {
    setQaLoading(true);
    const res = await apiFetch<{ questions: GameQuestionItem[] }>(
      `/api/games/${encodeURIComponent(slug)}/questions`,
    );
    if (res.ok) {
      setQuestions(res.data.questions || []);
    }
    setQaLoading(false);
  };

  useEffect(() => {
    loadGameDetail();
    loadQuestions();
  }, [slug, user?.id]);

  useEffect(() => {
    loadReviews();
  }, [slug, reviewSort, reviewPage, user?.id]);

  const handleRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRatingBusy(true);
    setRatingMessage('');
    setRatingError('');

    const res = await apiFetch<{
      error?: string;
      message?: string;
      requiresChallenge?: boolean;
      challenge?: { prompt: string; challengeToken: string };
    }>(`/api/games/${encodeURIComponent(slug)}/rate`, {
      method: 'POST',
      body: JSON.stringify({
        overallScore,
        gameplayScore: gameplayScore ? Number(gameplayScore) : null,
        graphicsScore: graphicsScore ? Number(graphicsScore) : null,
        storyScore: storyScore ? Number(storyScore) : null,
        replayabilityScore: replayabilityScore ? Number(replayabilityScore) : null,
        multiplayerScore: multiplayerScore ? Number(multiplayerScore) : null,
        website_url: honeypot,
        challengeToken: challenge?.challengeToken,
        challengeAnswer: challengeAnswer.trim(),
      }),
    });

    if (!res.ok) {
      if (res.data.requiresChallenge && res.data.challenge) {
        setChallenge(res.data.challenge);
        setChallengeAnswer('');
      }
      setRatingError(res.data.error || 'Could not submit rating.');
    } else {
      setChallenge(null);
      setChallengeAnswer('');
      setRatingMessage(res.data.message || 'Rating submitted.');
      await loadGameDetail();
    }
    setRatingBusy(false);
  };

  const handleToggleFavourite = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const res = await apiFetch<{ isFavourite: boolean }>(
      `/api/games/${encodeURIComponent(slug)}/favourite`,
      { method: 'POST' },
    );
    if (res.ok && detail) {
      setDetail({ ...detail, isFavourite: res.data.isFavourite });
    }
  };

  const handlePublishReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setReviewSubmitting(true);
    setReviewFeedback('');

    const prosArr = revPros
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const consArr = revCons
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await apiFetch<{ error?: string }>(`/api/games/${encodeURIComponent(slug)}/reviews`, {
      method: 'POST',
      body: JSON.stringify({
        overallScore: revScore,
        headline: revHeadline,
        body: revBody,
        pros: prosArr,
        cons: consArr,
        platformPlayed: revPlatformPlayed,
        playStatus: revPlayStatus,
        containsSpoilers: revContainsSpoilers,
      }),
    });

    if (!res.ok) {
      setReviewFeedback(res.data.error || 'Failed to publish review.');
    } else {
      setShowReviewForm(false);
      setReviewFeedback('Review published to community feed.');
      await Promise.all([loadGameDetail(), loadReviews()]);
    }
    setReviewSubmitting(false);
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setQuestionError('');
    setQuestionBusy(true);
    const res = await apiFetch<{ question?: GameQuestionItem; error?: string }>(
      `/api/games/${encodeURIComponent(slug)}/questions`,
      {
        method: 'POST',
        body: JSON.stringify({ question: newQuestion }),
      },
    );
    if (!res.ok || !res.data.question) {
      setQuestionError(res.data.error || 'Could not post question.');
    } else {
      setQuestions((prev) => [res.data.question!, ...prev]);
      setNewQuestion('');
    }
    setQuestionBusy(false);
  };

  const handlePostAnswer = async (questionId: number) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const text = (answerInputs[questionId] || '').trim();
    if (text.length < 4) return;
    const res = await apiFetch<{ answer?: GameQuestionItem['answers'][number] }>(
      `/api/questions/${questionId}/answers`,
      {
        method: 'POST',
        body: JSON.stringify({ answer: text }),
      },
    );
    if (res.ok && res.data.answer) {
      setAnswerInputs((prev) => ({ ...prev, [questionId]: '' }));
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId ? { ...q, answers: [...q.answers, res.data.answer!] } : q,
        ),
      );
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    const res = await apiFetch(`/api/reviews/${reviewId}`, { method: 'DELETE' });
    if (res.ok) {
      setRevHeadline('');
      setRevBody('');
      setRevPros('');
      setRevCons('');
      await Promise.all([loadGameDetail(), loadReviews()]);
    }
  };

  const handleVoteHelpful = async (reviewId: number) => {
    const res = await apiFetch<{ voted: boolean; helpfulCount: number }>(
      `/api/reviews/${reviewId}/helpful`,
      { method: 'POST' },
    );
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, helpfulCount: res.data.helpfulCount, hasVotedHelpful: res.data.voted }
            : r,
        ),
      );
    }
  };

  const handlePostComment = async (reviewId: number) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const text = (commentInputs[reviewId] || '').trim();
    if (!text) return;
    const res = await apiFetch<{ comment: ReviewItem['comments'][number] }>(
      `/api/reviews/${reviewId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      },
    );
    if (res.ok) {
      setCommentInputs((prev) => ({ ...prev, [reviewId]: '' }));
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId ? { ...r, comments: [...r.comments, res.data.comment] } : r,
        ),
      );
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetId) return;
    const res = await apiFetch(`/api/reviews/${reportTargetId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason: reportReason, details: reportDetails }),
    });
    if (res.ok) {
      setReportSent(true);
      setTimeout(() => {
        setReportTargetId(null);
        setReportSent(false);
        setReportDetails('');
      }, 1200);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-slate-400">
        Loading game ledger...
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">Game Not Found</h1>
        <p className="text-sm text-slate-400">
          We couldn&apos;t find a game matching that URL in the catalogue.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/discover')}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Browse Catalogue
        </button>
      </div>
    );
  }

  const { game, distribution, ratingBreakdown, myRating, myReview, isFavourite, affiliateLinks } =
    detail;

  const maxDistCount = Math.max(1, ...Object.values(distribution));
  const detailSponsored = config?.sponsoredListings.find(
    (s) => s.placementSlot === 'game_detail',
  );

  const subScores = [
    { label: 'Gameplay', value: game.avgGameplay },
    { label: 'Graphics', value: game.avgGraphics },
    { label: 'Story', value: game.avgStory },
    { label: 'Replayability', value: game.avgReplayability },
    { label: 'Multiplayer', value: game.avgMultiplayer },
  ];

  return (
    <div className="pb-12">
      {/* Banner & Hero Metadata */}
      <section className="relative border-b border-white/[0.08] overflow-hidden">
        <div className="absolute inset-0">
          {game.bannerImage ? (
            <img
              src={game.bannerImage}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-25 blur-[2px]"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/85 to-[#09090D]/65" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-3 max-w-[260px]">
              <div className="aspect-[3/4] rounded-xl overflow-hidden border border-white/[0.12] shadow-2xl">
                <GameArtwork
                  title={game.title}
                  coverImage={game.coverImage}
                  genres={game.genres}
                  releaseYear={game.releaseYear}
                />
              </div>
            </div>

            <div className="lg:col-span-9 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs text-indigo-300">
                    {game.genres.map((g) => g.name).join(' · ')}
                    {game.ageRating ? ` · ${game.ageRating}` : ''}
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                    {game.title}
                  </h1>
                  <p className="text-sm text-slate-400">
                    Developed by <span className="text-slate-200">{game.developer}</span> ·
                    Published by <span className="text-slate-200">{game.publisher}</span> ·
                    Released <span className="font-mono tabular-nums">{game.releaseDate}</span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleFavourite}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      isFavourite
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-[#111218] border-white/[0.1] text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{isFavourite ? 'Saved in Favourites' : 'Save Favourite'}</span>
                  </button>
                </div>
              </div>

              <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
                {game.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/[0.08] text-sm">
                <div>
                  <span className="block text-xs text-slate-400">Platforms</span>
                  <span className="text-slate-200">
                    {game.platforms.map((p) => p.name).join(' / ')}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-400">Game Modes</span>
                  <span className="text-slate-200">
                    {game.gameModes.join(' · ') || 'Single-player'}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-400">Official Links</span>
                  <div className="flex flex-wrap gap-3 mt-0.5">
                    {game.officialWebsite ? (
                      <a
                        href={game.officialWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 text-xs"
                      >
                        <span>Official Site</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                    {game.storeLinks.map((store) => (
                      <a
                        key={store.label}
                        href={store.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white text-xs"
                      >
                        <span>
                          {store.label}
                          {store.priceLabel ? ` (${store.priceLabel})` : ''}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Main Column: Community Ratings + Reviews */}
        <div className="lg:col-span-8 space-y-10">
          {/* Community Rating Breakdown */}
          <section className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Community Score Breakdown
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Calculated dynamically from player submissions ({ratingBreakdown.registeredCount}{' '}
                  registered · {ratingBreakdown.guestCount} guest unverified ownership).
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono text-4xl font-bold tabular-nums text-white">
                  {game.totalRatings > 0 ? game.communityRating.toFixed(1) : '—'}
                  <span className="text-base text-slate-500 font-normal"> / 10</span>
                </div>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  {game.totalRatings} {game.totalRatings === 1 ? 'rating' : 'ratings'} ·{' '}
                  {game.totalReviews} {game.totalReviews === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* 1..10 Distribution */}
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-slate-300 mb-3">
                  Score Distribution (1–10)
                </h3>
                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((score) => {
                  const cnt = distribution[score] || 0;
                  const pct = game.totalRatings > 0 ? (cnt / maxDistCount) * 100 : 0;
                  return (
                    <div key={score} className="flex items-center gap-3 text-xs">
                      <span className="w-5 font-mono tabular-nums text-slate-400 text-right">
                        {score}
                      </span>
                      <div className="flex-1 h-2 bg-[#09090D] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 font-mono tabular-nums text-slate-400 text-right">
                        {cnt}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Sub-scores */}
              <div className="space-y-4">
                <h3 className="text-xs font-medium text-slate-300">Category Averages</h3>
                {subScores.map((sub) => (
                  <div key={sub.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{sub.label}</span>
                      <span className="font-mono tabular-nums text-indigo-300">
                        {sub.value > 0 ? `${sub.value.toFixed(1)} / 10` : 'No scores yet'}
                      </span>
                    </div>
                    <div className="h-2 bg-[#09090D] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${(sub.value / 10) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Guest & User Rating Submission Box */}
          <section className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {myRating ? 'Update Your Rating' : 'Rate This Game'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {user
                    ? `Signed in as ${user.displayName}. Your rating is linked to your account.`
                    : 'No registration required. Guest ratings are stored securely per browser session and labelled as unverified ownership.'}
                </p>
              </div>
              {myRating ? (
                <span className="text-xs font-mono tabular-nums text-indigo-300">
                  Your active score: {myRating.overallScore}/10
                </span>
              ) : null}
            </div>

            <form onSubmit={handleRateSubmit} className="space-y-5">
              {/* Hidden honeypot field */}
              <input
                type="text"
                name="website_url"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
              />

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Overall Score (1–10)
                </label>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOverallScore(val)}
                      className={`py-2.5 text-sm font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                        overallScore === val
                          ? 'bg-indigo-600 border-indigo-400 text-white font-semibold'
                          : 'bg-[#09090D] border-white/[0.1] text-slate-300 hover:border-white/30'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowSubScores((s) => !s)}
                  className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  {showSubScores
                    ? 'Hide optional category ratings'
                    : '+ Add optional Gameplay, Graphics, Story & Replayability scores'}
                </button>

                {showSubScores ? (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-3">
                    {[
                      { label: 'Gameplay', val: gameplayScore, set: setGameplayScore },
                      { label: 'Graphics', val: graphicsScore, set: setGraphicsScore },
                      { label: 'Story', val: storyScore, set: setStoryScore },
                      { label: 'Replayability', val: replayabilityScore, set: setReplayabilityScore },
                      { label: 'Multiplayer', val: multiplayerScore, set: setMultiplayerScore },
                    ].map((field) => (
                      <div key={field.label}>
                        <label className="block text-xs text-slate-400 mb-1">
                          {field.label}
                        </label>
                        <select
                          value={field.val}
                          onChange={(e) => field.set(e.target.value)}
                          className="w-full px-2.5 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white font-mono"
                        >
                          <option value="">Skip</option>
                          {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={String(n)}>
                              {n}/10
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {challenge ? (
                <div className="p-4 bg-[#09090D] border border-amber-500/40 rounded-lg space-y-2">
                  <p className="text-xs font-medium text-amber-300">{challenge.prompt}</p>
                  <input
                    type="text"
                    required
                    value={challengeAnswer}
                    onChange={(e) => setChallengeAnswer(e.target.value)}
                    placeholder="Enter answer to continue"
                    className="w-48 px-3 py-2 text-sm bg-[#111218] border border-white/[0.15] rounded-lg text-white"
                  />
                </div>
              ) : null}

              {ratingError ? (
                <p className="text-xs text-rose-400">{ratingError}</p>
              ) : null}
              {ratingMessage ? (
                <p className="text-xs text-emerald-300">{ratingMessage}</p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={ratingBusy}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {ratingBusy
                    ? 'Saving...'
                    : myRating
                      ? 'Update Rating'
                      : 'Submit Rating'}
                </button>
                {!user ? (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Want to write a full review? Sign in or register
                  </button>
                ) : null}
              </div>
            </form>
          </section>

          {/* Community Reviews & Q&A Section */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className={`pb-2 -mb-[17px] text-sm font-display font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'reviews'
                      ? 'text-white border-indigo-500'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  Community Reviews ({reviewsTotal})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('qa')}
                  className={`pb-2 -mb-[17px] text-sm font-display font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'qa'
                      ? 'text-white border-indigo-500'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Community Q&amp;A ({questions.length})</span>
                </button>
              </div>

              {activeTab === 'reviews' ? (
                <div className="flex items-center gap-3">
                  <select
                    aria-label="Sort reviews"
                    value={reviewSort}
                    onChange={(e) => {
                      setReviewSort(e.target.value);
                      setReviewPage(1);
                    }}
                    className="px-3 py-2 bg-[#111218] border border-white/[0.1] rounded-lg text-xs text-slate-200"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="helpful">Most Helpful</option>
                    <option value="highest">Highest Rated</option>
                    <option value="lowest">Lowest Rated</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        onOpenAuth();
                      } else {
                        setShowReviewForm((s) => !s);
                      }
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {myReview ? 'Edit Your Review' : 'Write a Review'}
                  </button>
                </div>
              ) : null}
            </div>

            {activeTab === 'reviews' ? (
              <>
                {/* Write / Edit Review Form */}
                {showReviewForm && user ? (
                  <form
                    onSubmit={handlePublishReview}
                    className="bg-[#111218] border border-indigo-500/30 rounded-xl p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-semibold text-white">
                        {myReview ? 'Edit Your Review' : `Review ${game.title}`}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowReviewForm(false)}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Your Score</label>
                        <select
                          value={revScore}
                          onChange={(e) => setRevScore(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white font-mono"
                        >
                          {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 10
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Platform Played</label>
                        <select
                          value={revPlatformPlayed}
                          onChange={(e) => setRevPlatformPlayed(e.target.value)}
                          className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
                        >
                          {game.platforms.map((p) => (
                            <option key={p.slug} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                          <option value="Cross-Platform">Cross-Platform</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Play Status</label>
                        <select
                          value={revPlayStatus}
                          onChange={(e) => setRevPlayStatus(e.target.value)}
                          className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
                        >
                          <option value="completed">Completed</option>
                          <option value="playing">Currently Playing</option>
                          <option value="dropped">Dropped</option>
                        </select>
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={revContainsSpoilers}
                            onChange={(e) => setRevContainsSpoilers(e.target.checked)}
                            className="rounded border-white/20"
                          />
                          <span>Contains story spoilers</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Review Headline</label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={revHeadline}
                        onChange={(e) => setRevHeadline(e.target.value)}
                        placeholder="Summarize your verdict in one clear sentence"
                        className="w-full px-3.5 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Written Review</label>
                      <textarea
                        required
                        minLength={20}
                        rows={5}
                        value={revBody}
                        onChange={(e) => setRevBody(e.target.value)}
                        placeholder="Share detailed thoughts on gameplay loop, performance, story, and replay value..."
                        className="w-full px-3.5 py-2.5 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white leading-relaxed"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Pros (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={revPros}
                          onChange={(e) => setRevPros(e.target.value)}
                          placeholder="Responsive combat&#10;Dense world design"
                          className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Cons (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={revCons}
                          onChange={(e) => setRevCons(e.target.value)}
                          placeholder="Occasional frame drops"
                          className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                        />
                      </div>
                    </div>

                    {reviewFeedback ? (
                      <p className="text-xs text-rose-400">{reviewFeedback}</p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={reviewSubmitting}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
                    >
                      {reviewSubmitting ? 'Publishing...' : 'Publish Review'}
                    </button>
                  </form>
                ) : null}

                {/* Reviews List */}
                {reviewsLoading ? (
                  <div className="p-6 bg-[#111218] border border-white/[0.08] rounded-xl text-sm text-slate-400">
                    Loading community reviews...
                  </div>
                ) : reviews.length === 0 ? (
                  <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-8 space-y-2">
                    <p className="font-display text-base font-semibold text-white">
                      No written reviews yet for {game.title}
                    </p>
                    <p className="text-sm text-slate-400">
                      Be the first registered player to publish an in-depth review.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {reviews.map((rev) => {
                      const isSpoilerHidden = Boolean(
                        rev.containsSpoilers && !revealedSpoilers[rev.id],
                      );
                      return (
                        <article
                          key={rev.id}
                          className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/users/${rev.authorUsername}`)}
                                  className="font-medium text-slate-200 hover:text-indigo-300 cursor-pointer"
                                >
                                  {rev.authorDisplayName} (@{rev.authorUsername})
                                </button>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {new Date(rev.createdAt).toLocaleDateString()}
                                </span>
                                {rev.platformPlayed ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-slate-300">
                                      Played on {rev.platformPlayed}
                                    </span>
                                  </>
                                ) : null}
                                {rev.playStatus ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-indigo-300">
                                      {formatPlayStatus(rev.playStatus)}
                                    </span>
                                  </>
                                ) : null}
                              </div>
                              <h3 className="font-display text-lg font-semibold text-white mt-1">
                                {rev.headline}
                              </h3>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold tabular-nums text-indigo-300 bg-indigo-600/15 border border-indigo-500/30 px-2.5 py-1 rounded-md">
                                {rev.overallScore}/10
                              </span>
                              {rev.isOwner ? (
                                <>
                                  <button
                                    type="button"
                                    aria-label="Edit review"
                                    onClick={() => setShowReviewForm(true)}
                                    className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete review"
                                    onClick={() => handleDeleteReview(rev.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </div>

                          {isSpoilerHidden ? (
                            <div className="bg-[#09090D] border border-amber-500/25 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs text-amber-200">
                                This review contains story spoilers flagged by the author.
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: true }))
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#161822] hover:bg-indigo-600 border border-white/[0.1] text-xs font-medium text-white rounded-lg transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Reveal Spoiler Review</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              {rev.containsSpoilers ? (
                                <div className="flex items-center justify-between text-xs text-amber-300">
                                  <span>Spoiler warning active</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: false }))
                                    }
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>Hide Spoilers</span>
                                  </button>
                                </div>
                              ) : null}

                              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                                {rev.body}
                              </p>

                              {rev.pros.length > 0 || rev.cons.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06] text-xs">
                                  {rev.pros.length > 0 ? (
                                    <div>
                                      <span className="font-semibold text-emerald-300 block mb-1">
                                        Pros
                                      </span>
                                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                                        {rev.pros.map((p, i) => (
                                          <li key={i}>{p}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : null}
                                  {rev.cons.length > 0 ? (
                                    <div>
                                      <span className="font-semibold text-rose-300 block mb-1">
                                        Cons
                                      </span>
                                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                                        {rev.cons.map((c, i) => (
                                          <li key={i}>{c}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                            </>
                          )}

                          {/* Actions */}
                          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-4">
                              <button
                                type="button"
                                onClick={() => handleVoteHelpful(rev.id)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  rev.hasVotedHelpful
                                    ? 'border-indigo-500 text-indigo-300 bg-indigo-500/10'
                                    : 'border-white/[0.08] text-slate-400 hover:text-white'
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span className="font-mono tabular-nums">
                                  Helpful ({rev.helpfulCount})
                                </span>
                              </button>
                              <span className="inline-flex items-center gap-1.5 text-slate-400 font-mono tabular-nums">
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>{rev.comments.length} comments</span>
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setReportTargetId(rev.id)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-300 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              <span>Report</span>
                            </button>
                          </div>

                          {/* Comments Thread */}
                          <div className="pt-2 space-y-2.5">
                            {rev.comments.map((c) => (
                              <div
                                key={c.id}
                                className="bg-[#09090D] border border-white/[0.06] rounded-lg px-3.5 py-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between text-slate-400">
                                  <span className="font-medium text-slate-200">
                                    {c.authorDisplayName} (@{c.authorUsername})
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {new Date(c.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                                <p className="text-slate-300">{c.body}</p>
                              </div>
                            ))}

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={commentInputs[rev.id] || ''}
                                onChange={(e) =>
                                  setCommentInputs((prev) => ({
                                    ...prev,
                                    [rev.id]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  user
                                    ? 'Add a constructive comment...'
                                    : 'Sign in to comment on reviews'
                                }
                                className="flex-1 px-3 py-2 bg-[#09090D] border border-white/[0.08] rounded-lg text-xs text-white placeholder:text-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => handlePostComment(rev.id)}
                                className="px-3.5 py-2 bg-[#161822] hover:bg-indigo-600 border border-white/[0.1] text-xs font-medium text-white rounded-lg transition-colors cursor-pointer"
                              >
                                Reply
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {reviewsTotal > 10 ? (
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={reviewPage <= 1}
                      onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 text-xs bg-[#111218] border border-white/[0.1] rounded-lg text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      Page {reviewPage}
                    </span>
                    <button
                      type="button"
                      disabled={reviewPage * 10 >= reviewsTotal}
                      onClick={() => setReviewPage((p) => p + 1)}
                      className="px-3 py-1.5 text-xs bg-[#111218] border border-white/[0.1] rounded-lg text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              /* Community Q&A Tab */
              <div className="space-y-6">
                <form
                  onSubmit={handleAskQuestion}
                  className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-white">
                      Ask Players About {game.title}
                    </h3>
                    {!user ? (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
                      >
                        Sign in to ask
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      required
                      minLength={8}
                      value={newQuestion}
                      onChange={(e) => setNewQuestion(e.target.value)}
                      placeholder="e.g., Does co-op support crossplay between PC and console?"
                      className="flex-1 px-3.5 py-2.5 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white placeholder:text-slate-500"
                    />
                    <button
                      type="submit"
                      disabled={questionBusy}
                      className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      {questionBusy ? 'Posting...' : 'Ask Question'}
                    </button>
                  </div>
                  {questionError ? <p className="text-xs text-rose-400">{questionError}</p> : null}
                </form>

                {qaLoading ? (
                  <div className="p-6 bg-[#111218] border border-white/[0.08] rounded-xl text-sm text-slate-400">
                    Loading player questions...
                  </div>
                ) : questions.length === 0 ? (
                  <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-8 space-y-2">
                    <p className="font-display text-base font-semibold text-white">
                      No Community Questions Yet
                    </p>
                    <p className="text-sm text-slate-400">
                      Ask about performance, controller support, DLC value, or multiplayer
                      progression—players who own the game can reply directly.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {questions.map((q) => (
                      <article
                        key={q.id}
                        className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <button
                              type="button"
                              onClick={() => onNavigate(`/users/${q.authorUsername}`)}
                              className="hover:text-indigo-300 cursor-pointer"
                            >
                              Asked by {q.authorDisplayName} (@{q.authorUsername})
                            </button>
                            <span className="font-mono tabular-nums">
                              {new Date(q.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h4 className="font-display text-base font-semibold text-white">
                            {q.question}
                          </h4>
                        </div>

                        {q.answers.length > 0 ? (
                          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                            {q.answers.map((ans) => (
                              <div
                                key={ans.id}
                                className="bg-[#09090D] border border-white/[0.06] rounded-lg px-3.5 py-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between text-slate-400">
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/users/${ans.authorUsername}`)}
                                    className="font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                                  >
                                    {ans.authorDisplayName} (@{ans.authorUsername})
                                  </button>
                                  <span className="font-mono tabular-nums">
                                    {new Date(ans.createdAt).toLocaleDateString()}
                                  </span>
                                </div>
                                <p className="text-slate-200 leading-relaxed">{ans.answer}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">No player answers yet.</p>
                        )}

                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={answerInputs[q.id] || ''}
                            onChange={(e) =>
                              setAnswerInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder={
                              user
                                ? 'Share a helpful answer from your playthrough...'
                                : 'Sign in to answer this question'
                            }
                            className="flex-1 px-3 py-2 bg-[#09090D] border border-white/[0.08] rounded-lg text-xs text-white placeholder:text-slate-500"
                          />
                          <button
                            type="button"
                            onClick={() => handlePostAnswer(q.id)}
                            className="px-3.5 py-2 bg-[#161822] hover:bg-indigo-600 border border-white/[0.1] text-xs font-medium text-white rounded-lg transition-colors cursor-pointer"
                          >
                            Answer
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Comparison Shortcut & Clearly Labelled Monetization */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-white">
              Compare This Title
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              See how {game.title} stacks up against another game across category scores,
              platforms, and community consensus.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/compare')}
              className="w-full py-2 px-4 bg-[#161822] hover:bg-indigo-600 border border-white/[0.1] text-xs font-medium text-white rounded-lg transition-colors cursor-pointer"
            >
              Open Comparison Tool
            </button>
          </div>

          <AffiliateSection links={affiliateLinks} />

          <SponsoredSlot
            listing={detailSponsored}
            adsEnabled={
              config?.monetization.adsEnabled && config?.monetization.placements?.game_detail
            }
            slotName="game_detail"
            onNavigate={onNavigate}
          />
        </aside>
      </div>

      {/* Report Review Modal */}
      {reportTargetId ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setReportTargetId(null)}
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#111218] border border-white/[0.12] rounded-xl p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-white">Report Review</h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              >
                <option value="Spam or promotion">Spam or unauthorized promotion</option>
                <option value="Abusive language">Harassment or abusive language</option>
                <option value="Unmarked spoilers">Major unmarked spoilers</option>
                <option value="Off-topic">Off-topic / unrelated content</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Details (optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
            {reportSent ? (
              <p className="text-xs text-emerald-300">Report queued for moderation review.</p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                className="px-4 py-2 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
