import { count } from 'drizzle-orm';
import { db } from './index.js';
import {
  affiliateLinks,
  gameGenres,
  gamePlatforms,
  games,
  genres,
  platforms,
  platformSettings,
  sponsoredListings,
  type StoreLink,
} from './schema.js';

let seedPromise: Promise<void> | null = null;

interface SeedGame {
  slug: string;
  title: string;
  description: string;
  coverImage: string | null;
  bannerImage: string | null;
  releaseDate: string;
  releaseYear: number;
  developer: string;
  publisher: string;
  ageRating: string;
  gameModes: string[];
  officialWebsite: string;
  storeLinks: StoreLink[];
  priceUsd: number | null;
  isFree: boolean;
  platforms: string[];
  genres: string[];
}

const PLATFORMS = [
  { slug: 'pc', name: 'PC' },
  { slug: 'playstation', name: 'PlayStation' },
  { slug: 'xbox', name: 'Xbox' },
  { slug: 'nintendo', name: 'Nintendo' },
  { slug: 'android', name: 'Android' },
  { slug: 'ios', name: 'iOS' },
  { slug: 'browser', name: 'Browser' },
];

const GENRES = [
  { slug: 'action-rpg', name: 'Action RPG' },
  { slug: 'open-world', name: 'Open World' },
  { slug: 'racing', name: 'Racing' },
  { slug: 'strategy', name: 'Strategy' },
  { slug: 'metroidvania', name: 'Metroidvania' },
  { slug: 'tactical-shooter', name: 'Tactical Shooter' },
  { slug: 'indie', name: 'Indie' },
  { slug: 'adventure', name: 'Adventure' },
  { slug: 'multiplayer', name: 'Multiplayer' },
  { slug: 'simulation', name: 'Simulation' },
  { slug: 'puzzle', name: 'Puzzle' },
  { slug: 'rpg', name: 'RPG' },
];

