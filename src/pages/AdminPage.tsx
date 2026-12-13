import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { AffiliateLink, PublicConfig, SponsoredListing, UserProfile } from '../types.ts';

interface AdminPageProps {
  user: UserProfile | null;
  config: PublicConfig | null;
  onRefreshConfig: () => void;
  onOpenAuth: () => void;
}

type AdminTab = 'overview' | 'reports' | 'users' | 'catalogue' | 'monetization' | 'audit';

export function AdminPage({ user, config, onRefreshConfig, onOpenAuth }: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<{
    analytics: {
      totalGames: number;
      totalUsers: number;
      totalRatings: number;
      guestRatings: number;
      totalReviews: number;
      pendingReports: number;
    };
    externalApiStatus: { mode: string; rawgConfigured: boolean; igdbConfigured: boolean };
  } | null>(null);
  const [reports, setReports] = useState<
    {
      id: number;
      reason: string;
      details: string;
      status: string;
      reviewHeadline: string;
      reviewBody: string;
      gameTitle: string;
      authorUsername: string;
      createdAt: string;
    }[]
  >([]);
  const [usersList, setUsersList] = useState<
    {
      id: number;
      username: string;
      displayName: string;
      email: string;
      role: string;
      isSuspended: boolean;
      createdAt: string;
    }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    {
      id: number;
      action: string;
      targetType: string;
      targetId: string;
      notes: string;
      adminUsername: string;
      createdAt: string;
    }[]
  >([]);

  // Catalogue & External API state
  const [extQuery, setExtQuery] = useState('');
  const [extResults, setExtResults] = useState<
    {
      externalId: string;
      source: 'rawg' | 'igdb';
      slug: string;
      title: string;
      description: string;
      releaseDate: string;
      releaseYear: number;
      developer: string;
      publisher: string;
      platforms: string[];
      genres: string[];
      officialWebsite: string;
    }[]
  >([]);
  const [extMode, setExtMode] = useState('');
  const [newGameTitle, setNewGameTitle] = useState('');
  const [newGameDev, setNewGameDev] = useState('');
  const [newGameDesc, setNewGameDesc] = useState('');
  const [newGameDate, setNewGameDate] = useState('2025-01-01');
  const [newGameFree, setNewGameFree] = useState(false);
  const [catNotice, setCatNotice] = useState('');

  // Monetization state
  const [monetizationData, setMonetizationData] = useState<{
    config: PublicConfig['monetization'];
    sponsoredListings: SponsoredListing[];
    affiliateLinks: AffiliateLink[];
  } | null>(null);
  const [brandNameInput, setBrandNameInput] = useState(config?.brandName || 'GameLedger');
  const [adsenseId, setAdsenseId] = useState('');
  const [adsEnabled, setAdsEnabled] = useState(true);
  const [spHeadline, setSpHeadline] = useState('');
  const [spSponsor, setSpSponsor] = useState('');
  const [spSlot, setSpSlot] = useState('homepage_banner');
  const [spUrl, setSpUrl] = useState('https://example.com');
  const [afTitle, setAfTitle] = useState('');
  const [afPartner, setAfPartner] = useState('');
  const [afUrl, setAfUrl] = useState('https://example.com');
  const [afPrice, setAfPrice] = useState('$49.99');

  const loadAll = async () => {
    if (!user || user.role !== 'admin') return;
    const [ov, rep, us, mon, aud] = await Promise.all([
      apiFetch<typeof overview>('/api/admin/overview'),
      apiFetch<{ reports: typeof reports }>('/api/admin/reports'),
      apiFetch<{ users: typeof usersList }>('/api/admin/users'),
      apiFetch<typeof monetizationData>('/api/admin/monetization'),
      apiFetch<{ logs: typeof auditLogs }>('/api/admin/audit-logs'),
    ]);
    if (ov.ok) setOverview(ov.data);
    if (rep.ok) setReports(rep.data.reports || []);
    if (us.ok) setUsersList(us.data.users || []);
    if (mon.ok && mon.data) {
      setMonetizationData(mon.data);
      setBrandNameInput(mon.data.config.brandName || 'GameLedger');
      setAdsenseId(mon.data.config.adsensePublisherId || '');
      setAdsEnabled(Boolean(mon.data.config.adsEnabled));
    }
    if (aud.ok) setAuditLogs(aud.data.logs || []);
  };

  useEffect(() => {
    loadAll();
  }, [user?.id, user?.role]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Administrator Console</h1>
        <p className="text-sm text-slate-400">Sign in with an administrator account to continue.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold text-white">Access Restricted</h1>
        <p className="text-sm text-slate-400">
          Administrator privileges are required to access platform moderation and monetization
          controls.
        </p>
      </div>
    );
  }

  const handleResolveReport = async (id: number, decision: 'remove_review' | 'dismiss') => {
    await apiFetch(`/api/admin/reports/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await loadAll();
  };

  const handleToggleSuspend = async (id: number, suspend: boolean) => {
    await apiFetch(`/api/admin/users/${id}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ suspend }),
    });
    await loadAll();
  };

  const handleExternalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ mode: string; results: typeof extResults }>(
      `/api/external/search?q=${encodeURIComponent(extQuery)}`,
    );
    if (res.ok) {
      setExtMode(res.data.mode);
      setExtResults(res.data.results || []);
    }
  };

  const handleImportExternal = async (candidate: (typeof extResults)[number]) => {
    const res = await apiFetch('/api/external/import', {
      method: 'POST',
      body: JSON.stringify({ candidate }),
    });
    if (res.ok) {
      setCatNotice(`Cached "${candidate.title}" into PostgreSQL catalogue.`);
      await loadAll();
    }
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatNotice('');
    const res = await apiFetch<{ error?: string }>('/api/admin/games', {
      method: 'POST',
      body: JSON.stringify({
        title: newGameTitle,
        developer: newGameDev,
        description: newGameDesc,
        releaseDate: newGameDate,
        isFree: newGameFree,
        platforms: ['pc'],
        genres: ['adventure'],
      }),
    });
    if (res.ok) {
      setNewGameTitle('');
      setNewGameDev('');
      setNewGameDesc('');
      setCatNotice('Game metadata added to catalogue.');
      await loadAll();
    } else {
      setCatNotice(res.data.error || 'Failed to add game.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        brandName: brandNameInput,
        adsensePublisherId: adsenseId,
        adsEnabled,
      }),
    });
    onRefreshConfig();
    await loadAll();
  };

  const handleCreateSponsored = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/monetization/sponsored', {
      method: 'POST',
      body: JSON.stringify({
        headline: spHeadline,
        sponsorName: spSponsor,
        placementSlot: spSlot,
        targetUrl: spUrl,
        ctaLabel: 'Learn More',
      }),
    });
    setSpHeadline('');
    setSpSponsor('');
    onRefreshConfig();
    await loadAll();
  };

  const handleCreateAffiliate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/monetization/affiliate', {
      method: 'POST',
      body: JSON.stringify({
        title: afTitle,
        partnerName: afPartner,
        targetUrl: afUrl,
        priceDisplay: afPrice,
        category: 'accessory',
      }),
    });
    setAfTitle('');
    setAfPartner('');
    onRefreshConfig();
    await loadAll();
  };

  const tabs: { key: AdminTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'reports', label: `Reports (${reports.filter((r) => r.status === 'pending').length})` },
    { key: 'users', label: 'Users' },
    { key: 'catalogue', label: 'Catalogue & APIs' },
    { key: 'monetization', label: 'Monetization & Brand' },
    { key: 'audit', label: 'Audit Log' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Platform Administration</h1>
          <p className="text-sm text-slate-400 mt-1">
            Moderation, catalogue metadata, external API caching, and monetization controls.
            Community scores remain strictly player-driven.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#111218] border border-white/[0.08] rounded-xl">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              tab === t.key ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Games Indexed', val: overview.analytics.totalGames },
            { label: 'Registered Users', val: overview.analytics.totalUsers },
            { label: 'Total Ratings', val: overview.analytics.totalRatings },
            { label: 'Guest Ratings', val: overview.analytics.guestRatings },
            { label: 'Published Reviews', val: overview.analytics.totalReviews },
            { label: 'Pending Reports', val: overview.analytics.pendingReports },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-[#111218] border border-white/[0.08] rounded-xl p-4 space-y-1"
            >
              <span className="text-xs text-slate-400 block">{stat.label}</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-white">
                {stat.val}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {tab === 'reports' ? (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 text-sm text-slate-400">
              No reported reviews in the moderation queue.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-rose-300">
                    {rep.reason} · Status: {rep.status}
                  </span>
                  <span className="font-mono text-slate-400">
                    {rep.gameTitle} · by @{rep.authorUsername}
                  </span>
                </div>
                <p className="text-sm font-semibold text-white">{rep.reviewHeadline}</p>
                <p className="text-xs text-slate-300">{rep.reviewBody}</p>
                {rep.status === 'pending' ? (
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'remove_review')}
                      className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Remove Review
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'dismiss')}
                      className="px-3.5 py-1.5 bg-[#161822] border border-white/[0.1] text-slate-200 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Dismiss Report
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {tab === 'users' ? (
        <div className="bg-[#111218] border border-white/[0.08] rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D0E14] border-b border-white/[0.08] text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 text-white font-medium">
                    {u.displayName} (@{u.username})
                  </td>
                  <td className="py-3 px-4 text-slate-400">{u.email}</td>
                  <td className="py-3 px-4 font-mono text-indigo-300">{u.role}</td>
                  <td className="py-3 px-4">
                    {u.isSuspended ? 'Suspended' : 'Active'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {u.id !== user.id ? (
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(u.id, !u.isSuspended)}
                        className="px-3 py-1 bg-[#161822] border border-white/[0.1] rounded text-slate-200 hover:text-white cursor-pointer"
                      >
                        {u.isSuspended ? 'Reinstate' : 'Suspend'}
                      </button>
                    ) : (
                      <span className="text-slate-500">Current Admin</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'catalogue' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              External Metadata Sync (IGDB / RAWG)
            </h2>
            <p className="text-xs text-slate-400">
              Current Mode:{' '}
              <strong className="text-indigo-300 font-mono">
                {overview?.externalApiStatus.mode || 'curated_fallback'}
              </strong>{' '}
              — Configure <code className="text-slate-200">IGDB_CLIENT_ID</code> /{' '}
              <code className="text-slate-200">RAWG_API_KEY</code> in environment secrets for live
              syncing.
            </p>
            <form onSubmit={handleExternalSearch} className="flex gap-2">
              <input
                type="text"
                value={extQuery}
                onChange={(e) => setExtQuery(e.target.value)}
                placeholder="Search IGDB / RAWG title..."
                className="flex-1 px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Query API
              </button>
            </form>
            {extMode === 'curated_fallback' ? (
              <p className="text-xs text-amber-300">
                External API keys are not set; live remote queries are disabled until configured.
              </p>
            ) : null}
            <div className="space-y-2">
              {extResults.map((cand) => (
                <div
                  key={cand.externalId}
                  className="p-3 bg-[#09090D] border border-white/[0.08] rounded-lg flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{cand.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {cand.developer} · {cand.releaseYear} · {cand.source.toUpperCase()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImportExternal(cand)}
                    className="px-3 py-1.5 bg-indigo-600 text-white text-xs rounded-lg shrink-0 cursor-pointer"
                  >
                    Cache Game
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleCreateGame}
            className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              Add Game Catalogue Entry
            </h2>
            <input
              type="text"
              required
              value={newGameTitle}
              onChange={(e) => setNewGameTitle(e.target.value)}
              placeholder="Game Title"
              className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newGameDev}
                onChange={(e) => setNewGameDev(e.target.value)}
                placeholder="Developer Studio"
                className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
              <input
                type="date"
                value={newGameDate}
                onChange={(e) => setNewGameDate(e.target.value)}
                className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
              />
            </div>
            <textarea
              required
              rows={3}
              value={newGameDesc}
              onChange={(e) => setNewGameDesc(e.target.value)}
              placeholder="Official factual game description..."
              className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
            />
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={newGameFree}
                onChange={(e) => setNewGameFree(e.target.checked)}
              />
              <span>Free-to-play release</span>
            </label>
            {catNotice ? <p className="text-xs text-emerald-300">{catNotice}</p> : null}
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Add to Catalogue
            </button>
          </form>
        </div>
      ) : null}

      {tab === 'monetization' && monetizationData ? (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              Brand &amp; AdSense Placement Configuration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Configurable Brand Name</label>
                <input
                  type="text"
                  value={brandNameInput}
                  onChange={(e) => setBrandNameInput(e.target.value)}
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Google AdSense Publisher ID
                </label>
                <input
                  type="text"
                  value={adsenseId}
                  onChange={(e) => setAdsenseId(e.target.value)}
                  placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-sm text-white font-mono"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={adsEnabled}
                onChange={(e) => setAdsEnabled(e.target.checked)}
              />
              <span>Enable non-intrusive advertising &amp; sponsored placement slots</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Save Configuration
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-white">
                Sponsored Placements
              </h3>
              <form onSubmit={handleCreateSponsored} className="space-y-3">
                <input
                  type="text"
                  required
                  value={spHeadline}
                  onChange={(e) => setSpHeadline(e.target.value)}
                  placeholder="Campaign headline"
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={spSponsor}
                    onChange={(e) => setSpSponsor(e.target.value)}
                    placeholder="Sponsor Name"
                    className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                  />
                  <select
                    value={spSlot}
                    onChange={(e) => setSpSlot(e.target.value)}
                    className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                  >
                    <option value="homepage_banner">Homepage Banner</option>
                    <option value="between_content">Between Content</option>
                    <option value="game_detail">Game Detail Sidebar</option>
                  </select>
                </div>
                <input
                  type="url"
                  required
                  value={spUrl}
                  onChange={(e) => setSpUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Add Sponsored Placement
                </button>
              </form>

              <div className="divide-y divide-white/[0.06] pt-2">
                {monetizationData.sponsoredListings.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <p className="text-white truncate">{s.headline}</p>
                      <p className="text-slate-400">
                        {s.placementSlot} · {s.clicks} clicks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/monetization/sponsored/${s.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isActive: !s.isActive }),
                        });
                        onRefreshConfig();
                        await loadAll();
                      }}
                      className="px-2.5 py-1 bg-[#161822] border border-white/[0.1] rounded text-slate-200 cursor-pointer"
                    >
                      {s.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-white">Affiliate Links</h3>
              <form onSubmit={handleCreateAffiliate} className="space-y-3">
                <input
                  type="text"
                  required
                  value={afTitle}
                  onChange={(e) => setAfTitle(e.target.value)}
                  placeholder="Product / Store Edition Title"
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={afPartner}
                    onChange={(e) => setAfPartner(e.target.value)}
                    placeholder="Partner Name"
                    className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                  />
                  <input
                    type="text"
                    value={afPrice}
                    onChange={(e) => setAfPrice(e.target.value)}
                    placeholder="$49.99"
                    className="px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                  />
                </div>
                <input
                  type="url"
                  required
                  value={afUrl}
                  onChange={(e) => setAfUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-[#09090D] border border-white/[0.1] rounded-lg text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Add Affiliate Link
                </button>
              </form>

              <div className="divide-y divide-white/[0.06] pt-2">
                {monetizationData.affiliateLinks.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <p className="text-white truncate">{a.title}</p>
                      <p className="text-slate-400">
                        {a.partnerName} · {a.clickCount} clicks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/monetization/affiliate/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isActive: !a.isActive }),
                        });
                        onRefreshConfig();
                        await loadAll();
                      }}
                      className="px-2.5 py-1 bg-[#161822] border border-white/[0.1] rounded text-slate-200 cursor-pointer"
                    >
                      {a.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="bg-[#111218] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">No moderation actions logged yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-indigo-300">{log.action}</span>{' '}
                  <span className="text-slate-400">
                    on {log.targetType} #{log.targetId}
                  </span>
                  {log.notes ? <p className="text-slate-300 mt-0.5">{log.notes}</p> : null}
                </div>
                <div className="text-right font-mono tabular-nums text-slate-400">
                  <div>@{log.adminUsername}</div>
                  <div>{new Date(log.createdAt).toLocaleString()}</div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
