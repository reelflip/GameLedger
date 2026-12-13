import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { and, count, desc, asc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.js';
import {
  adminAuditLogs,
  affiliateLinks,
  communityListItems,
  communityLists,
  communityListVotes,
  favourites,
  gameAnswers,
  gameGenres,
  gamePlatforms,
  gameQuestions,
  games,
  genres,
  platforms,
  platformSettings,
  ratings,
  reports,
  reviewComments,
  reviews,
  reviewVotes,
  sponsoredListings,
  userActivity,
  userBadges,
  userFollows,
  users,
} from './src/db/schema.js';
import { ensureSeeded } from './src/db/seed.js';
import {
  checkRateLimit,
  createMathChallenge,
  guestSessionMiddleware,
  isSafeHttpUrl,
  optionalAuth,
  requireAdmin,
  requireAuth,
  sanitizeText,
  signTokenValue,
  verifyMathChallenge,
  verifyOriginOrCustomHeader,
  type AuthRequest,
} from './src/middleware/auth.js';
import { awardBadgesForUser, recalculateGameMetrics } from './src/services/gameAggregation.js';
import {
  cacheExternalGameInDb,
  getExternalApiStatus,
  searchExternalCatalogue,
} from './src/services/externalGames.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Apply guest session & origin verification to all API routes
app.use('/api', guestSessionMiddleware);
app.use('/api', verifyOriginOrCustomHeader);

async function hydrateGames<T extends { id: number }>(gameRows: T[]) {
  if (gameRows.length === 0) return [];
  const ids = gameRows.map((g) => g.id);

  const [platRows, genreRows] = await Promise.all([
    db
      .select({
        gameId: gamePlatforms.gameId,
        slug: platforms.slug,
        name: platforms.name,
      })
      .from(gamePlatforms)
      .innerJoin(platforms, eq(gamePlatforms.platformId, platforms.id))
      .where(inArray(gamePlatforms.gameId, ids)),
    db
      .select({
        gameId: gameGenres.gameId,
        slug: genres.slug,
        name: genres.name,
      })
      .from(gameGenres)
      .innerJoin(genres, eq(gameGenres.genreId, genres.id))
      .where(inArray(gameGenres.gameId, ids)),
  ]);

  const platMap = new Map<number, { slug: string; name: string }[]>();
  for (const r of platRows) {
    const arr = platMap.get(r.gameId) || [];
    arr.push({ slug: r.slug, name: r.name });
    platMap.set(r.gameId, arr);
  }

  const genreMap = new Map<number, { slug: string; name: string }[]>();
  for (const r of genreRows) {
    const arr = genreMap.get(r.gameId) || [];
    arr.push({ slug: r.slug, name: r.name });
    genreMap.set(r.gameId, arr);
  }

  return gameRows.map((g) => ({
    ...g,
    platforms: platMap.get(g.id) || [],
    genres: genreMap.get(g.id) || [],
  }));
}

async function getMonetizationConfig() {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'monetization_config'))
    .limit(1);
  return (
    (row?.value as {
      adsEnabled?: boolean;
      adsensePublisherId?: string;
      placements?: Record<string, boolean>;
      brandName?: string;
    }) || {
      adsEnabled: true,
      adsensePublisherId: '',
      placements: {
        homepage_banner: true,
        sidebar: true,
        game_detail: true,
        between_content: true,
      },
      brandName: process.env['BRAND_NAME'] || 'GameLedger',
    }
  );
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Public configuration & monetization slots
app.get('/api/config/public', async (_req, res) => {
  try {
    await ensureSeeded();
    const [config, activeSponsored, activeAffiliates, allPlatforms, allGenres] =
      await Promise.all([
        getMonetizationConfig(),
        db
          .select()
          .from(sponsoredListings)
          .where(eq(sponsoredListings.isActive, true))
          .orderBy(desc(sponsoredListings.createdAt)),
        db
          .select()
          .from(affiliateLinks)
          .where(eq(affiliateLinks.isActive, true))
          .orderBy(desc(affiliateLinks.createdAt)),
        db.select().from(platforms).orderBy(asc(platforms.id)),
        db.select().from(genres).orderBy(asc(genres.name)),
      ]);

    res.json({
      brandName: config.brandName || process.env['BRAND_NAME'] || 'GameLedger',
      monetization: config,
      sponsoredListings: activeSponsored,
      affiliateLinks: activeAffiliates,
      platforms: allPlatforms,
      genres: allGenres,
      externalApiStatus: getExternalApiStatus(),
    });
  } catch (error) {
    console.error('Failed to load public config:', error);
    res.status(500).json({ error: 'Failed to load platform configuration.' });
  }
});

// Guest session endpoint (returns signed token + guest's rated game IDs)
app.get('/api/guest/session', async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const guestHash = req.guestHash!;
    const guestToken = signTokenValue(req.guestSessionId!);
    const guestRatings = await db
      .select({
        gameId: ratings.gameId,
        overallScore: ratings.overallScore,
      })
      .from(ratings)
      .where(and(eq(ratings.guestHash, guestHash), eq(ratings.isGuest, true)));

    res.json({
      guestToken,
      ratedGamesCount: guestRatings.length,
      ratedGames: guestRatings,
    });
  } catch (error) {
    console.error('Guest session error:', error);
    res.status(500).json({ error: 'Failed to initialize guest session.' });
  }
});

// Auth sync & claimable guest rating check
app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const user = req.dbUser!;
    const guestHash = req.guestHash;

    let claimableCount = 0;
    if (guestHash) {
      const [agg] = await db
        .select({ total: count(ratings.id) })
        .from(ratings)
        .where(and(eq(ratings.guestHash, guestHash), eq(ratings.isGuest, true)));
      claimableCount = Number(agg?.total ?? 0);
    }

    res.json({
      user,
      claimableGuestRatings: claimableCount,
    });
  } catch (error) {
    console.error('Auth sync error:', error);
    res.status(500).json({ error: 'Failed to sync user account.' });
  }
});

// Safe guest-to-registered account linking without double counting
app.post('/api/auth/claim-guest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const guestHash = req.guestHash;
    if (!guestHash) {
      res.json({ claimed: 0, deduplicated: 0 });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const guestRows = await tx
        .select()
        .from(ratings)
        .where(and(eq(ratings.guestHash, guestHash), eq(ratings.isGuest, true)));

      if (guestRows.length === 0) {
        return { claimed: 0, deduplicated: 0, affectedGameIds: [] as number[] };
      }

      let claimed = 0;
      let deduplicated = 0;
      const affectedGameIds = new Set<number>();

      for (const gr of guestRows) {
        affectedGameIds.add(gr.gameId);
        const existingUserRating = await tx
          .select({ id: ratings.id })
          .from(ratings)
          .where(and(eq(ratings.gameId, gr.gameId), eq(ratings.userId, user.id)))
          .limit(1);

        if (existingUserRating[0]) {
          // User already rated this game: discard duplicate guest rating so it is never double-counted
          await tx.delete(ratings).where(eq(ratings.id, gr.id));
          deduplicated += 1;
        } else {
          // Transfer ownership safely to registered user
          await tx
            .update(ratings)
            .set({
              userId: user.id,
              guestHash: null,
              isGuest: false,
              updatedAt: new Date(),
            })
            .where(eq(ratings.id, gr.id));
          claimed += 1;
        }
      }

      // Transfer guest review votes safely without duplicates
      const guestVotes = await tx
        .select()
        .from(reviewVotes)
        .where(eq(reviewVotes.guestHash, guestHash));
      for (const gv of guestVotes) {
        const existingUserVote = await tx
          .select({ id: reviewVotes.id })
          .from(reviewVotes)
          .where(and(eq(reviewVotes.reviewId, gv.reviewId), eq(reviewVotes.userId, user.id)))
          .limit(1);
        if (existingUserVote[0]) {
          await tx.delete(reviewVotes).where(eq(reviewVotes.id, gv.id));
        } else {
          await tx
            .update(reviewVotes)
            .set({ userId: user.id, guestHash: null })
            .where(eq(reviewVotes.id, gv.id));
        }
      }

      if (claimed > 0) {
        await tx.insert(userActivity).values({
          userId: user.id,
          activityType: 'claimed_guest_ratings',
          summary: `Linked ${claimed} prior guest rating${claimed === 1 ? '' : 's'} to account.`,
        });
      }

      return {
        claimed,
        deduplicated,
        affectedGameIds: Array.from(affectedGameIds),
      };
    });

    for (const gid of result.affectedGameIds) {
      await recalculateGameMetrics(gid);
    }
    await awardBadgesForUser(user.id);

    res.json({ claimed: result.claimed, deduplicated: result.deduplicated });
  } catch (error) {
    console.error('Claim guest ratings error:', error);
    res.status(500).json({ error: 'Failed to link guest ratings.' });
  }
});

