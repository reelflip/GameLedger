import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface StoreLink {
  label: string;
  url: string;
  priceLabel?: string;
}

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio').default(''),
    favouritePlatforms: jsonb('favourite_platforms').$type<string[]>().default([]).notNull(),
    favouriteGenres: jsonb('favourite_genres').$type<string[]>().default([]).notNull(),
    isPublicProfile: boolean('is_public_profile').default(true).notNull(),
    role: text('role').default('user').notNull(), // 'user' | 'admin'
    isSuspended: boolean('is_suspended').default(false).notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_role_idx').on(table.role)],
);

export const games = pgTable(
  'games',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    coverImage: text('cover_image'),
    bannerImage: text('banner_image'),
    screenshots: jsonb('screenshots').$type<string[]>().default([]).notNull(),
    releaseDate: text('release_date').notNull(),
    releaseYear: integer('release_year').notNull(),
    developer: text('developer').notNull(),
    publisher: text('publisher').notNull(),
    ageRating: text('age_rating').default('Unrated'),
    gameModes: jsonb('game_modes').$type<string[]>().default([]).notNull(),
    officialWebsite: text('official_website'),
    storeLinks: jsonb('store_links').$type<StoreLink[]>().default([]).notNull(),
    priceUsd: real('price_usd'),
    isFree: boolean('is_free').default(false).notNull(),
    externalSource: text('external_source').default('curated').notNull(),
    externalId: text('external_id'),
    externalCachedAt: timestamp('external_cached_at'),
    isDemoData: boolean('is_demo_data').default(false).notNull(),
    communityRating: real('community_rating').default(0).notNull(),
    totalRatings: integer('total_ratings').default(0).notNull(),
    totalReviews: integer('total_reviews').default(0).notNull(),
    avgGameplay: real('avg_gameplay').default(0).notNull(),
    avgGraphics: real('avg_graphics').default(0).notNull(),
    avgStory: real('avg_story').default(0).notNull(),
    avgReplayability: real('avg_replayability').default(0).notNull(),
    avgMultiplayer: real('avg_multiplayer').default(0).notNull(),
    viewCount: integer('view_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('games_release_year_idx').on(table.releaseYear),
    index('games_community_rating_idx').on(table.communityRating),
    index('games_view_count_idx').on(table.viewCount),
    index('games_is_free_idx').on(table.isFree),
  ],
);

export const platforms = pgTable('platforms', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});

export const genres = pgTable('genres', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});

export const gamePlatforms = pgTable(
  'game_platforms',
  {
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    platformId: integer('platform_id')
      .notNull()
      .references(() => platforms.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.platformId] })],
);

