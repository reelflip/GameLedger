import { and, count, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { games, ratings, reviews, userBadges } from '../db/schema.js';

function roundScore(val: number | null | undefined): number {
  if (!val || Number.isNaN(val)) return 0;
  return Math.round(val * 10) / 10;
}

export async function recalculateGameMetrics(gameId: number): Promise<void> {
  const [agg] = await db
    .select({
      totalRatings: count(ratings.id),
      avgOverall: sql<number>`COALESCE(AVG(${ratings.overallScore}), 0)`,
      avgGameplay: sql<number>`COALESCE(AVG(${ratings.gameplayScore}), 0)`,
      avgGraphics: sql<number>`COALESCE(AVG(${ratings.graphicsScore}), 0)`,
      avgStory: sql<number>`COALESCE(AVG(${ratings.storyScore}), 0)`,
      avgReplayability: sql<number>`COALESCE(AVG(${ratings.replayabilityScore}), 0)`,
      avgMultiplayer: sql<number>`COALESCE(AVG(${ratings.multiplayerScore}), 0)`,
    })
    .from(ratings)
    .where(eq(ratings.gameId, gameId));

  const [revAgg] = await db
    .select({
      totalReviews: count(reviews.id),
    })
    .from(reviews)
    .where(and(eq(reviews.gameId, gameId), eq(reviews.status, 'published')));

  await db
    .update(games)
    .set({
      totalRatings: Number(agg?.totalRatings ?? 0),
      totalReviews: Number(revAgg?.totalReviews ?? 0),
      communityRating: roundScore(Number(agg?.avgOverall ?? 0)),
      avgGameplay: roundScore(Number(agg?.avgGameplay ?? 0)),
      avgGraphics: roundScore(Number(agg?.avgGraphics ?? 0)),
      avgStory: roundScore(Number(agg?.avgStory ?? 0)),
      avgReplayability: roundScore(Number(agg?.avgReplayability ?? 0)),
      avgMultiplayer: roundScore(Number(agg?.avgMultiplayer ?? 0)),
      updatedAt: new Date(),
    })
    .where(eq(games.id, gameId));
}

export async function awardBadgesForUser(userId: number): Promise<void> {
  const [ratingStats] = await db
    .select({ total: count(ratings.id) })
    .from(ratings)
    .where(eq(ratings.userId, userId));

  const [reviewStats] = await db
    .select({
      totalReviews: count(reviews.id),
      totalHelpful: sql<number>`COALESCE(SUM(${reviews.helpfulCount}), 0)`,
    })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), eq(reviews.status, 'published')));

  const totalRatings = Number(ratingStats?.total ?? 0);
  const totalReviews = Number(reviewStats?.totalReviews ?? 0);
  const totalHelpful = Number(reviewStats?.totalHelpful ?? 0);

  const earned: { key: string; name: string; description: string }[] = [];

  if (totalReviews >= 1) {
    earned.push({
      key: 'first_review',
      name: 'First Review',
      description: 'Published your first written community game review.',
    });
  }
  if (totalRatings >= 5) {
    earned.push({
      key: 'gaming_enthusiast',
      name: 'Gaming Enthusiast',
      description: 'Submitted verified community ratings for 5 or more games.',
    });
  }
  if (totalReviews >= 3) {
    earned.push({
      key: 'top_reviewer',
      name: 'Top Reviewer',
      description: 'Contributed 3 or more detailed community reviews.',
    });
  }
  if (totalHelpful >= 5) {
    earned.push({
      key: 'helpful_contributor',
      name: 'Helpful Contributor',
      description: 'Received 5 or more helpful votes from fellow players.',
    });
  }
  if (totalHelpful >= 15) {
    earned.push({
      key: 'community_favourite',
      name: 'Community Favourite',
      description: 'Recognized by players with 15+ helpful votes across reviews.',
    });
  }

  for (const badge of earned) {
    await db
      .insert(userBadges)
      .values({
        userId,
        badgeKey: badge.key,
        badgeName: badge.name,
        description: badge.description,
      })
      .onConflictDoNothing();
  }
}