// Homepage aggregated data
app.get('/api/games/home', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();

    const [
      trendingRows,
      topRatedRows,
      recentlyReviewedRows,
      recommendedRows,
      latestReviewRows,
      topContributorsRows,
      featuredListsRows,
    ] = await Promise.all([
      db
        .select()
        .from(games)
        .orderBy(desc(games.totalRatings), desc(games.viewCount), desc(games.releaseYear))
        .limit(8),
      db
        .select()
        .from(games)
        .orderBy(desc(games.communityRating), desc(games.totalRatings), desc(games.title))
        .limit(8),
      db
        .select()
        .from(games)
        .orderBy(desc(games.totalReviews), desc(games.updatedAt))
        .limit(6),
      db
        .select()
        .from(games)
        .orderBy(desc(games.releaseYear), asc(games.title))
        .limit(6),
      db
        .select({
          id: reviews.id,
          headline: reviews.headline,
          body: reviews.body,
          overallScore: reviews.overallScore,
          helpfulCount: reviews.helpfulCount,
          platformPlayed: reviews.platformPlayed,
          playStatus: reviews.playStatus,
          containsSpoilers: reviews.containsSpoilers,
          createdAt: reviews.createdAt,
          gameId: games.id,
          gameSlug: games.slug,
          gameTitle: games.title,
          gameCover: games.coverImage,
          username: users.username,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        })
        .from(reviews)
        .innerJoin(games, eq(reviews.gameId, games.id))
        .innerJoin(users, eq(reviews.userId, users.id))
        .where(and(eq(reviews.status, 'published'), eq(users.isSuspended, false)))
        .orderBy(desc(reviews.createdAt))
        .limit(6),
      db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
          reviewCount: count(reviews.id),
          helpfulTotal: sql<number>`COALESCE(SUM(${reviews.helpfulCount}), 0)`,
        })
        .from(users)
        .innerJoin(reviews, and(eq(reviews.userId, users.id), eq(reviews.status, 'published')))
        .where(and(eq(users.isPublicProfile, true), eq(users.isSuspended, false)))
        .groupBy(users.id)
        .orderBy(desc(sql`COALESCE(SUM(${reviews.helpfulCount}), 0)`), desc(count(reviews.id)))
        .limit(6),
      db
        .select({
          id: communityLists.id,
          slug: communityLists.slug,
          title: communityLists.title,
          description: communityLists.description,
          upvotesCount: communityLists.upvotesCount,
          createdAt: communityLists.createdAt,
          curatorUsername: users.username,
          curatorDisplayName: users.displayName,
          itemCount: count(communityListItems.id),
        })
        .from(communityLists)
        .innerJoin(users, eq(communityLists.userId, users.id))
        .leftJoin(communityListItems, eq(communityListItems.listId, communityLists.id))
        .where(eq(users.isSuspended, false))
        .groupBy(communityLists.id, users.username, users.displayName)
        .orderBy(desc(communityLists.upvotesCount), desc(communityLists.createdAt))
        .limit(4),
    ]);

    let followingReviews: typeof latestReviewRows = [];
    if (req.dbUser) {
      const followed = await db
        .select({ id: userFollows.followingUserId })
        .from(userFollows)
        .where(eq(userFollows.followerUserId, req.dbUser.id));
      const followedIds = followed.map((f) => f.id);
      if (followedIds.length > 0) {
        followingReviews = await db
          .select({
            id: reviews.id,
            headline: reviews.headline,
            body: reviews.body,
            overallScore: reviews.overallScore,
            helpfulCount: reviews.helpfulCount,
            platformPlayed: reviews.platformPlayed,
            playStatus: reviews.playStatus,
            containsSpoilers: reviews.containsSpoilers,
            createdAt: reviews.createdAt,
            gameId: games.id,
            gameSlug: games.slug,
            gameTitle: games.title,
            gameCover: games.coverImage,
            username: users.username,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
          })
          .from(reviews)
          .innerJoin(games, eq(reviews.gameId, games.id))
          .innerJoin(users, eq(reviews.userId, users.id))
          .where(
            and(
              inArray(reviews.userId, followedIds),
              eq(reviews.status, 'published'),
              eq(users.isSuspended, false),
            ),
          )
          .orderBy(desc(reviews.createdAt))
          .limit(4);
      }
    }

    const [trending, topRated, recentlyReviewed, recommended] = await Promise.all([
      hydrateGames(trendingRows),
      hydrateGames(topRatedRows),
      hydrateGames(recentlyReviewedRows),
      hydrateGames(recommendedRows),
    ]);

    res.json({
      trending,
      topRated,
      recentlyReviewed,
      recommended,
      latestReviews: latestReviewRows,
      followingReviews,
      featuredLists: featuredListsRows,
      topContributors: topContributorsRows,
    });
  } catch (error) {
    console.error('Homepage load error:', error);
    res.status(500).json({ error: 'Failed to load homepage catalogue.' });
  }
});

// Search & filter game catalogue
app.get('/api/games', async (req, res) => {
  try {
    await ensureSeeded();

    const search = sanitizeText(req.query['q'], 120);
    const platformSlug = sanitizeText(req.query['platform'], 40);
    const genreSlug = sanitizeText(req.query['genre'], 40);
    const yearParam = Number(req.query['year']);
    const minRatingParam = Number(req.query['minRating']);
    const pricing = sanitizeText(req.query['pricing'], 20); // 'free' | 'paid'
    const sort = sanitizeText(req.query['sort'], 30) || 'trending';
    const page = Math.max(1, Number(req.query['page']) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query['limit']) || 24));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (search) {
      conditions.push(
        or(
          ilike(games.title, `%${search}%`),
          ilike(games.developer, `%${search}%`),
          ilike(games.publisher, `%${search}%`),
          ilike(games.description, `%${search}%`),
        ),
      );
    }
    if (!Number.isNaN(yearParam) && yearParam > 1970) {
      conditions.push(eq(games.releaseYear, yearParam));
    }
    if (!Number.isNaN(minRatingParam) && minRatingParam > 0) {
      conditions.push(gte(games.communityRating, minRatingParam));
    }
    if (pricing === 'free') {
      conditions.push(eq(games.isFree, true));
    } else if (pricing === 'paid') {
      conditions.push(eq(games.isFree, false));
    }

    if (platformSlug) {
      const subq = db
        .select({ gameId: gamePlatforms.gameId })
        .from(gamePlatforms)
        .innerJoin(platforms, eq(gamePlatforms.platformId, platforms.id))
        .where(eq(platforms.slug, platformSlug));
      conditions.push(inArray(games.id, subq));
    }

    if (genreSlug) {
      const subq = db
        .select({ gameId: gameGenres.gameId })
        .from(gameGenres)
        .innerJoin(genres, eq(gameGenres.genreId, genres.id))
        .where(eq(genres.slug, genreSlug));
      conditions.push(inArray(games.id, subq));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    let orderByCols;
    switch (sort) {
      case 'top_rated':
        orderByCols = [desc(games.communityRating), desc(games.totalRatings), asc(games.title)];
        break;
      case 'newest':
        orderByCols = [desc(games.releaseDate), desc(games.releaseYear)];
        break;
      case 'most_reviewed':
        orderByCols = [desc(games.totalReviews), desc(games.totalRatings)];
        break;
      default:
        orderByCols = [desc(games.totalRatings), desc(games.viewCount), desc(games.releaseYear)];
        break;
    }

    const [totalRow] = await db
      .select({ total: count(games.id) })
      .from(games)
      .where(whereClause);

    const rows = await db
      .select()
      .from(games)
      .where(whereClause)
      .orderBy(...orderByCols)
      .limit(limit)
      .offset(offset);

    const hydrated = await hydrateGames(rows);

    res.json({
      games: hydrated,
      total: Number(totalRow?.total ?? 0),
      page,
      limit,
    });
  } catch (error) {
    console.error('Catalogue search error:', error);
    res.status(500).json({ error: 'Failed to search games.' });
  }
});

// Game detail page data
app.get('/api/games/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const slug = sanitizeText(req.params['slug'], 120);

    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    // Increment view count asynchronously
    db.update(games)
      .set({ viewCount: sql`${games.viewCount} + 1` })
      .where(eq(games.id, game.id))
      .catch(() => {});

    const [hydrated] = await hydrateGames([game]);

    // 1..10 rating distribution calculated dynamically from DB
    const distRows = await db
      .select({
        score: ratings.overallScore,
        count: count(ratings.id),
      })
      .from(ratings)
      .where(eq(ratings.gameId, game.id))
      .groupBy(ratings.overallScore);

    const distribution: Record<number, number> = {};
    for (let i = 1; i <= 10; i++) distribution[i] = 0;
    for (const r of distRows) {
      if (r.score >= 1 && r.score <= 10) {
        distribution[r.score] = Number(r.count);
      }
    }

    // Guest vs User breakdown count
    const [breakdown] = await db
      .select({
        registeredCount: sql<number>`COUNT(*) FILTER (WHERE ${ratings.isGuest} = false)`,
        guestCount: sql<number>`COUNT(*) FILTER (WHERE ${ratings.isGuest} = true)`,
      })
      .from(ratings)
      .where(eq(ratings.gameId, game.id));

    // Current caller's active rating
    let myRating = null;
    let isFavourite = false;
    let myReview = null;

    if (req.dbUser) {
      const [r] = await db
        .select()
        .from(ratings)
        .where(and(eq(ratings.gameId, game.id), eq(ratings.userId, req.dbUser.id)))
        .limit(1);
      myRating = r || null;

      const [fav] = await db
        .select()
        .from(favourites)
        .where(and(eq(favourites.gameId, game.id), eq(favourites.userId, req.dbUser.id)))
        .limit(1);
      isFavourite = Boolean(fav);

      const [rev] = await db
        .select()
        .from(reviews)
        .where(and(eq(reviews.gameId, game.id), eq(reviews.userId, req.dbUser.id)))
        .limit(1);
      myReview = rev || null;
    } else if (req.guestHash) {
      const [r] = await db
        .select()
        .from(ratings)
        .where(
          and(
            eq(ratings.gameId, game.id),
            eq(ratings.guestHash, req.guestHash),
            eq(ratings.isGuest, true),
          ),
        )
        .limit(1);
      myRating = r || null;
    }

    const gameAffiliates = await db
      .select()
      .from(affiliateLinks)
      .where(
        and(
          eq(affiliateLinks.isActive, true),
          or(eq(affiliateLinks.gameId, game.id), sql`${affiliateLinks.gameId} IS NULL`),
        ),
      )
      .limit(4);

    res.json({
      game: hydrated,
      distribution,
      ratingBreakdown: {
        registeredCount: Number(breakdown?.registeredCount ?? 0),
        guestCount: Number(breakdown?.guestCount ?? 0),
      },
      myRating,
      myReview,
      isFavourite,
      affiliateLinks: gameAffiliates,
    });
  } catch (error) {
    console.error('Game detail error:', error);
    res.status(500).json({ error: 'Failed to load game details.' });
  }
});

