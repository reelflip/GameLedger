import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock, UserCheck, UserPlus } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { resendVerificationEmail } from '../lib/firebase.ts';
import type { UserBadge, UserProfile } from '../types.ts';

interface ProfilePageProps {
  usernameParam?: string;
  currentUser: UserProfile | null;
  claimableGuestRatings: number;
  onClaimGuestRatings: () => Promise<void>;
  onProfileUpdated: (user: UserProfile) => void;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
}

interface ProfileStats {
  gamesRated: number;
  reviewsWritten: number;
  helpfulVotesReceived: number;
  followersCount?: number;
  followingCount?: number;
}

interface ProfileListSummary {
  id: number;
  slug: string;
  title: string;
  upvotesCount: number;
}

interface SelfProfilePayload {
  user: UserProfile;
  stats: ProfileStats;
  badges: UserBadge[];
  reviews: {
    id: number;
    overallScore: number;
    headline: string;
    body: string;
    helpfulCount: number;
    platformPlayed?: string | null;
    playStatus?: string | null;
    containsSpoilers?: boolean;
    createdAt: string;
    gameSlug: string;
    gameTitle: string;
  }[];
  favourites: {
    id: number;
    slug: string;
    title: string;
    communityRating: number;
  }[];
  activities: { id: number; summary: string; createdAt: string }[];
  lists?: ProfileListSummary[];
}

