import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AuthModal } from './components/AuthModal.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { SearchModal } from './components/SearchModal.tsx';
import { BRAND_CONFIG } from './config/brand.ts';
import { apiFetch, initGuestSession } from './lib/api.ts';
import { auth, logOut } from './lib/firebase.ts';
import { updatePageSeo } from './lib/seo.ts';
import { AdminPage } from './pages/AdminPage.tsx';
import { ComparePage } from './pages/ComparePage.tsx';
import { DiscoverPage } from './pages/DiscoverPage.tsx';
import { GameDetailPage } from './pages/GameDetailPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { InfoPage } from './pages/InfoPage.tsx';
import { ListsPage } from './pages/ListsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import type {
  CommunityListSummary,
  GameItem,
  LatestReviewSummary,
  PublicConfig,
  TopContributor,
  UserProfile,
} from './types.ts';

interface HomeBundle {
  trending: GameItem[];
  topRated: GameItem[];
  recentlyReviewed: GameItem[];
  recommended: GameItem[];
  latestReviews: LatestReviewSummary[];
  followingReviews: LatestReviewSummary[];
  featuredLists: CommunityListSummary[];
  topContributors: TopContributor[];
}

export default function App() {
  const [locationPath, setLocationPath] = useState(
    () => `${window.location.pathname}${window.location.search}`,
  );
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [homeData, setHomeData] = useState<HomeBundle>({
    trending: [],
    topRated: [],
    recentlyReviewed: [],
    recommended: [],
    latestReviews: [],
    followingReviews: [],
    featuredLists: [],
    topContributors: [],
  });
  const [homeLoading, setHomeLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [claimableGuestRatings, setClaimableGuestRatings] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [recentlyViewedSlugs, setRecentlyViewedSlugs] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('gl_recent_views');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const brandName = config?.brandName || BRAND_CONFIG.name;

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState({}, '', nextPath);
    }
    setLocationPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationPath(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadConfig = useCallback(async () => {
    const res = await apiFetch<PublicConfig>('/api/config/public');
    if (res.ok) setConfig(res.data);
  }, []);

  const loadHome = useCallback(async () => {
    setHomeLoading(true);
    const res = await apiFetch<HomeBundle>('/api/games/home');
    if (res.ok) setHomeData(res.data);
    setHomeLoading(false);
  }, []);

  const syncAccount = useCallback(async () => {
    if (!auth.currentUser) {
      setUser(null);
      return;
    }
    const res = await apiFetch<{ user: UserProfile; claimableGuestRatings: number }>(
      '/api/auth/sync',
      { method: 'POST' },
    );
    if (res.ok) {
      setUser(res.data.user);
      setClaimableGuestRatings(res.data.claimableGuestRatings || 0);
    }
  }, []);

  useEffect(() => {
    initGuestSession().catch(() => {});
    loadConfig();
    loadHome();

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        syncAccount();
      } else {
        setUser(null);
        setClaimableGuestRatings(0);
      }
    });
    return () => unsub();
  }, [loadConfig, loadHome, syncAccount]);

  const handleClaimGuestRatings = async () => {
    const res = await apiFetch<{ claimed: number }>('/api/auth/claim-guest', {
      method: 'POST',
    });
    if (res.ok) {
      setClaimableGuestRatings(0);
      await loadHome();
    }
  };

  const handleViewedGame = useCallback((slug: string) => {
    setRecentlyViewedSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
      try {
        sessionStorage.setItem('gl_recent_views', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const urlObj = new URL(locationPath, window.location.origin);
  const pathname = urlObj.pathname;
  const searchParams = urlObj.searchParams;

  // Route-level SEO metadata (GameDetailPage sets its own rich VideoGame schema)
  useEffect(() => {
    if (pathname.startsWith('/games/')) return;
    if (pathname === '/discover') {
      updatePageSeo({
        title: `Discover Games – ${brandName}`,
        description: `Browse and filter PC, console, mobile, and browser games rated by the ${brandName} community.`,
        path: '/discover',
      });
    } else if (pathname.startsWith('/categories/')) {
      const catName = pathname.replace('/categories/', '').replace(/-/g, ' ');
      updatePageSeo({
        title: `${catName} – ${brandName}`,
        description: `Explore top community-ranked games in ${catName} on ${brandName}.`,
        path: pathname,
      });
    } else if (pathname === '/lists' || pathname.startsWith('/lists/')) {
      updatePageSeo({
        title: `Community Game Lists & Collections – ${brandName}`,
        description: `Browse player-curated video game collections, co-op rankings, and hidden gems on ${brandName}.`,
        path: pathname,
      });
    } else if (pathname === '/compare') {
      updatePageSeo({
        title: `Compare Games Side by Side – ${brandName}`,
        description: `Compare community scores, gameplay metrics, platforms, and pricing between any two video games.`,
        path: '/compare',
      });
    } else {
      updatePageSeo({
        title: `${brandName} – Community Video Game Reviews & Ratings`,
        description: `Discover PC, PlayStation, Xbox, Nintendo, mobile, and browser games. Read genuine player reviews and rate games on ${brandName}.`,
        path: pathname,
        structuredData: {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: brandName,
          url: window.location.origin,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${window.location.origin}/discover?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
      });
    }
  }, [pathname, brandName]);

  const renderRoute = () => {
    if (pathname === '/' || pathname === '') {
      return (
        <HomePage
          config={config}
          trending={homeData.trending}
          topRated={homeData.topRated}
          recentlyReviewed={homeData.recentlyReviewed}
          recommended={homeData.recommended}
          latestReviews={homeData.latestReviews}
          followingReviews={homeData.followingReviews || []}
          featuredLists={homeData.featuredLists || []}
          topContributors={homeData.topContributors}
          recentlyViewedSlugs={recentlyViewedSlugs}
          loading={homeLoading}
          onNavigate={navigate}
        />
      );
    }

    if (pathname === '/discover') {
      return (
        <DiscoverPage
          config={config}
          initialQuery={searchParams.get('q') || ''}
          initialSort={searchParams.get('sort') || 'trending'}
          onNavigate={navigate}
        />
      );
    }

    if (pathname.startsWith('/categories/')) {
      const catSlug = pathname.slice('/categories/'.length);
      return (
        <DiscoverPage
          config={config}
          categorySlug={catSlug}
          onNavigate={navigate}
        />
      );
    }

    if (pathname.startsWith('/games/')) {
      const gameSlug = pathname.slice('/games/'.length);
      return (
        <GameDetailPage
          slug={gameSlug}
          user={user}
          config={config}
          onNavigate={navigate}
          onOpenAuth={() => setAuthOpen(true)}
          onViewedGame={handleViewedGame}
        />
      );
    }

    if (pathname === '/lists') {
      return (
        <ListsPage
          user={user}
          onNavigate={navigate}
          onOpenAuth={() => setAuthOpen(true)}
        />
      );
    }

    if (pathname.startsWith('/lists/')) {
      const listSlug = pathname.slice('/lists/'.length);
      return (
        <ListsPage
          listSlug={listSlug}
          user={user}
          onNavigate={navigate}
          onOpenAuth={() => setAuthOpen(true)}
        />
      );
    }

    if (pathname === '/compare') {
      return <ComparePage onNavigate={navigate} />;
    }

    if (pathname === '/profile') {
      return (
        <ProfilePage
          currentUser={user}
          claimableGuestRatings={claimableGuestRatings}
          onClaimGuestRatings={handleClaimGuestRatings}
          onProfileUpdated={setUser}
          onNavigate={navigate}
          onOpenAuth={() => setAuthOpen(true)}
        />
      );
    }

    if (pathname.startsWith('/users/')) {
      const usernameParam = pathname.slice('/users/'.length);
      return (
        <ProfilePage
          usernameParam={usernameParam}
          currentUser={user}
          claimableGuestRatings={claimableGuestRatings}
          onClaimGuestRatings={handleClaimGuestRatings}
          onProfileUpdated={setUser}
          onNavigate={navigate}
          onOpenAuth={() => setAuthOpen(true)}
        />
      );
    }

    if (pathname === '/admin') {
      return (
        <AdminPage
          user={user}
          config={config}
          onRefreshConfig={loadConfig}
          onOpenAuth={() => setAuthOpen(true)}
        />
      );
    }

    if (
      pathname === '/about' ||
      pathname === '/contact' ||
      pathname === '/privacy' ||
      pathname === '/terms' ||
      pathname === '/guidelines'
    ) {
      return (
        <InfoPage
          page={pathname.slice(1) as 'about' | 'contact' | 'privacy' | 'terms' | 'guidelines'}
          brandName={brandName}
        />
      );
    }

    return (
      <HomePage
        config={config}
        trending={homeData.trending}
        topRated={homeData.topRated}
        recentlyReviewed={homeData.recentlyReviewed}
        recommended={homeData.recommended}
        latestReviews={homeData.latestReviews}
        followingReviews={homeData.followingReviews || []}
        featuredLists={homeData.featuredLists || []}
        topContributors={homeData.topContributors}
        recentlyViewedSlugs={recentlyViewedSlugs}
        loading={homeLoading}
        onNavigate={navigate}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#09090D] text-[#F1F3F9]">
      <Header
        brandName={brandName}
        currentPath={locationPath}
        user={user}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onSignOut={async () => {
          await logOut();
          setUser(null);
          navigate('/');
        }}
      />

      <main className="flex-1">{renderRoute()}</main>

      <Footer brandName={brandName} onNavigate={navigate} />

      <SearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
      />

      <AuthModal
        isOpen={authOpen}
        brandName={brandName}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={syncAccount}
      />
    </div>
  );
}