// Submit or update rating (supports BOTH guests and registered users)
app.post('/api/games/:slug/rate', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    // Honeypot check against automated spam bots
    if (req.body?.website_url || req.body?.honeypot) {
      res.status(400).json({ error: 'Submission rejected.' });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const rateKey = req.dbUser
      ? `rate:user:${req.dbUser.id}`
      : `rate:guest:${req.guestHash || clientIp}`;
    const rateCheck = checkRateLimit(rateKey, 15, 60 * 1000);
    const burstCheck = checkRateLimit(`burst:${clientIp}`, 6, 60 * 1000);

    if (!rateCheck.allowed) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before rating more games.',
      });
      return;
    }

    // Require math CAPTCHA verification when suspicious burst behavior is detected
    const { challengeToken, challengeAnswer } = req.body || {};
    if (!req.dbUser && !burstCheck.allowed) {
      const verified = verifyMathChallenge(challengeToken, challengeAnswer);
      if (!verified) {
        const challenge = createMathChallenge();
        res.status(429).json({
          error: 'Quick verification required due to rapid rating submissions.',
          requiresChallenge: true,
          challenge,
        });
        return;
      }
    }

    const parseScore = (v: unknown, required = false): number | null => {
      if (v === null || v === undefined || v === '') {
        return required ? NaN : null;
      }
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 10) return NaN;
      return n;
    };

    const overallScore = parseScore(req.body?.overallScore, true);
    const gameplayScore = parseScore(req.body?.gameplayScore);
    const graphicsScore = parseScore(req.body?.graphicsScore);
    const storyScore = parseScore(req.body?.storyScore);
    const replayabilityScore = parseScore(req.body?.replayabilityScore);
    const multiplayerScore = parseScore(req.body?.multiplayerScore);

    if (
      overallScore === null ||
      Number.isNaN(overallScore) ||
      Number.isNaN(gameplayScore) ||
      Number.isNaN(graphicsScore) ||
      Number.isNaN(storyScore) ||
      Number.isNaN(replayabilityScore) ||
      Number.isNaN(multiplayerScore)
    ) {
      res.status(400).json({ error: 'Scores must be whole numbers between 1 and 10.' });
      return;
    }

    let savedRating;

    if (req.dbUser) {
      if (req.dbUser.isSuspended) {
        res.status(403).json({ error: 'Account is suspended.' });
        return;
      }

      const existing = await db
        .select()
        .from(ratings)
        .where(and(eq(ratings.gameId, game.id), eq(ratings.userId, req.dbUser.id)))
        .limit(1);

      if (existing[0]) {
        const [updated] = await db
          .update(ratings)
          .set({
            overallScore,
            gameplayScore,
            graphicsScore,
            storyScore,
            replayabilityScore,
            multiplayerScore,
            updatedAt: new Date(),
          })
          .where(eq(ratings.id, existing[0].id))
          .returning();
        savedRating = updated;
      } else {
        const [inserted] = await db
          .insert(ratings)
          .values({
            gameId: game.id,
            userId: req.dbUser.id,
            isGuest: false,
            overallScore,
            gameplayScore,
            graphicsScore,
            storyScore,
            replayabilityScore,
            multiplayerScore,
          })
          .returning();
        savedRating = inserted;

        await db.insert(userActivity).values({
          userId: req.dbUser.id,
          activityType: 'rated_game',
          gameId: game.id,
          summary: `Rated ${game.title} ${overallScore}/10`,
        });
      }

      // Sync overall score if user also has a review on this game
      await db
        .update(reviews)
        .set({ overallScore, updatedAt: new Date() })
        .where(and(eq(reviews.gameId, game.id), eq(reviews.userId, req.dbUser.id)));

      await awardBadgesForUser(req.dbUser.id);
    } else {
      const guestHash = req.guestHash!;
      const existing = await db
        .select()
        .from(ratings)
        .where(
          and(
            eq(ratings.gameId, game.id),
            eq(ratings.guestHash, guestHash),
            eq(ratings.isGuest, true),
          ),
        )
        .limit(1);

      if (existing[0]) {
        const [updated] = await db
          .update(ratings)
          .set({
            overallScore,
            gameplayScore,
            graphicsScore,
            storyScore,
            replayabilityScore,
            multiplayerScore,
            updatedAt: new Date(),
          })
          .where(eq(ratings.id, existing[0].id))
          .returning();
        savedRating = updated;
      } else {
        const [inserted] = await db
          .insert(ratings)
          .values({
            gameId: game.id,
            guestHash,
            isGuest: true,
            overallScore,
            gameplayScore,
            graphicsScore,
            storyScore,
            replayabilityScore,
            multiplayerScore,
          })
          .returning();
        savedRating = inserted;
      }
    }

    await recalculateGameMetrics(game.id);
    const [updatedGame] = await db.select().from(games).where(eq(games.id, game.id)).limit(1);

    res.json({
      rating: savedRating,
      gameMetrics: {
        communityRating: updatedGame.communityRating,
        totalRatings: updatedGame.totalRatings,
        avgGameplay: updatedGame.avgGameplay,
        avgGraphics: updatedGame.avgGraphics,
        avgStory: updatedGame.avgStory,
        avgReplayability: updatedGame.avgReplayability,
        avgMultiplayer: updatedGame.avgMultiplayer,
      },
      message: req.dbUser
        ? 'Your community rating has been saved.'
        : 'Guest rating saved (unverified ownership). Sign in later to claim it on your profile.',
    });
  } catch (error) {
    console.error('Submit rating error:', error);
    res.status(500).json({ error: 'Failed to submit rating.' });
  }
});