export function ProfilePage({
  usernameParam,
  currentUser,
  claimableGuestRatings,
  onClaimGuestRatings,
  onProfileUpdated,
  onNavigate,
  onOpenAuth,
}: ProfilePageProps) {
  const isSelfView = !usernameParam || usernameParam === currentUser?.username;

  const [selfData, setSelfData] = useState<SelfProfilePayload | null>(null);
  const [publicData, setPublicData] = useState<{
    isPrivate: boolean;
    isSelf?: boolean;
    isFollowing?: boolean;
    profile: Partial<UserProfile> & { createdAt?: string };
    stats?: ProfileStats;
    badges?: UserBadge[];
    reviews?: SelfProfilePayload['reviews'];
    lists?: ProfileListSummary[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [favPlatforms, setFavPlatforms] = useState('');
  const [favGenres, setFavGenres] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [verifySent, setVerifySent] = useState(false);

  const load = async () => {
    setLoading(true);
    if (isSelfView) {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      const res = await apiFetch<SelfProfilePayload>('/api/users/me');
      if (res.ok) {
        setSelfData(res.data);
        setUsername(res.data.user.username);
        setDisplayName(res.data.user.displayName);
        setBio(res.data.user.bio || '');
        setFavPlatforms((res.data.user.favouritePlatforms || []).join(', '));
        setFavGenres((res.data.user.favouriteGenres || []).join(', '));
        setIsPublic(res.data.user.isPublicProfile);
      }
    } else if (usernameParam) {
      const res = await apiFetch<typeof publicData>(
        `/api/users/profile/${encodeURIComponent(usernameParam)}`,
      );
      if (res.ok) {
        setPublicData(res.data);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [usernameParam, currentUser?.id]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    const res = await apiFetch<{ user?: UserProfile; error?: string }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({
        username,
        displayName,
        bio,
        favouritePlatforms: favPlatforms
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        favouriteGenres: favGenres
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isPublicProfile: isPublic,
      }),
    });
    if (!res.ok || !res.data.user) {
      setSaveErr(res.data.error || 'Could not update profile.');
    } else {
      onProfileUpdated(res.data.user);
      setSaveMsg('Profile updated.');
      setEditing(false);
      await load();
    }
  };

  const handleToggleFollow = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!usernameParam || followBusy) return;
    setFollowBusy(true);
    const res = await apiFetch<{ isFollowing: boolean; followersCount: number }>(
      `/api/users/profile/${encodeURIComponent(usernameParam)}/follow`,
      { method: 'POST' },
    );
    if (res.ok && publicData) {
      setPublicData({
        ...publicData,
        isFollowing: res.data.isFollowing,
        stats: publicData.stats
          ? { ...publicData.stats, followersCount: res.data.followersCount }
          : undefined,
      });
    }
    setFollowBusy(false);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-slate-400">
        Loading profile...
      </div>
    );
  }

  if (isSelfView && !currentUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">Reviewer Profile</h1>
        <p className="text-sm text-slate-400">
          Sign in to manage your reviewer bio, track ratings, earn badges, and link guest
          ratings.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Sign In or Register
        </button>
      </div>
    );
  }

  if (!isSelfView && publicData?.isPrivate) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-3">
        <Lock className="w-8 h-8 text-slate-500 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">
          {publicData.profile.displayName || 'Private Profile'}
        </h1>
        <p className="text-sm text-slate-400">
          This reviewer has chosen to keep their profile private.
        </p>
      </div>
    );
  }

  const profileUser = isSelfView ? selfData?.user : publicData?.profile;
  const stats = isSelfView ? selfData?.stats : publicData?.stats;
  const badges = (isSelfView ? selfData?.badges : publicData?.badges) || [];
  const userReviews = (isSelfView ? selfData?.reviews : publicData?.reviews) || [];
  const userLists = (isSelfView ? selfData?.lists : publicData?.lists) || [];

  if (!profileUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center text-sm text-slate-400">
        Reviewer profile not found.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Guest Rating Claim Banner */}
      {isSelfView && claimableGuestRatings > 0 ? (
        <div className="bg-indigo-950/50 border border-indigo-500/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Link {claimableGuestRatings} Guest Rating{claimableGuestRatings === 1 ? '' : 's'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              You rated games in this browser before signing in. Claim them to your profile
              without double counting.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await onClaimGuestRatings();
              await load();
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer"
          >
            Claim Guest Ratings
          </button>
        </div>
      ) : null}

      {/* Email verification reminder */}
      {isSelfView && currentUser && !currentUser.emailVerified ? (
        <div className="bg-[#111218] border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-amber-200">
            Your email address is not yet verified.
          </span>
          <button
            type="button"
            onClick={async () => {
              await resendVerificationEmail();
              setVerifySent(true);
            }}
            className="text-indigo-300 hover:text-indigo-200 font-medium cursor-pointer"
          >
            {verifySent ? 'Verification email sent' : 'Resend verification email'}
          </button>
        </div>
      ) : null}

      {/* Profile Header */}
      <section className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center font-display text-2xl font-bold text-indigo-200">
              {(profileUser.displayName || 'P').slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-white">
                {profileUser.displayName}
              </h1>
              <p className="text-xs text-slate-400 font-mono">@{profileUser.username}</p>
              {profileUser.bio ? (
                <p className="text-sm text-slate-300 mt-2 max-w-2xl">{profileUser.bio}</p>
              ) : null}
            </div>
          </div>

          {isSelfView ? (
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="px-4 py-2 text-xs font-medium bg-[#161822] border border-white/[0.1] hover:border-white/25 rounded-lg text-white cursor-pointer"
            >
              {editing ? 'Cancel' : 'Edit Profile'}
            </button>
          ) : (
            <button
              type="button"
              disabled={followBusy}
              onClick={handleToggleFollow}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                publicData?.isFollowing
                  ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                  : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-500 text-white'
              }`}
            >
              {publicData?.isFollowing ? (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Follow Reviewer</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-4 border-t border-white/[0.06] text-center sm:text-left">
          <div>
            <span className="block font-mono text-2xl font-bold tabular-nums text-white">
              {stats?.gamesRated ?? 0}
            </span>
            <span className="text-xs text-slate-400">Games Rated</span>
          </div>
          <div>
            <span className="block font-mono text-2xl font-bold tabular-nums text-white">
              {stats?.reviewsWritten ?? 0}
            </span>
            <span className="text-xs text-slate-400">Reviews Written</span>
          </div>
          <div>
            <span className="block font-mono text-2xl font-bold tabular-nums text-white">
              {stats?.helpfulVotesReceived ?? 0}
            </span>
            <span className="text-xs text-slate-400">Helpful Votes</span>
          </div>
          <div>
            <span className="block font-mono text-2xl font-bold tabular-nums text-white">
              {stats?.followersCount ?? 0}
            </span>
            <span className="text-xs text-slate-400">Followers</span>
          </div>
          <div>
            <span className="block font-mono text-2xl font-bold tabular-nums text-white">
              {stats?.followingCount ?? 0}
            </span>
            <span className="text-xs text-slate-400">Following</span>
          </div>
        </div>

        {(profileUser.favouritePlatforms?.length || profileUser.favouriteGenres?.length) ? (
          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap gap-6 text-xs text-slate-400">
            {profileUser.favouritePlatforms?.length ? (
              <span>
                Platforms:{' '}
                <strong className="text-slate-200 font-medium">
                  {profileUser.favouritePlatforms.join(' / ')}
                </strong>
              </span>
            ) : null}
            {profileUser.favouriteGenres?.length ? (
              <span>
                Genres:{' '}
                <strong className="text-slate-200 font-medium">
                  {profileUser.favouriteGenres.join(' · ')}
                </strong>
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Edit Profile Form */}
      {isSelfView && editing ? (
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#111218] border border-indigo-500/30 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-white">Profile Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Biography</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Favourite Platforms (comma separated)
              </label>
              <input
                type="text"
                value={favPlatforms}
                onChange={(e) => setFavPlatforms(e.target.value)}
                placeholder="PC, PlayStation, Nintendo"
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Favourite Genres (comma separated)
              </label>
              <input
                type="text"
                value={favGenres}
                onChange={(e) => setFavGenres(e.target.value)}
                placeholder="Action RPG, Strategy, Racing"
                className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-white/20"
            />
            <span>Make my reviewer profile and activity public</span>
          </label>
          {saveErr ? <p className="text-xs text-rose-400">{saveErr}</p> : null}
          {saveMsg ? <p className="text-xs text-emerald-300">{saveMsg}</p> : null}
          <button
            type="submit"
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            Save Profile
          </button>
        </form>
      ) : null}

      {/* Badges */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-white">Reviewer Badges</h2>
        {badges.length === 0 ? (
          <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 text-sm text-slate-400">
            No badges earned yet. Publish reviews and rate games to unlock verified contributor
            badges.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {badges.map((b) => (
              <div
                key={b.id}
                className="bg-[#111218] border border-white/[0.08] rounded-xl p-4 flex items-start gap-3"
              >
                <Award className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">{b.badgeName}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{b.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reviews & Favourites */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-8 space-y-4">
          <h2 className="font-display text-xl font-semibold text-white">Published Reviews</h2>
          {userReviews.length === 0 ? (
            <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 text-sm text-slate-400">
              No reviews published yet.
            </div>
          ) : (
            <div className="space-y-4">
              {userReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-2"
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
                    <span className="font-mono text-xs tabular-nums text-white">
                      {rev.overallScore}/10
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {rev.headline}
                  </h3>
                  <p className="text-sm text-slate-300 line-clamp-3">
                    {rev.containsSpoilers
                      ? 'Spoiler-flagged review — open the game page to reveal.'
                      : rev.body}
                  </p>
                </article>
              ))}
            </div>
          )}

          {/* Curated Community Lists */}
          <div className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">Curated Lists</h2>
              {isSelfView ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/lists')}
                  className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  Browse or create list
                </button>
              ) : null}
            </div>
            {userLists.length === 0 ? (
              <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 text-sm text-slate-400">
                No community game lists published yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {userLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => onNavigate(`/lists/${list.slug}`)}
                    className="text-left bg-[#111218] border border-white/[0.08] hover:border-indigo-500/40 rounded-xl p-4 space-y-1 transition-colors cursor-pointer"
                  >
                    <p className="font-display text-base font-semibold text-white">{list.title}</p>
                    <p className="text-xs font-mono tabular-nums text-slate-400">
                      {list.upvotesCount} upvotes
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {isSelfView && selfData ? (
          <aside className="lg:col-span-4 space-y-6">
            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold text-white">Favourites</h2>
              <div className="bg-[#111218] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
                {selfData.favourites.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">No favourite games saved yet.</p>
                ) : (
                  selfData.favourites.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onNavigate(`/games/${f.slug}`)}
                      className="w-full text-left p-3.5 hover:bg-white/[0.03] flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="text-slate-200 font-medium">{f.title}</span>
                      <span className="font-mono tabular-nums text-indigo-300">
                        {f.communityRating > 0 ? `${f.communityRating.toFixed(1)}/10` : 'Unrated'}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold text-white">Recent Activity</h2>
              <div className="bg-[#111218] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
                {selfData.activities.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">No activity recorded yet.</p>
                ) : (
                  selfData.activities.map((a) => (
                    <div key={a.id} className="p-3.5 text-xs space-y-1">
                      <p className="text-slate-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>{a.summary}</span>
                      </p>
                      <p className="text-slate-500 font-mono tabular-nums pl-5">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
