export interface TaxonomyTag {
  slug: string;
  name: string;
}

export interface StoreLink {
  label: string;
  url: string;
  priceLabel?: string;
}

export interface GameItem {
  id: number;
  slug: string;
  title: string;
  description: string;
  coverImage: string | null;
  bannerImage: string | null;
  screenshots: string[];
  releaseDate: string;
  releaseYear: number;
  developer: string;
  publisher: string;
  ageRating: string;
  gameModes: string[];
  officialWebsite: string | null;
  storeLinks: StoreLink[];
  priceUsd: number | null;
  isFree: boolean;
  externalSource: string;
  isDemoData: boolean;
  communityRating: number;
  totalRatings: number;
  totalReviews: number;
  avgGameplay: number;
  avgGraphics: number;
  avgStory: number;
  avgReplayability: number;
  avgMultiplayer: number;
  viewCount: number;
  platforms: TaxonomyTag[];
  genres: TaxonomyTag[];
}

export interface RatingRecord {
  id: number;
  gameId: number;
  userId: number | null;
  isGuest: boolean;
  overallScore: number;
  gameplayScore: number | null;
  graphicsScore: number | null;
  storyScore: number | null;
  replayabilityScore: number | null;
  multiplayerScore: number | null;
  updatedAt: string;
}

export interface ReviewCommentItem {
  id: number;
  reviewId: number;
  body: string;
  createdAt: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string | null;
}

export interface ReviewItem {
  id: number;
  gameId: number;
  userId: number;
  overallScore: number;
  headline: string;
  body: string;
  pros: string[];
  cons: string[];
  platformPlayed?: string | null;
  playStatus?: string | null;
  containsSpoilers?: boolean;
  helpfulCount: number;
  createdAt: string;
  updatedAt: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string | null;
  comments: ReviewCommentItem[];
  hasVotedHelpful: boolean;
  isOwner: boolean;
}

export interface LatestReviewSummary {
  id: number;
  headline: string;
  body: string;
  overallScore: number;
  helpfulCount: number;
  platformPlayed?: string | null;
  playStatus?: string | null;
  containsSpoilers?: boolean;
  createdAt: string;
  gameId: number;
  gameSlug: string;
  gameTitle: string;
  gameCover: string | null;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface CommunityListSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  upvotesCount: number;
  createdAt: string;
  curatorUsername: string;
  curatorDisplayName: string;
  itemCount: number;
  hasVoted?: boolean;
}

export interface GameQuestionItem {
  id: number;
  question: string;
  createdAt: string;
  authorUsername: string;
  authorDisplayName: string;
  answers: {
    id: number;
    questionId: number;
    answer: string;
    helpfulCount: number;
    createdAt: string;
    authorUsername: string;
    authorDisplayName: string;
  }[];
}

export interface TopContributor {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  reviewCount: number;
  helpfulTotal: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  favouritePlatforms: string[];
  favouriteGenres: string[];
  isPublicProfile: boolean;
  role: string;
  isSuspended: boolean;
  emailVerified: boolean;
}

export interface UserBadge {
  id: number;
  badgeKey: string;
  badgeName: string;
  description: string;
  awardedAt: string;
}

export interface SponsoredListing {
  id: number;
  gameId: number | null;
  placementSlot: string;
  headline: string;
  subtitle: string | null;
  ctaLabel: string;
  targetUrl: string;
  sponsorName: string;
  isActive: boolean;
  impressions: number;
  clicks: number;
}

export interface AffiliateLink {
  id: number;
  gameId: number | null;
  title: string;
  category: string;
  partnerName: string;
  targetUrl: string;
  priceDisplay: string | null;
  disclosureLabel: string;
  isActive: boolean;
  clickCount: number;
}

export interface PublicConfig {
  brandName: string;
  monetization: {
    adsEnabled: boolean;
    adsensePublisherId: string;
    placements: Record<string, boolean>;
    brandName: string;
  };
  sponsoredListings: SponsoredListing[];
  affiliateLinks: AffiliateLink[];
  platforms: TaxonomyTag[];
  genres: TaxonomyTag[];
  externalApiStatus: {
    rawgConfigured: boolean;
    igdbConfigured: boolean;
    mode: string;
  };
}