// Get game reviews with sorting, pagination, and comments
app.get('/api/games/:slug/reviews', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const sort = sanitizeText(req.query['sort'], 20) || 'newest';
    const page = Math.max(1, Number(req.query['page']) || 1);
    const limit = Math.min(20, Math.max(1, Number(req.query['limit']) || 10));
    const offset = (page - 1) * limit;

    let orderClause;
    switch (sort) {
      case 'oldest':
        orderClause = [asc(reviews.createdAt)];
        break;
      case 'highest':
        orderClause = [desc(reviews.overallScore), desc(reviews.createdAt)];
        break;
      case 'lowest':
        orderClause = [asc(reviews.overallScore), desc(reviews.createdAt)];
        break;
      case 'helpful':
        orderClause = [desc(reviews.helpfulCount), desc(reviews.createdAt)];
        break;
      default:
        orderClause = [desc(reviews.createdAt)];
        break;
    }

    const whereCond = and(
      eq(reviews.gameId, game.id),
      eq(reviews.status, 'published'),
      eq(users.isSuspended, false),
    );

    const [totalRow] = await db
      .select({ total: count(reviews.id) })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(whereCond);

    const rows = await db
      .select({
        id: reviews.id,
        gameId: reviews.gameId,
        userId: reviews.userId,
        overallScore: reviews.overallScore,
        headline: reviews.headline,
        body: reviews.body,
        pros: reviews.pros,
        cons: reviews.cons,
        platformPlayed: reviews.platformPlayed,
        playStatus: reviews.playStatus,
        containsSpoilers: reviews.containsSpoilers,
        helpfulCount: reviews.helpfulCount,
        createdAt: reviews.createdAt,
        updatedAt: reviews.updatedAt,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
        authorAvatar: users.avatarUrl,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(whereCond)
      .orderBy(...orderClause)
      .limit(limit)
      .offset(offset);

    const reviewIds = rows.map((r) => r.id);
    let commentsMap = new Map<number, unknown[]>();
    let votedSet = new Set<number>();

    if (reviewIds.length > 0) {
      const commentRows = await db
        .select({
          id: reviewComments.id,
          reviewId: reviewComments.reviewId,
          body: reviewComments.body,
          createdAt: reviewComments.createdAt,
          authorUsername: users.username,
          authorDisplayName: users.displayName,
          authorAvatar: users.avatarUrl,
        })
        .from(reviewComments)
        .innerJoin(users, eq(reviewComments.userId, users.id))
        .where(
          and(
            inArray(reviewComments.reviewId, reviewIds),
            eq(reviewComments.status, 'published'),
            eq(users.isSuspended, false),
          ),
        )
        .orderBy(asc(reviewComments.createdAt));

      for (const c of commentRows) {
        const arr = commentsMap.get(c.reviewId) || [];
        arr.push(c);
        commentsMap.set(c.reviewId, arr);
      }

      if (req.dbUser) {
        const votes = await db
          .select({ reviewId: reviewVotes.reviewId })
          .from(reviewVotes)
          .where(
            and(
              inArray(reviewVotes.reviewId, reviewIds),
              eq(reviewVotes.userId, req.dbUser.id),
            ),
          );
        votedSet = new Set(votes.map((v) => v.reviewId));
      } else if (req.guestHash) {
        const votes = await db
          .select({ reviewId: reviewVotes.reviewId })
          .from(reviewVotes)
          .where(
            and(
              inArray(reviewVotes.reviewId, reviewIds),
              eq(reviewVotes.guestHash, req.guestHash),
            ),
          );
        votedSet = new Set(votes.map((v) => v.reviewId));
      }
    }

    res.json({
      reviews: rows.map((r) => ({
        ...r,
        comments: commentsMap.get(r.id) || [],
        hasVotedHelpful: votedSet.has(r.id),
        isOwner: req.dbUser ? req.dbUser.id === r.userId : false,
      })),
      total: Number(totalRow?.total ?? 0),
      page,
      limit,
    });
  } catch (error) {
    console.error('Fetch reviews error:', error);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

// Create written community review (registered users only; 1 active review per user per game)
app.post('/api/games/:slug/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const rateCheck = checkRateLimit(`review:user:${user.id}`, 5, 5 * 60 * 1000);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: 'Too many review submissions. Please wait a few minutes.' });
      return;
    }

    const overallScore = Number(req.body?.overallScore);
    const headline = sanitizeText(req.body?.headline, 140);
    const body = sanitizeText(req.body?.body, 5000);
    const pros = Array.isArray(req.body?.pros)
      ? req.body.pros.map((p: unknown) => sanitizeText(p, 120)).filter(Boolean).slice(0, 6)
      : [];
    const cons = Array.isArray(req.body?.cons)
      ? req.body.cons.map((c: unknown) => sanitizeText(c, 120)).filter(Boolean).slice(0, 6)
      : [];
    const platformPlayed = sanitizeText(req.body?.platformPlayed, 40);
    const playStatusRaw = sanitizeText(req.body?.playStatus, 20);
    const playStatus = ['completed', 'playing', 'dropped'].includes(playStatusRaw)
      ? playStatusRaw
      : 'completed';
    const containsSpoilers = Boolean(req.body?.containsSpoilers);

    if (!Number.isInteger(overallScore) || overallScore < 1 || overallScore > 10) {
      res.status(400).json({ error: 'Overall score must be between 1 and 10.' });
      return;
    }
    if (headline.length < 4) {
      res.status(400).json({ error: 'Review headline must be at least 4 characters.' });
      return;
    }
    if (body.length < 20) {
      res.status(400).json({ error: 'Written review must be at least 20 characters.' });
      return;
    }

    // Ensure user has an active rating row linked to this review
    const existingRating = await db
      .select()
      .from(ratings)
      .where(and(eq(ratings.gameId, game.id), eq(ratings.userId, user.id)))
      .limit(1);

    let ratingId: number;
    if (existingRating[0]) {
      await db
        .update(ratings)
        .set({ overallScore, updatedAt: new Date() })
        .where(eq(ratings.id, existingRating[0].id));
      ratingId = existingRating[0].id;
    } else {
      const [newRating] = await db
        .insert(ratings)
        .values({
          gameId: game.id,
          userId: user.id,
          isGuest: false,
          overallScore,
        })
        .returning();
      ratingId = newRating.id;
    }

    const existingReview = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.gameId, game.id), eq(reviews.userId, user.id)))
      .limit(1);

    let savedReview;
    if (existingReview[0]) {
      const [updated] = await db
        .update(reviews)
        .set({
          ratingId,
          overallScore,
          headline,
          body,
          pros,
          cons,
          platformPlayed,
          playStatus,
          containsSpoilers,
          status: 'published',
          updatedAt: new Date(),
        })
        .where(eq(reviews.id, existingReview[0].id))
        .returning();
      savedReview = updated;
    } else {
      const [inserted] = await db
        .insert(reviews)
        .values({
          gameId: game.id,
          userId: user.id,
          ratingId,
          overallScore,
          headline,
          body,
          pros,
          cons,
          platformPlayed,
          playStatus,
          containsSpoilers,
        })
        .returning();
      savedReview = inserted;

      await db.insert(userActivity).values({
        userId: user.id,
        activityType: 'wrote_review',
        gameId: game.id,
        summary: `Reviewed ${game.title} (${overallScore}/10): "${headline}"`,
      });
    }

    await recalculateGameMetrics(game.id);
    await awardBadgesForUser(user.id);

    res.status(201).json({ review: savedReview });
  } catch (error) {
    console.error('Publish review error:', error);
    res.status(500).json({ error: 'Failed to publish review.' });
  }
});

// Edit own review
app.patch('/api/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    const [existing] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    if (existing.userId !== req.dbUser!.id) {
      res.status(403).json({ error: 'You can only edit your own reviews.' });
      return;
    }

    const overallScore = Number(req.body?.overallScore ?? existing.overallScore);
    const headline = sanitizeText(req.body?.headline ?? existing.headline, 140);
    const body = sanitizeText(req.body?.body ?? existing.body, 5000);
    const pros = Array.isArray(req.body?.pros)
      ? req.body.pros.map((p: unknown) => sanitizeText(p, 120)).filter(Boolean).slice(0, 6)
      : existing.pros;
    const cons = Array.isArray(req.body?.cons)
      ? req.body.cons.map((c: unknown) => sanitizeText(c, 120)).filter(Boolean).slice(0, 6)
      : existing.cons;

    const platformPlayed = sanitizeText(req.body?.platformPlayed ?? existing.platformPlayed, 40);
    const playStatusRaw = sanitizeText(req.body?.playStatus ?? existing.playStatus, 20);
    const playStatus = ['completed', 'playing', 'dropped'].includes(playStatusRaw)
      ? playStatusRaw
      : 'completed';
    const containsSpoilers =
      typeof req.body?.containsSpoilers === 'boolean'
        ? req.body.containsSpoilers
        : existing.containsSpoilers;

    if (!Number.isInteger(overallScore) || overallScore < 1 || overallScore > 10) {
      res.status(400).json({ error: 'Overall score must be between 1 and 10.' });
      return;
    }
    if (headline.length < 4 || body.length < 20) {
      res.status(400).json({ error: 'Headline and review body are too short.' });
      return;
    }

    const [updated] = await db
      .update(reviews)
      .set({
        overallScore,
        headline,
        body,
        pros,
        cons,
        platformPlayed,
        playStatus,
        containsSpoilers,
        updatedAt: new Date(),
      })
      .where(eq(reviews.id, id))
      .returning();

    await db
      .update(ratings)
      .set({ overallScore, updatedAt: new Date() })
      .where(and(eq(ratings.gameId, existing.gameId), eq(ratings.userId, req.dbUser!.id)));

    await recalculateGameMetrics(existing.gameId);

    res.json({ review: updated });
  } catch (error) {
    console.error('Update review error:', error);
    res.status(500).json({ error: 'Failed to update review.' });
  }
});

// Delete own review
app.delete('/api/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    if (existing.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to delete this review.' });
      return;
    }

    await db.delete(reviews).where(eq(reviews.id, id));
    await recalculateGameMetrics(existing.gameId);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ error: 'Failed to delete review.' });
  }
});

// Helpful vote toggle
app.post('/api/reviews/:id/helpful', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params['id']);
    const [review] = await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!review || review.status !== 'published') {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    if (req.dbUser && req.dbUser.id === review.userId) {
      res.status(400).json({ error: 'You cannot vote on your own review.' });
      return;
    }

    const whereCond = req.dbUser
      ? and(eq(reviewVotes.reviewId, reviewId), eq(reviewVotes.userId, req.dbUser.id))
      : and(eq(reviewVotes.reviewId, reviewId), eq(reviewVotes.guestHash, req.guestHash!));

    const existing = await db.select().from(reviewVotes).where(whereCond).limit(1);
    let voted = false;

    if (existing[0]) {
      await db.delete(reviewVotes).where(eq(reviewVotes.id, existing[0].id));
      voted = false;
    } else {
      await db.insert(reviewVotes).values({
        reviewId,
        userId: req.dbUser ? req.dbUser.id : null,
        guestHash: req.dbUser ? null : req.guestHash!,
        isHelpful: true,
      });
      voted = true;
    }

    const [voteAgg] = await db
      .select({ total: count(reviewVotes.id) })
      .from(reviewVotes)
      .where(eq(reviewVotes.reviewId, reviewId));

    const helpfulCount = Number(voteAgg?.total ?? 0);
    await db.update(reviews).set({ helpfulCount }).where(eq(reviews.id, reviewId));
    await awardBadgesForUser(review.userId);

    res.json({ voted, helpfulCount });
  } catch (error) {
    console.error('Helpful vote error:', error);
    res.status(500).json({ error: 'Failed to toggle helpful vote.' });
  }
});