const SEED_GAMES: SeedGame[] = [
  {
    slug: 'grand-theft-auto-v',
    title: 'Grand Theft Auto V',
    description:
      'Set across the sprawling sun-soaked metropolis of Los Santos and surrounding Blaine County, Grand Theft Auto V weaves together the intertwined heists of three distinct protagonists alongside an expansive multiplayer sandbox.',
    coverImage: '/src/assets/images/cover_iron_frontline_1797167740509.jpg',
    bannerImage: '/src/assets/images/hero_gaming_panorama_1797167736356.jpg',
    releaseDate: '2013-09-17',
    releaseYear: 2013,
    developer: 'Rockstar North',
    publisher: 'Rockstar Games',
    ageRating: 'PEGI 18 / ESRB M',
    gameModes: ['Single-player', 'Online Multiplayer', 'Co-op Heists'],
    officialWebsite: 'https://www.rockstargames.com/gta-v',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/271590/', priceLabel: '$29.99' },
      { label: 'PlayStation Store', url: 'https://store.playstation.com/' },
      { label: 'Xbox Store', url: 'https://www.xbox.com/' },
    ],
    priceUsd: 29.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox'],
    genres: ['open-world', 'adventure', 'multiplayer'],
  },
  {
    slug: 'elden-ring',
    title: 'Elden Ring',
    description:
      'An expansive dark-fantasy action RPG crafted by Hidetaka Miyazaki and George R. R. Martin. Traverse seamless legacy dungeons, ride across the Lands Between, and forge builds against unforgiving demi-gods.',
    coverImage: '/src/assets/images/cover_crimson_valkyrie_1797167739117.jpg',
    bannerImage: '/src/assets/images/hero_gaming_panorama_1797167736356.jpg',
    releaseDate: '2022-02-25',
    releaseYear: 2022,
    developer: 'FromSoftware',
    publisher: 'Bandai Namco Entertainment',
    ageRating: 'PEGI 16 / ESRB M',
    gameModes: ['Single-player', 'Online Co-op', 'PvP Invasions'],
    officialWebsite: 'https://en.bandainamcoent.eu/elden-ring/elden-ring',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/1245620/', priceLabel: '$59.99' },
      { label: 'PlayStation Store', url: 'https://store.playstation.com/' },
      { label: 'Xbox Store', url: 'https://www.xbox.com/' },
    ],
    priceUsd: 59.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox'],
    genres: ['action-rpg', 'open-world', 'rpg'],
  },
  {
    slug: 'forza-horizon-5',
    title: 'Forza Horizon 5',
    description:
      'An open-world motorsport playground set across dynamic Mexican biomes—from volcanic calderas to coastal highways—featuring hundreds of precision-tuned vehicles and seasonal Horizon Festival events.',
    coverImage: '/src/assets/images/cover_apex_asphalt_1797167738871.jpg',
    bannerImage: '/src/assets/images/hero_gaming_panorama_1797167736356.jpg',
    releaseDate: '2021-11-09',
    releaseYear: 2021,
    developer: 'Playground Games',
    publisher: 'Xbox Game Studios',
    ageRating: 'PEGI 3 / ESRB E',
    gameModes: ['Single-player', 'Online Convoy', 'Competitive Racing'],
    officialWebsite: 'https://forza.net/horizon',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/1551360/', priceLabel: '$59.99' },
      { label: 'Xbox Store', url: 'https://www.xbox.com/' },
    ],
    priceUsd: 59.99,
    isFree: false,
    platforms: ['pc', 'xbox', 'playstation'],
    genres: ['racing', 'open-world', 'multiplayer'],
  },
  {
    slug: 'hollow-knight',
    title: 'Hollow Knight',
    description:
      'Descend into the ruined insect kingdom of Hallownest in a hand-drawn 2D action adventure. Master crisp nail combat, uncover interconnected caverns, and face relentless subterranean guardians.',
    coverImage: '/src/assets/images/cover_hollow_chronicle_1797167738796.jpg',
    bannerImage: '/src/assets/images/hero_gaming_panorama_1797167736356.jpg',
    releaseDate: '2017-02-24',
    releaseYear: 2017,
    developer: 'Team Cherry',
    publisher: 'Team Cherry',
    ageRating: 'PEGI 7 / ESRB E10+',
    gameModes: ['Single-player'],
    officialWebsite: 'https://www.hollowknight.com/',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/367520/', priceLabel: '$14.99' },
      { label: 'Nintendo eShop', url: 'https://www.nintendo.com/' },
    ],
    priceUsd: 14.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox', 'nintendo'],
    genres: ['metroidvania', 'indie', 'adventure'],
  },
  {
    slug: 'stellaris',
    title: 'Stellaris',
    description:
      'Chart unknown star systems, manage galactic diplomacy, and command interstellar fleets in a sprawling sci-fi grand strategy simulation built around emergent empire storytelling.',
    coverImage: '/src/assets/images/cover_orbital_horizon_1797167738856.jpg',
    bannerImage: '/src/assets/images/hero_gaming_panorama_1797167736356.jpg',
    releaseDate: '2016-05-09',
    releaseYear: 2016,
    developer: 'Paradox Development Studio',
    publisher: 'Paradox Interactive',
    ageRating: 'PEGI 7 / ESRB E10+',
    gameModes: ['Single-player', 'Cross-platform Multiplayer'],
    officialWebsite: 'https://www.paradoxinteractive.com/games/stellaris',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/281990/', priceLabel: '$39.99' },
    ],
    priceUsd: 39.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox'],
    genres: ['strategy', 'simulation', 'multiplayer'],
  },
  {
    slug: 'counter-strike-2',
    title: 'Counter-Strike 2',
    description:
      'The competitive 5v5 tactical shooter benchmark powered by sub-tick responsiveness, volumetric smoke physics, and rebuilt classic bomb-defusal arenas.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2023-09-27',
    releaseYear: 2023,
    developer: 'Valve',
    publisher: 'Valve',
    ageRating: 'PEGI 18 / ESRB M',
    gameModes: ['Competitive 5v5', 'Premier', 'Casual Multiplayer'],
    officialWebsite: 'https://www.counter-strike.net/',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/730/', priceLabel: 'Free' },
    ],
    priceUsd: 0,
    isFree: true,
    platforms: ['pc'],
    genres: ['tactical-shooter', 'multiplayer'],
  },
  {
    slug: 'genshin-impact',
    title: 'Genshin Impact',
    description:
      'Explore the seven elemental nations of Teyvat across console, PC, and mobile with cross-save progression, elemental party combat, and regular seasonal region expansions.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2020-09-28',
    releaseYear: 2020,
    developer: 'HoYoverse',
    publisher: 'HoYoverse',
    ageRating: 'PEGI 12 / ESRB T',
    gameModes: ['Single-player', '4-Player Co-op'],
    officialWebsite: 'https://genshin.hoyoverse.com/',
    storeLinks: [
      { label: 'Official Launcher', url: 'https://genshin.hoyoverse.com/', priceLabel: 'Free' },
      { label: 'Google Play', url: 'https://play.google.com/' },
      { label: 'App Store', url: 'https://apps.apple.com/' },
    ],
    priceUsd: 0,
    isFree: true,
    platforms: ['pc', 'playstation', 'xbox', 'android', 'ios'],
    genres: ['action-rpg', 'open-world', 'adventure'],
  },
  {
    slug: 'baldurs-gate-3',
    title: "Baldur's Gate 3",
    description:
      'Gather a party and venture through the Forgotten Realms in a reactive, turn-based tactical RPG driven by Dungeons & Dragons 5th Edition rules, branching consequences, and deep co-op freedom.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2023-08-03',
    releaseYear: 2023,
    developer: 'Larian Studios',
    publisher: 'Larian Studios',
    ageRating: 'PEGI 18 / ESRB M',
    gameModes: ['Single-player', 'Online Co-op', 'Split-Screen Co-op'],
    officialWebsite: 'https://baldursgate3.game/',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/1086940/', priceLabel: '$59.99' },
      { label: 'PlayStation Store', url: 'https://store.playstation.com/' },
      { label: 'Xbox Store', url: 'https://www.xbox.com/' },
    ],
    priceUsd: 59.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox'],
    genres: ['rpg', 'strategy', 'adventure'],
  },
  {
    slug: 'the-legend-of-zelda-tears-of-the-kingdom',
    title: 'The Legend of Zelda: Tears of the Kingdom',
    description:
      'Ascend to the sky islands and descend into the lightless Depths of Hyrule with physics-driven Ultrahand engineering and open-ended puzzle shrines.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2023-05-12',
    releaseYear: 2023,
    developer: 'Nintendo EPD',
    publisher: 'Nintendo',
    ageRating: 'PEGI 12 / ESRB E10+',
    gameModes: ['Single-player'],
    officialWebsite: 'https://www.nintendo.com/',
    storeLinks: [
      { label: 'Nintendo eShop', url: 'https://www.nintendo.com/', priceLabel: '$69.99' },
    ],
    priceUsd: 69.99,
    isFree: false,
    platforms: ['nintendo'],
    genres: ['adventure', 'open-world', 'puzzle'],
  },
  {
    slug: 'stardew-valley',
    title: 'Stardew Valley',
    description:
      'Restore an overgrown family homestead in Pelican Town—cultivate crops, forage seasonal caves, build relationships, and share co-op farm life across desktop and mobile.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2016-02-26',
    releaseYear: 2016,
    developer: 'ConcernedApe',
    publisher: 'ConcernedApe',
    ageRating: 'PEGI 7 / ESRB E10+',
    gameModes: ['Single-player', 'Online Co-op'],
    officialWebsite: 'https://www.stardewvalley.net/',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/413150/', priceLabel: '$14.99' },
      { label: 'Google Play', url: 'https://play.google.com/', priceLabel: '$4.99' },
      { label: 'App Store', url: 'https://apps.apple.com/', priceLabel: '$4.99' },
    ],
    priceUsd: 14.99,
    isFree: false,
    platforms: ['pc', 'playstation', 'xbox', 'nintendo', 'android', 'ios'],
    genres: ['simulation', 'indie', 'rpg'],
  },
  {
    slug: 'geoguessr',
    title: 'GeoGuessr',
    description:
      'Drop onto street-level panoramas anywhere on Earth and deduce your coordinates from road markings, vegetation, architecture, and language cues directly in your browser or mobile app.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2013-05-09',
    releaseYear: 2013,
    developer: 'GeoGuessr AB',
    publisher: 'GeoGuessr AB',
    ageRating: 'PEGI 3 / ESRB E',
    gameModes: ['Single-player', 'Duels', 'Battle Royale'],
    officialWebsite: 'https://www.geoguessr.com/',
    storeLinks: [
      { label: 'Play in Browser', url: 'https://www.geoguessr.com/', priceLabel: 'Free / Subscription' },
    ],
    priceUsd: 0,
    isFree: true,
    platforms: ['browser', 'android', 'ios'],
    genres: ['puzzle', 'multiplayer'],
  },
  {
    slug: 'hades-ii',
    title: 'Hades II',
    description:
      'Step into the sandals of Melinoe, Princess of the Underworld, wielding dark sorcery and Olympic boons in Supergiant Games’ fast-paced mythological roguelike sequel.',
    coverImage: null,
    bannerImage: null,
    releaseDate: '2024-05-06',
    releaseYear: 2024,
    developer: 'Supergiant Games',
    publisher: 'Supergiant Games',
    ageRating: 'PEGI 12 / ESRB T',
    gameModes: ['Single-player'],
    officialWebsite: 'https://www.supergiantgames.com/games/hades-ii/',
    storeLinks: [
      { label: 'Steam', url: 'https://store.steampowered.com/app/1145350/', priceLabel: '$29.99' },
    ],
    priceUsd: 29.99,
    isFree: false,
    platforms: ['pc'],
    genres: ['action-rpg', 'indie'],
  },
];