export const gameGenres = pgTable(
  'game_genres',
  {
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    genreId: integer('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.genreId] })],
);

export const ratings = pgTable(
  'ratings',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestHash: text('guest_hash'),
    isGuest: boolean('is_guest').default(false).notNull(),
    overallScore: integer('overall_score').notNull(),
    gameplayScore: integer('gameplay_score'),
    graphicsScore: integer('graphics_score'),
    storyScore: integer('story_score'),
    replayabilityScore: integer('replayability_score'),
    multiplayerScore: integer('multiplayer_score'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('ratings_game_user_uidx')
      .on(table.gameId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    uniqueIndex('ratings_game_guest_uidx')
      .on(table.gameId, table.guestHash)
      .where(sql`${table.guestHash} IS NOT NULL`),
    index('ratings_game_idx').on(table.gameId),
    index('ratings_guest_hash_idx').on(table.guestHash),
  ],
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ratingId: integer('rating_id').references(() => ratings.id, { onDelete: 'set null' }),
    overallScore: integer('overall_score').notNull(),
    headline: text('headline').notNull(),
    body: text('body').notNull(),
    pros: jsonb('pros').$type<string[]>().default([]).notNull(),
    cons: jsonb('cons').$type<string[]>().default([]).notNull(),
    platformPlayed: text('platform_played').default(''),
    playStatus: text('play_status').default('completed'), // 'completed' | 'playing' | 'dropped'
    containsSpoilers: boolean('contains_spoilers').default(false).notNull(),
    helpfulCount: integer('helpful_count').default(0).notNull(),
    status: text('status').default('published').notNull(), // 'published' | 'removed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('reviews_game_user_uidx').on(table.gameId, table.userId),
    index('reviews_game_status_idx').on(table.gameId, table.status),
    index('reviews_created_idx').on(table.createdAt),
  ],
);

export const reviewVotes = pgTable(
  'review_votes',
  {
    id: serial('id').primaryKey(),
    reviewId: integer('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestHash: text('guest_hash'),
    isHelpful: boolean('is_helpful').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('review_votes_user_uidx')
      .on(table.reviewId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    uniqueIndex('review_votes_guest_uidx')
      .on(table.reviewId, table.guestHash)
      .where(sql`${table.guestHash} IS NOT NULL`),
  ],
);

export const reviewComments = pgTable(
  'review_comments',
  {
    id: serial('id').primaryKey(),
    reviewId: integer('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    status: text('status').default('published').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('review_comments_review_idx').on(table.reviewId)],
);

export const favourites = pgTable(
  'favourites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('favourites_user_game_uidx').on(table.userId, table.gameId)],
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    reviewId: integer('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    reporterUserId: integer('reporter_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    guestHash: text('guest_hash'),
    reason: text('reason').notNull(),
    details: text('details').default(''),
    status: text('status').default('pending').notNull(), // 'pending' | 'resolved_removed' | 'dismissed'
    resolvedBy: integer('resolved_by').references(() => users.id, { onDelete: 'set null' }),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('reports_status_idx').on(table.status)],
);

export const userBadges = pgTable(
  'user_badges',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeKey: text('badge_key').notNull(),
    badgeName: text('badge_name').notNull(),
    description: text('description').notNull(),
    awardedAt: timestamp('awarded_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_badges_user_key_uidx').on(table.userId, table.badgeKey)],
);

export const affiliateLinks = pgTable('affiliate_links', {
  id: serial('id').primaryKey(),
  gameId: integer('game_id').references(() => games.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  category: text('category').notNull(), // 'game_purchase' | 'accessory'
  partnerName: text('partner_name').notNull(),
  targetUrl: text('target_url').notNull(),
  priceDisplay: text('price_display'),
  disclosureLabel: text('disclosure_label').default('Affiliate Partner').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  clickCount: integer('click_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sponsoredListings = pgTable('sponsored_listings', {
  id: serial('id').primaryKey(),
  gameId: integer('game_id').references(() => games.id, { onDelete: 'set null' }),
  placementSlot: text('placement_slot').notNull(), // 'homepage_banner' | 'sidebar' | 'game_detail' | 'between_content'
  headline: text('headline').notNull(),
  subtitle: text('subtitle').default(''),
  ctaLabel: text('cta_label').notNull(),
  targetUrl: text('target_url').notNull(),
  sponsorName: text('sponsor_name').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  impressions: integer('impressions').default(0).notNull(),
  clicks: integer('clicks').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userActivity = pgTable(
  'user_activity',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    activityType: text('activity_type').notNull(),
    gameId: integer('game_id').references(() => games.id, { onDelete: 'set null' }),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('user_activity_user_idx').on(table.userId)],
);

export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: serial('id').primaryKey(),
    adminUserId: integer('admin_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    notes: text('notes').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('admin_audit_logs_created_idx').on(table.createdAt)],
);

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userFollows = pgTable(
  'user_follows',
  {
    id: serial('id').primaryKey(),
    followerUserId: integer('follower_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followingUserId: integer('following_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_follows_pair_uidx').on(table.followerUserId, table.followingUserId),
    index('user_follows_following_idx').on(table.followingUserId),
  ],
);

export const communityLists = pgTable(
  'community_lists',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').default('').notNull(),
    upvotesCount: integer('upvotes_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('community_lists_user_idx').on(table.userId)],
);

export const communityListItems = pgTable(
  'community_list_items',
  {
    id: serial('id').primaryKey(),
    listId: integer('list_id')
      .notNull()
      .references(() => communityLists.id, { onDelete: 'cascade' }),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    curatorNote: text('curator_note').default(''),
    position: integer('position').default(0).notNull(),
  },
  (table) => [uniqueIndex('community_list_items_uidx').on(table.listId, table.gameId)],
);

export const communityListVotes = pgTable(
  'community_list_votes',
  {
    id: serial('id').primaryKey(),
    listId: integer('list_id')
      .notNull()
      .references(() => communityLists.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestHash: text('guest_hash'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('community_list_votes_user_uidx')
      .on(table.listId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    uniqueIndex('community_list_votes_guest_uidx')
      .on(table.listId, table.guestHash)
      .where(sql`${table.guestHash} IS NOT NULL`),
  ],
);

export const gameQuestions = pgTable(
  'game_questions',
  {
    id: serial('id').primaryKey(),
    gameId: integer('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    question: text('question').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('game_questions_game_idx').on(table.gameId)],
);

export const gameAnswers = pgTable(
  'game_answers',
  {
    id: serial('id').primaryKey(),
    questionId: integer('question_id')
      .notNull()
      .references(() => gameQuestions.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    answer: text('answer').notNull(),
    helpfulCount: integer('helpful_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('game_answers_question_idx').on(table.questionId)],
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  ratings: many(ratings),
  reviews: many(reviews),
  comments: many(reviewComments),
  favourites: many(favourites),
  badges: many(userBadges),
  activities: many(userActivity),
}));

export const gamesRelations = relations(games, ({ many }) => ({
  gamePlatforms: many(gamePlatforms),
  gameGenres: many(gameGenres),
  ratings: many(ratings),
  reviews: many(reviews),
  favourites: many(favourites),
  affiliateLinks: many(affiliateLinks),
  sponsoredListings: many(sponsoredListings),
}));

export const gamePlatformsRelations = relations(gamePlatforms, ({ one }) => ({
  game: one(games, { fields: [gamePlatforms.gameId], references: [games.id] }),
  platform: one(platforms, { fields: [gamePlatforms.platformId], references: [platforms.id] }),
}));

export const gameGenresRelations = relations(gameGenres, ({ one }) => ({
  game: one(games, { fields: [gameGenres.gameId], references: [games.id] }),
  genre: one(genres, { fields: [gameGenres.genreId], references: [genres.id] }),
}));