// Add comment to a review (registered users)
app.post('/api/reviews/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params['id']);
    const body = sanitizeText(req.body?.body, 1000);
    if (body.length < 2) {
      res.status(400).json({ error: 'Comment cannot be empty.' });
      return;
    }

    const [review] = await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!review || review.status !== 'published') {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    const [created] = await db
      .insert(reviewComments)
      .values({
        reviewId,
        userId: req.dbUser!.id,
        body,
      })
      .returning();

    res.status(201).json({
      comment: {
        ...created,
        authorUsername: req.dbUser!.username,
        authorDisplayName: req.dbUser!.displayName,
        authorAvatar: req.dbUser!.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Failed to post comment.' });
  }
});

// Report inappropriate review
app.post('/api/reviews/:id/report', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params['id']);
    const reason = sanitizeText(req.body?.reason, 100);
    const details = sanitizeText(req.body?.details, 500);
    if (!reason) {
      res.status(400).json({ error: 'Please select a report reason.' });
      return;
    }

    const [review] = await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!review) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    await db.insert(reports).values({
      reviewId,
      reporterUserId: req.dbUser ? req.dbUser.id : null,
      guestHash: req.dbUser ? null : req.guestHash || null,
      reason,
      details,
    });

    res.status(201).json({ reported: true });
  } catch (error) {
    console.error('Report review error:', error);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

// Toggle game favourite
app.post('/api/games/:slug/favourite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const existing = await db
      .select()
      .from(favourites)
      .where(and(eq(favourites.userId, req.dbUser!.id), eq(favourites.gameId, game.id)))
      .limit(1);

    let isFavourite = false;
    if (existing[0]) {
      await db.delete(favourites).where(eq(favourites.id, existing[0].id));
      isFavourite = false;
    } else {
      await db.insert(favourites).values({ userId: req.dbUser!.id, gameId: game.id });
      await db.insert(userActivity).values({
        userId: req.dbUser!.id,
        activityType: 'added_favourite',
        gameId: game.id,
        summary: `Added ${game.title} to favourites`,
      });
      isFavourite = true;
    }

    res.json({ isFavourite });
  } catch (error) {
    console.error('Toggle favourite error:', error);
    res.status(500).json({ error: 'Failed to update favourites.' });
  }
});

// Compare two games side by side
app.get('/api/compare', async (req, res) => {
  try {
    await ensureSeeded();
    const slugA = sanitizeText(req.query['a'], 120);
    const slugB = sanitizeText(req.query['b'], 120);

    const allGames = await db.select().from(games).orderBy(asc(games.title));
    const hydratedAll = await hydrateGames(allGames);

    const gameA = hydratedAll.find((g) => g.slug === slugA) || hydratedAll[0] || null;
    const gameB =
      hydratedAll.find((g) => g.slug === slugB) ||
      hydratedAll.find((g) => g.id !== gameA?.id) ||
      null;

    res.json({
      catalogue: hydratedAll.map((g) => ({ id: g.id, slug: g.slug, title: g.title })),
      gameA,
      gameB,
    });
  } catch (error) {
    console.error('Compare games error:', error);
    res.status(500).json({ error: 'Failed to compare games.' });
  }
});

// Current authenticated user's profile & activity
app.get('/api/users/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const [badges, userReviews, userFavourites, activities, ratedCountRow, followersAgg, followingAgg, userLists] =
      await Promise.all([
        db.select().from(userBadges).where(eq(userBadges.userId, user.id)),
        db
          .select({
            id: reviews.id,
            overallScore: reviews.overallScore,
            headline: reviews.headline,
            body: reviews.body,
            helpfulCount: reviews.helpfulCount,
            platformPlayed: reviews.platformPlayed,
            playStatus: reviews.playStatus,
            containsSpoilers: reviews.containsSpoilers,
            createdAt: reviews.createdAt,
            gameSlug: games.slug,
            gameTitle: games.title,
          })
          .from(reviews)
          .innerJoin(games, eq(reviews.gameId, games.id))
          .where(and(eq(reviews.userId, user.id), eq(reviews.status, 'published')))
          .orderBy(desc(reviews.createdAt)),
        db
          .select({
            id: games.id,
            slug: games.slug,
            title: games.title,
            coverImage: games.coverImage,
            communityRating: games.communityRating,
          })
          .from(favourites)
          .innerJoin(games, eq(favourites.gameId, games.id))
          .where(eq(favourites.userId, user.id))
          .orderBy(desc(favourites.createdAt)),
        db
          .select()
          .from(userActivity)
          .where(eq(userActivity.userId, user.id))
          .orderBy(desc(userActivity.createdAt))
          .limit(15),
        db.select({ total: count(ratings.id) }).from(ratings).where(eq(ratings.userId, user.id)),
        db
          .select({ total: count(userFollows.id) })
          .from(userFollows)
          .where(eq(userFollows.followingUserId, user.id)),
        db
          .select({ total: count(userFollows.id) })
          .from(userFollows)
          .where(eq(userFollows.followerUserId, user.id)),
        db
          .select({
            id: communityLists.id,
            slug: communityLists.slug,
            title: communityLists.title,
            upvotesCount: communityLists.upvotesCount,
          })
          .from(communityLists)
          .where(eq(communityLists.userId, user.id))
          .orderBy(desc(communityLists.createdAt)),
      ]);

    const helpfulVotesReceived = userReviews.reduce((acc, r) => acc + r.helpfulCount, 0);

    res.json({
      user,
      stats: {
        gamesRated: Number(ratedCountRow[0]?.total ?? 0),
        reviewsWritten: userReviews.length,
        helpfulVotesReceived,
        followersCount: Number(followersAgg[0]?.total ?? 0),
        followingCount: Number(followingAgg[0]?.total ?? 0),
      },
      badges,
      reviews: userReviews,
      favourites: userFavourites,
      activities,
      lists: userLists,
    });
  } catch (error) {
    console.error('Get current profile error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.patch('/api/users/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const displayName = sanitizeText(req.body?.displayName ?? user.displayName, 60);
    const bio = sanitizeText(req.body?.bio ?? user.bio, 400);
    const usernameRaw = sanitizeText(req.body?.username ?? user.username, 30)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');
    const favouritePlatforms = Array.isArray(req.body?.favouritePlatforms)
      ? req.body.favouritePlatforms.map((s: unknown) => sanitizeText(s, 40)).filter(Boolean)
      : user.favouritePlatforms;
    const favouriteGenres = Array.isArray(req.body?.favouriteGenres)
      ? req.body.favouriteGenres.map((s: unknown) => sanitizeText(s, 40)).filter(Boolean)
      : user.favouriteGenres;
    const isPublicProfile =
      typeof req.body?.isPublicProfile === 'boolean'
        ? req.body.isPublicProfile
        : user.isPublicProfile;

    if (usernameRaw.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 alphanumeric characters.' });
      return;
    }

    if (usernameRaw !== user.username) {
      const taken = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, usernameRaw))
        .limit(1);
      if (taken[0]) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        username: usernameRaw,
        displayName: displayName || user.displayName,
        bio,
        favouritePlatforms,
        favouriteGenres,
        isPublicProfile,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    res.json({ user: updated });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Public user profile with privacy enforcement
app.get('/api/users/profile/:username', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const username = sanitizeText(req.params['username'], 40).toLowerCase();
    const [profile] = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    if (!profile || profile.isSuspended) {
      res.status(404).json({ error: 'Reviewer profile not found.' });
      return;
    }

    const isSelf = req.dbUser?.id === profile.id;
    if (!profile.isPublicProfile && !isSelf) {
      res.json({
        isPrivate: true,
        profile: {
          username: profile.username,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
        },
      });
      return;
    }

    const [badges, userReviews, ratedCountRow, followersAgg, followingAgg, followRow, userLists] =
      await Promise.all([
        db.select().from(userBadges).where(eq(userBadges.userId, profile.id)),
        db
          .select({
            id: reviews.id,
            overallScore: reviews.overallScore,
            headline: reviews.headline,
            body: reviews.body,
            helpfulCount: reviews.helpfulCount,
            platformPlayed: reviews.platformPlayed,
            playStatus: reviews.playStatus,
            containsSpoilers: reviews.containsSpoilers,
            createdAt: reviews.createdAt,
            gameSlug: games.slug,
            gameTitle: games.title,
          })
          .from(reviews)
          .innerJoin(games, eq(reviews.gameId, games.id))
          .where(and(eq(reviews.userId, profile.id), eq(reviews.status, 'published')))
          .orderBy(desc(reviews.createdAt)),
        db
          .select({ total: count(ratings.id) })
          .from(ratings)
          .where(eq(ratings.userId, profile.id)),
        db
          .select({ total: count(userFollows.id) })
          .from(userFollows)
          .where(eq(userFollows.followingUserId, profile.id)),
        db
          .select({ total: count(userFollows.id) })
          .from(userFollows)
          .where(eq(userFollows.followerUserId, profile.id)),
        req.dbUser
          ? db
              .select({ id: userFollows.id })
              .from(userFollows)
              .where(
                and(
                  eq(userFollows.followerUserId, req.dbUser.id),
                  eq(userFollows.followingUserId, profile.id),
                ),
              )
              .limit(1)
          : Promise.resolve([]),
        db
          .select({
            id: communityLists.id,
            slug: communityLists.slug,
            title: communityLists.title,
            upvotesCount: communityLists.upvotesCount,
          })
          .from(communityLists)
          .where(eq(communityLists.userId, profile.id))
          .orderBy(desc(communityLists.createdAt)),
      ]);

    const helpfulVotesReceived = userReviews.reduce((acc, r) => acc + r.helpfulCount, 0);

    res.json({
      isPrivate: false,
      isSelf,
      isFollowing: Boolean(followRow[0]),
      profile: {
        username: profile.username,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        favouritePlatforms: profile.favouritePlatforms,
        favouriteGenres: profile.favouriteGenres,
        createdAt: profile.createdAt,
      },
      stats: {
        gamesRated: Number(ratedCountRow[0]?.total ?? 0),
        reviewsWritten: userReviews.length,
        helpfulVotesReceived,
        followersCount: Number(followersAgg[0]?.total ?? 0),
        followingCount: Number(followingAgg[0]?.total ?? 0),
      },
      badges,
      reviews: userReviews,
      lists: userLists,
    });
  } catch (error) {
    console.error('Public profile error:', error);
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

// Follow / Unfollow a reviewer
app.post('/api/users/profile/:username/follow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const username = sanitizeText(req.params['username'], 40).toLowerCase();
    const [target] = await db.select().from(users).where(eq(users.username, username)).limit(1);
    if (!target || target.isSuspended) {
      res.status(404).json({ error: 'Reviewer not found.' });
      return;
    }
    if (target.id === req.dbUser!.id) {
      res.status(400).json({ error: 'You cannot follow your own profile.' });
      return;
    }

    const existing = await db
      .select()
      .from(userFollows)
      .where(
        and(
          eq(userFollows.followerUserId, req.dbUser!.id),
          eq(userFollows.followingUserId, target.id),
        ),
      )
      .limit(1);

    let isFollowing = false;
    if (existing[0]) {
      await db.delete(userFollows).where(eq(userFollows.id, existing[0].id));
      isFollowing = false;
    } else {
      await db.insert(userFollows).values({
        followerUserId: req.dbUser!.id,
        followingUserId: target.id,
      });
      isFollowing = true;
    }

    const [followersAgg] = await db
      .select({ total: count(userFollows.id) })
      .from(userFollows)
      .where(eq(userFollows.followingUserId, target.id));

    res.json({ isFollowing, followersCount: Number(followersAgg?.total ?? 0) });
  } catch (error) {
    console.error('Follow reviewer error:', error);
    res.status(500).json({ error: 'Failed to update follow status.' });
  }
});