async function runSeed() {
  const [{ value: gameCount }] = await db.select({ value: count() }).from(games);
  if (gameCount > 0) {
    return;
  }

  for (const p of PLATFORMS) {
    await db.insert(platforms).values(p).onConflictDoNothing();
  }
  for (const g of GENRES) {
    await db.insert(genres).values(g).onConflictDoNothing();
  }

  const allPlatforms = await db.select().from(platforms);
  const allGenres = await db.select().from(genres);
  const platformMap = new Map(allPlatforms.map((p) => [p.slug, p.id]));
  const genreMap = new Map(allGenres.map((g) => [g.slug, g.id]));

  for (const item of SEED_GAMES) {
    const [inserted] = await db
      .insert(games)
      .values({
        slug: item.slug,
        title: item.title,
        description: item.description,
        coverImage: item.coverImage,
        bannerImage: item.bannerImage,
        screenshots: item.bannerImage ? [item.bannerImage] : [],
        releaseDate: item.releaseDate,
        releaseYear: item.releaseYear,
        developer: item.developer,
        publisher: item.publisher,
        ageRating: item.ageRating,
        gameModes: item.gameModes,
        officialWebsite: item.officialWebsite,
        storeLinks: item.storeLinks,
        priceUsd: item.priceUsd,
        isFree: item.isFree,
        externalSource: 'curated_reference',
        isDemoData: true,
        // Strictly 0 until actual visitors or registered users rate/review
        communityRating: 0,
        totalRatings: 0,
        totalReviews: 0,
        avgGameplay: 0,
        avgGraphics: 0,
        avgStory: 0,
        avgReplayability: 0,
        avgMultiplayer: 0,
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) continue;

    for (const pSlug of item.platforms) {
      const pid = platformMap.get(pSlug);
      if (pid) {
        await db.insert(gamePlatforms).values({ gameId: inserted.id, platformId: pid }).onConflictDoNothing();
      }
    }
    for (const gSlug of item.genres) {
      const gid = genreMap.get(gSlug);
      if (gid) {
        await db.insert(gameGenres).values({ gameId: inserted.id, genreId: gid }).onConflictDoNothing();
      }
    }
  }

  // Default ad placements configuration (non-intrusive, never blocking rating/review flows)
  await db
    .insert(platformSettings)
    .values({
      key: 'monetization_config',
      value: {
        adsEnabled: true,
        adsensePublisherId: '',
        placements: {
          homepage_banner: true,
          sidebar: true,
          game_detail: true,
          between_content: true,
        },
        brandName: process.env.BRAND_NAME || 'GameLedger',
      },
    })
    .onConflictDoNothing();

  // Sample clearly labelled monetization placements (marked for admin management)
  await db
    .insert(sponsoredListings)
    .values([
      {
        placementSlot: 'homepage_banner',
        headline: 'Featured Partner Placement: High-Refresh OLED Gaming Monitors',
        subtitle:
          'Configurable sponsorship slot for hardware partners and upcoming game launches. Clearly disclosed and independent of community scores.',
        ctaLabel: 'Configure in Admin',
        targetUrl: '/admin',
        sponsorName: 'Sponsor Slot (Demo Config)',
        isActive: false,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(affiliateLinks)
    .values([
      {
        title: 'DualSense Wireless Controller',
        category: 'accessory',
        partnerName: 'Configurable Affiliate Slot',
        targetUrl: 'https://www.playstation.com/en-us/accessories/dualsense-wireless-controller/',
        priceDisplay: '$69.99',
        disclosureLabel: 'Affiliate Partner (Demo Slot)',
        isActive: false,
      },
    ])
    .onConflictDoNothing();
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