// =========================================================================
// COMMUNITY LISTS & COLLECTIONS
// =========================================================================

app.get('/api/lists', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        id: communityLists.id,
        slug: communityLists.slug,
        title: communityLists.title,
        description: communityLists.description,
        upvotesCount: communityLists.upvotesCount,
        createdAt: communityLists.createdAt,
        curatorUsername: users.username,
        curatorDisplayName: users.displayName,
        itemCount: count(communityListItems.id),
      })
      .from(communityLists)
      .innerJoin(users, eq(communityLists.userId, users.id))
      .leftJoin(communityListItems, eq(communityListItems.listId, communityLists.id))
      .where(eq(users.isSuspended, false))
      .groupBy(communityLists.id, users.username, users.displayName)
      .orderBy(desc(communityLists.upvotesCount), desc(communityLists.createdAt))
      .limit(40);

    let votedSet = new Set<number>();
    if (rows.length > 0) {
      const listIds = rows.map((r) => r.id);
      const votes = req.dbUser
        ? await db
            .select({ listId: communityListVotes.listId })
            .from(communityListVotes)
            .where(
              and(
                inArray(communityListVotes.listId, listIds),
                eq(communityListVotes.userId, req.dbUser.id),
              ),
            )
        : req.guestHash
          ? await db
              .select({ listId: communityListVotes.listId })
              .from(communityListVotes)
              .where(
                and(
                  inArray(communityListVotes.listId, listIds),
                  eq(communityListVotes.guestHash, req.guestHash),
                ),
              )
          : [];
      votedSet = new Set(votes.map((v) => v.listId));
    }

    res.json({
      lists: rows.map((r) => ({ ...r, hasVoted: votedSet.has(r.id) })),
    });
  } catch (error) {
    console.error('Get community lists error:', error);
    res.status(500).json({ error: 'Failed to load community lists.' });
  }
});

app.get('/api/lists/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 140);
    const [list] = await db
      .select({
        id: communityLists.id,
        slug: communityLists.slug,
        userId: communityLists.userId,
        title: communityLists.title,
        description: communityLists.description,
        upvotesCount: communityLists.upvotesCount,
        createdAt: communityLists.createdAt,
        curatorUsername: users.username,
        curatorDisplayName: users.displayName,
      })
      .from(communityLists)
      .innerJoin(users, eq(communityLists.userId, users.id))
      .where(eq(communityLists.slug, slug))
      .limit(1);

    if (!list) {
      res.status(404).json({ error: 'Community list not found.' });
      return;
    }

    const itemRows = await db
      .select({
        itemId: communityListItems.id,
        curatorNote: communityListItems.curatorNote,
        position: communityListItems.position,
        game: games,
      })
      .from(communityListItems)
      .innerJoin(games, eq(communityListItems.gameId, games.id))
      .where(eq(communityListItems.listId, list.id))
      .orderBy(asc(communityListItems.position));

    const hydrated = await hydrateGames(itemRows.map((i) => i.game));
    const items = itemRows.map((row, idx) => ({
      id: row.itemId,
      curatorNote: row.curatorNote,
      position: row.position,
      game: hydrated[idx],
    }));

    const voteCond = req.dbUser
      ? and(eq(communityListVotes.listId, list.id), eq(communityListVotes.userId, req.dbUser.id))
      : req.guestHash
        ? and(
            eq(communityListVotes.listId, list.id),
            eq(communityListVotes.guestHash, req.guestHash),
          )
        : undefined;

    const existingVote = voteCond
      ? await db.select().from(communityListVotes).where(voteCond).limit(1)
      : [];

    res.json({
      list: {
        ...list,
        hasVoted: Boolean(existingVote[0]),
        isOwner: req.dbUser ? req.dbUser.id === list.userId : false,
      },
      items,
    });
  } catch (error) {
    console.error('Get list detail error:', error);
    res.status(500).json({ error: 'Failed to load list details.' });
  }
});

app.post('/api/lists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const title = sanitizeText(req.body?.title, 100);
    const description = sanitizeText(req.body?.description, 500);
    const entries: { gameId: number; curatorNote?: string }[] = Array.isArray(req.body?.items)
      ? req.body.items
      : [];

    if (title.length < 4) {
      res.status(400).json({ error: 'List title must be at least 4 characters.' });
      return;
    }
    if (entries.length < 2 || entries.length > 25) {
      res.status(400).json({ error: 'Include between 2 and 25 games in your list.' });
      return;
    }

    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const slug = `${baseSlug || 'list'}-${uniqueSuffix}`;

    const [created] = await db
      .insert(communityLists)
      .values({
        slug,
        userId: user.id,
        title,
        description,
      })
      .returning();

    let pos = 1;
    for (const item of entries) {
      const gid = Number(item.gameId);
      if (!Number.isInteger(gid)) continue;
      await db
        .insert(communityListItems)
        .values({
          listId: created.id,
          gameId: gid,
          curatorNote: sanitizeText(item.curatorNote, 240),
          position: pos++,
        })
        .onConflictDoNothing();
    }

    await db.insert(userActivity).values({
      userId: user.id,
      activityType: 'created_list',
      summary: `Curated list "${title}"`,
    });

    res.status(201).json({ list: created });
  } catch (error) {
    console.error('Create list error:', error);
    res.status(500).json({ error: 'Failed to create community list.' });
  }
});

app.post('/api/lists/:slug/vote', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 140);
    const [list] = await db
      .select()
      .from(communityLists)
      .where(eq(communityLists.slug, slug))
      .limit(1);
    if (!list) {
      res.status(404).json({ error: 'List not found.' });
      return;
    }

    const whereCond = req.dbUser
      ? and(eq(communityListVotes.listId, list.id), eq(communityListVotes.userId, req.dbUser.id))
      : and(
          eq(communityListVotes.listId, list.id),
          eq(communityListVotes.guestHash, req.guestHash!),
        );

    const existing = await db.select().from(communityListVotes).where(whereCond).limit(1);
    let voted = false;
    if (existing[0]) {
      await db.delete(communityListVotes).where(eq(communityListVotes.id, existing[0].id));
      voted = false;
    } else {
      await db.insert(communityListVotes).values({
        listId: list.id,
        userId: req.dbUser ? req.dbUser.id : null,
        guestHash: req.dbUser ? null : req.guestHash!,
      });
      voted = true;
    }

    const [agg] = await db
      .select({ total: count(communityListVotes.id) })
      .from(communityListVotes)
      .where(eq(communityListVotes.listId, list.id));

    const upvotesCount = Number(agg?.total ?? 0);
    await db
      .update(communityLists)
      .set({ upvotesCount })
      .where(eq(communityLists.id, list.id));

    res.json({ voted, upvotesCount });
  } catch (error) {
    console.error('List vote error:', error);
    res.status(500).json({ error: 'Failed to update vote.' });
  }
});

app.delete('/api/lists/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(communityLists)
      .where(eq(communityLists.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'List not found.' });
      return;
    }
    if (existing.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to delete this list.' });
      return;
    }
    await db.delete(communityLists).where(eq(communityLists.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete list error:', error);
    res.status(500).json({ error: 'Failed to delete list.' });
  }
});

// =========================================================================
// PLAYER-TO-PLAYER COMMUNITY Q&A ON GAME PAGES
// =========================================================================

app.get('/api/games/:slug/questions', async (req, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const qRows = await db
      .select({
        id: gameQuestions.id,
        question: gameQuestions.question,
        createdAt: gameQuestions.createdAt,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
      })
      .from(gameQuestions)
      .innerJoin(users, eq(gameQuestions.userId, users.id))
      .where(and(eq(gameQuestions.gameId, game.id), eq(users.isSuspended, false)))
      .orderBy(desc(gameQuestions.createdAt))
      .limit(20);

    const qIds = qRows.map((q) => q.id);
    const answersMap = new Map<number, unknown[]>();
    if (qIds.length > 0) {
      const aRows = await db
        .select({
          id: gameAnswers.id,
          questionId: gameAnswers.questionId,
          answer: gameAnswers.answer,
          helpfulCount: gameAnswers.helpfulCount,
          createdAt: gameAnswers.createdAt,
          authorUsername: users.username,
          authorDisplayName: users.displayName,
        })
        .from(gameAnswers)
        .innerJoin(users, eq(gameAnswers.userId, users.id))
        .where(and(inArray(gameAnswers.questionId, qIds), eq(users.isSuspended, false)))
        .orderBy(asc(gameAnswers.createdAt));

      for (const a of aRows) {
        const arr = answersMap.get(a.questionId) || [];
        arr.push(a);
        answersMap.set(a.questionId, arr);
      }
    }

    res.json({
      questions: qRows.map((q) => ({
        ...q,
        answers: answersMap.get(q.id) || [],
      })),
    });
  } catch (error) {
    console.error('Get game Q&A error:', error);
    res.status(500).json({ error: 'Failed to load community questions.' });
  }
});

app.post('/api/games/:slug/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 120);
    const [game] = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const question = sanitizeText(req.body?.question, 300);
    if (question.length < 8) {
      res.status(400).json({ error: 'Question must be at least 8 characters.' });
      return;
    }

    const [created] = await db
      .insert(gameQuestions)
      .values({
        gameId: game.id,
        userId: req.dbUser!.id,
        question,
      })
      .returning();

    res.status(201).json({
      question: {
        ...created,
        authorUsername: req.dbUser!.username,
        authorDisplayName: req.dbUser!.displayName,
        answers: [],
      },
    });
  } catch (error) {
    console.error('Create game question error:', error);
    res.status(500).json({ error: 'Failed to post question.' });
  }
});

app.post('/api/questions/:id/answers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const questionId = Number(req.params['id']);
    const [q] = await db
      .select()
      .from(gameQuestions)
      .where(eq(gameQuestions.id, questionId))
      .limit(1);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const answer = sanitizeText(req.body?.answer, 1200);
    if (answer.length < 4) {
      res.status(400).json({ error: 'Answer cannot be empty.' });
      return;
    }

    const [created] = await db
      .insert(gameAnswers)
      .values({
        questionId,
        userId: req.dbUser!.id,
        answer,
      })
      .returning();

    res.status(201).json({
      answer: {
        ...created,
        authorUsername: req.dbUser!.username,
        authorDisplayName: req.dbUser!.displayName,
      },
    });
  } catch (error) {
    console.error('Create answer error:', error);
    res.status(500).json({ error: 'Failed to post answer.' });
  }
});

// External metadata API search & caching
app.get('/api/external/status', (_req, res) => {
  res.json(getExternalApiStatus());
});

app.get('/api/external/search', requireAuth, requireAdmin, async (req, res) => {
  try {
    const q = sanitizeText(req.query['q'], 100);
    const result = await searchExternalCatalogue(q);
    res.json(result);
  } catch (error) {
    console.error('External search error:', error);
    res.status(500).json({ error: 'Failed to query external game metadata.' });
  }
});

app.post('/api/external/import', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const candidate = req.body?.candidate;
    if (!candidate?.title || !candidate?.slug) {
      res.status(400).json({ error: 'Invalid external game candidate.' });
      return;
    }
    const created = await cacheExternalGameInDb(candidate);
    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: 'import_external_game',
      targetType: 'game',
      targetId: String(created.id),
      notes: `Imported ${created.title} from ${candidate.source || 'external'}`,
    });
    res.status(201).json({ game: created });
  } catch (error) {
    console.error('External import error:', error);
    res.status(500).json({ error: 'Failed to cache game metadata.' });
  }
});

// Monetization impression/click tracking
app.post('/api/monetization/track', async (req, res) => {
  try {
    const type = req.body?.type;
    const id = Number(req.body?.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid ID' });
      return;
    }
    if (type === 'sponsored_click') {
      await db
        .update(sponsoredListings)
        .set({ clicks: sql`${sponsoredListings.clicks} + 1` })
        .where(eq(sponsoredListings.id, id));
    } else if (type === 'affiliate_click') {
      await db
        .update(affiliateLinks)
        .set({ clickCount: sql`${affiliateLinks.clickCount} + 1` })
        .where(eq(affiliateLinks.id, id));
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Tracking failed.' });
  }
});

// =========================================================================
// ADMIN DASHBOARD ROUTES (Platform Management ONLY — Never Fabricate Reviews)
// =========================================================================

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [
      [gamesCount],
      [usersCount],
      [ratingsCount],
      [reviewsCount],
      [pendingReportsCount],
      [guestRatingsCount],
    ] = await Promise.all([
      db.select({ total: count(games.id) }).from(games),
      db.select({ total: count(users.id) }).from(users),
      db.select({ total: count(ratings.id) }).from(ratings),
      db
        .select({ total: count(reviews.id) })
        .from(reviews)
        .where(eq(reviews.status, 'published')),
      db
        .select({ total: count(reports.id) })
        .from(reports)
        .where(eq(reports.status, 'pending')),
      db
        .select({ total: count(ratings.id) })
        .from(ratings)
        .where(eq(ratings.isGuest, true)),
    ]);

    res.json({
      analytics: {
        totalGames: Number(gamesCount?.total ?? 0),
        totalUsers: Number(usersCount?.total ?? 0),
        totalRatings: Number(ratingsCount?.total ?? 0),
        guestRatings: Number(guestRatingsCount?.total ?? 0),
        totalReviews: Number(reviewsCount?.total ?? 0),
        pendingReports: Number(pendingReportsCount?.total ?? 0),
      },
      externalApiStatus: getExternalApiStatus(),
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin analytics.' });
  }
});

app.get('/api/admin/reports', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: reports.id,
        reviewId: reports.reviewId,
        reason: reports.reason,
        details: reports.details,
        status: reports.status,
        createdAt: reports.createdAt,
        reviewHeadline: reviews.headline,
        reviewBody: reviews.body,
        reviewStatus: reviews.status,
        gameTitle: games.title,
        gameSlug: games.slug,
        authorUsername: users.username,
        authorId: users.id,
      })
      .from(reports)
      .innerJoin(reviews, eq(reports.reviewId, reviews.id))
      .innerJoin(games, eq(reviews.gameId, games.id))
      .innerJoin(users, eq(reviews.userId, users.id))
      .orderBy(desc(reports.createdAt))
      .limit(50);

    res.json({ reports: rows });
  } catch (error) {
    console.error('Admin reports error:', error);
    res.status(500).json({ error: 'Failed to load moderation reports.' });
  }
});

app.post('/api/admin/reports/:id/resolve', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const decision = req.body?.decision; // 'remove_review' | 'dismiss'
    if (decision !== 'remove_review' && decision !== 'dismiss') {
      res.status(400).json({ error: 'Invalid moderation decision.' });
      return;
    }

    const [report] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    if (decision === 'remove_review') {
      const [rev] = await db
        .update(reviews)
        .set({ status: 'removed', updatedAt: new Date() })
        .where(eq(reviews.id, report.reviewId))
        .returning();
      if (rev) {
        await recalculateGameMetrics(rev.gameId);
      }
    }

    await db
      .update(reports)
      .set({
        status: decision === 'remove_review' ? 'resolved_removed' : 'dismissed',
        resolvedBy: req.dbUser!.id,
        resolvedAt: new Date(),
      })
      .where(eq(reports.id, id));

    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: decision === 'remove_review' ? 'remove_reported_review' : 'dismiss_report',
      targetType: 'report',
      targetId: String(id),
      notes: sanitizeText(req.body?.notes || decision, 300),
    });

    res.json({ resolved: true });
  } catch (error) {
    console.error('Resolve report error:', error);
    res.status(500).json({ error: 'Failed to resolve report.' });
  }
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        email: users.email,
        role: users.role,
        isSuspended: users.isSuspended,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);
    res.json({ users: rows });
  } catch (error) {
    console.error('Admin users error:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

app.post('/api/admin/users/:id/suspend', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params['id']);
    const suspend = Boolean(req.body?.suspend);
    if (targetId === req.dbUser!.id) {
      res.status(400).json({ error: 'Administrators cannot suspend their own account.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ isSuspended: suspend, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: suspend ? 'suspend_user' : 'unsuspend_user',
      targetType: 'user',
      targetId: String(targetId),
      notes: sanitizeText(req.body?.notes || '', 300),
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('Suspend user error:', error);
    res.status(500).json({ error: 'Failed to update suspension status.' });
  }
});

app.post('/api/admin/games', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const title = sanitizeText(req.body?.title, 120);
    const description = sanitizeText(req.body?.description, 2000);
    const developer = sanitizeText(req.body?.developer, 100);
    const publisher = sanitizeText(req.body?.publisher, 100);
    const releaseDate = sanitizeText(req.body?.releaseDate, 20) || '2025-01-01';
    const releaseYear = Number(req.body?.releaseYear) || Number(releaseDate.slice(0, 4)) || 2025;
    const isFree = Boolean(req.body?.isFree);
    const priceUsd = isFree ? 0 : Number(req.body?.priceUsd) || null;
    const officialWebsite = isSafeHttpUrl(req.body?.officialWebsite)
      ? req.body.officialWebsite
      : null;

    if (!title || !description || !developer) {
      res.status(400).json({ error: 'Title, description, and developer are required.' });
      return;
    }

    const slug = (sanitizeText(req.body?.slug, 100) || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const [created] = await db
      .insert(games)
      .values({
        slug,
        title,
        description,
        developer,
        publisher: publisher || developer,
        releaseDate,
        releaseYear,
        isFree,
        priceUsd,
        officialWebsite,
        externalSource: 'admin_metadata',
        isDemoData: false,
      })
      .returning();

    const platformSlugs: string[] = Array.isArray(req.body?.platforms)
      ? req.body.platforms
      : ['pc'];
    const genreSlugs: string[] = Array.isArray(req.body?.genres)
      ? req.body.genres
      : ['adventure'];

    const allPlatforms = await db.select().from(platforms);
    const allGenres = await db.select().from(genres);
    for (const p of allPlatforms) {
      if (platformSlugs.includes(p.slug)) {
        await db.insert(gamePlatforms).values({ gameId: created.id, platformId: p.id }).onConflictDoNothing();
      }
    }
    for (const g of allGenres) {
      if (genreSlugs.includes(g.slug)) {
        await db.insert(gameGenres).values({ gameId: created.id, genreId: g.id }).onConflictDoNothing();
      }
    }

    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: 'add_game_metadata',
      targetType: 'game',
      targetId: String(created.id),
      notes: `Added game metadata for ${created.title}`,
    });

    res.status(201).json({ game: created });
  } catch (error) {
    console.error('Admin add game error:', error);
    res.status(500).json({ error: 'Failed to create game catalogue entry.' });
  }
});

app.get('/api/admin/monetization', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [config, sponsored, affiliates] = await Promise.all([
      getMonetizationConfig(),
      db.select().from(sponsoredListings).orderBy(desc(sponsoredListings.createdAt)),
      db.select().from(affiliateLinks).orderBy(desc(affiliateLinks.createdAt)),
    ]);
    res.json({ config, sponsoredListings: sponsored, affiliateLinks: affiliates });
  } catch (error) {
    console.error('Admin monetization error:', error);
    res.status(500).json({ error: 'Failed to load monetization settings.' });
  }
});

app.post('/api/admin/monetization/sponsored', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const headline = sanitizeText(req.body?.headline, 140);
    const subtitle = sanitizeText(req.body?.subtitle, 240);
    const ctaLabel = sanitizeText(req.body?.ctaLabel, 40) || 'Learn More';
    const sponsorName = sanitizeText(req.body?.sponsorName, 80);
    const placementSlot = sanitizeText(req.body?.placementSlot, 40) || 'homepage_banner';
    const targetUrl = isSafeHttpUrl(req.body?.targetUrl) ? req.body.targetUrl : '/';
    if (!headline || !sponsorName) {
      res.status(400).json({ error: 'Headline and sponsor name are required.' });
      return;
    }

    const [created] = await db
      .insert(sponsoredListings)
      .values({
        placementSlot,
        headline,
        subtitle,
        ctaLabel,
        targetUrl,
        sponsorName,
        isActive: true,
      })
      .returning();

    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: 'create_sponsored_listing',
      targetType: 'sponsored_listing',
      targetId: String(created.id),
      notes: `${sponsorName} (${placementSlot})`,
    });

    res.status(201).json({ listing: created });
  } catch (error) {
    console.error('Create sponsored listing error:', error);
    res.status(500).json({ error: 'Failed to create sponsored listing.' });
  }
});

app.patch('/api/admin/monetization/sponsored/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const isActive = Boolean(req.body?.isActive);
    const [updated] = await db
      .update(sponsoredListings)
      .set({ isActive })
      .where(eq(sponsoredListings.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Sponsored listing not found.' });
      return;
    }
    res.json({ listing: updated });
  } catch (error) {
    console.error('Toggle sponsored listing error:', error);
    res.status(500).json({ error: 'Failed to update sponsored listing.' });
  }
});

app.post('/api/admin/monetization/affiliate', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const title = sanitizeText(req.body?.title, 120);
    const category = sanitizeText(req.body?.category, 40) || 'accessory';
    const partnerName = sanitizeText(req.body?.partnerName, 80);
    const priceDisplay = sanitizeText(req.body?.priceDisplay, 30);
    const targetUrl = isSafeHttpUrl(req.body?.targetUrl) ? req.body.targetUrl : '';
    const gameId = req.body?.gameId ? Number(req.body.gameId) : null;

    if (!title || !partnerName || !targetUrl) {
      res.status(400).json({ error: 'Title, partner name, and valid URL are required.' });
      return;
    }

    const [created] = await db
      .insert(affiliateLinks)
      .values({
        gameId,
        title,
        category,
        partnerName,
        targetUrl,
        priceDisplay,
        disclosureLabel: 'Affiliate Partner',
        isActive: true,
      })
      .returning();

    res.status(201).json({ affiliate: created });
  } catch (error) {
    console.error('Create affiliate link error:', error);
    res.status(500).json({ error: 'Failed to create affiliate link.' });
  }
});

app.patch('/api/admin/monetization/affiliate/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const isActive = Boolean(req.body?.isActive);
    const [updated] = await db
      .update(affiliateLinks)
      .set({ isActive })
      .where(eq(affiliateLinks.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Affiliate link not found.' });
      return;
    }
    res.json({ affiliate: updated });
  } catch (error) {
    console.error('Toggle affiliate link error:', error);
    res.status(500).json({ error: 'Failed to update affiliate link.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const current = await getMonetizationConfig();
    const nextValue = {
      ...current,
      adsEnabled:
        typeof req.body?.adsEnabled === 'boolean' ? req.body.adsEnabled : current.adsEnabled,
      adsensePublisherId:
        typeof req.body?.adsensePublisherId === 'string'
          ? sanitizeText(req.body.adsensePublisherId, 64)
          : current.adsensePublisherId,
      brandName:
        typeof req.body?.brandName === 'string' && req.body.brandName.trim()
          ? sanitizeText(req.body.brandName, 40)
          : current.brandName,
      placements: {
        ...current.placements,
        ...(req.body?.placements || {}),
      },
    };

    await db
      .insert(platformSettings)
      .values({ key: 'monetization_config', value: nextValue, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: nextValue, updatedAt: new Date() },
      });

    await db.insert(adminAuditLogs).values({
      adminUserId: req.dbUser!.id,
      action: 'update_platform_settings',
      targetType: 'settings',
      targetId: 'monetization_config',
      notes: `Brand: ${nextValue.brandName}, Ads: ${nextValue.adsEnabled}`,
    });

    res.json({ config: nextValue });
  } catch (error) {
    console.error('Update admin settings error:', error);
    res.status(500).json({ error: 'Failed to save platform settings.' });
  }
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const logs = await db
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        notes: adminAuditLogs.notes,
        createdAt: adminAuditLogs.createdAt,
        adminUsername: users.username,
      })
      .from(adminAuditLogs)
      .innerJoin(users, eq(adminAuditLogs.adminUserId, users.id))
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(100);
    res.json({ logs });
  } catch (error) {
    console.error('Audit logs error:', error);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// Dynamic SEO XML Sitemap & robots.txt
app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`,
  );
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    await ensureSeeded();
    const baseUrl = (process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`).replace(
      /\/$/,
      '',
    );
    const gameRows = await db
      .select({ slug: games.slug, updatedAt: games.updatedAt })
      .from(games);

    const staticPaths = [
      '/',
      '/discover',
      '/lists',
      '/compare',
      '/categories/best-pc-games',
      '/categories/best-android-games',
      '/categories/best-racing-games',
      '/categories/best-multiplayer-games',
      '/categories/best-free-games',
      '/categories/highest-rated-games',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/guidelines',
    ];

    const urls = [
      ...staticPaths.map(
        (p) =>
          `<url><loc>${baseUrl}${p}</loc><changefreq>daily</changefreq><priority>${p === '/' ? '1.0' : '0.8'}</priority></url>`,
      ),
      ...gameRows.map(
        (g) =>
          `<url><loc>${baseUrl}/games/${g.slug}</loc><lastmod>${new Date(g.updatedAt).toISOString()}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`,
      ),
    ];

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
      );
  } catch (error) {
    console.error('Sitemap error:', error);
    res.status(500).send('');
  }
});

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

export { app };

if (!process.env['VERCEL']) {
  startServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
