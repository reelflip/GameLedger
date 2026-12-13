import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { gameGenres, gamePlatforms, games, genres, platforms } from '../db/schema.js';

export interface ExternalGameCandidate {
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
}

let igdbTokenCache: { token: string; expiresAt: number } | null = null;

export function getExternalApiStatus() {
  const hasRawg = Boolean(process.env['RAWG_API_KEY']?.trim());
  const hasIgdb = Boolean(
    process.env['IGDB_CLIENT_ID']?.trim() && process.env['IGDB_CLIENT_SECRET']?.trim(),
  );
  return {
    rawgConfigured: hasRawg,
    igdbConfigured: hasIgdb,
    mode: hasIgdb ? 'igdb_live' : hasRawg ? 'rawg_live' : 'curated_fallback',
  };
}

async function getIgdbAccessToken(): Promise<string | null> {
  const clientId = process.env['IGDB_CLIENT_ID']?.trim();
  const clientSecret = process.env['IGDB_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) return null;

  if (igdbTokenCache && Date.now() < igdbTokenCache.expiresAt - 60000) {
    return igdbTokenCache.token;
  }

  const res = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}&grant_type=client_credentials`,
    { method: 'POST' },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  igdbTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

export async function searchExternalCatalogue(query: string): Promise<{
  mode: string;
  results: ExternalGameCandidate[];
}> {
  const status = getExternalApiStatus();
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { mode: status.mode, results: [] };
  }

  // Prefer IGDB when configured
  if (status.igdbConfigured) {
    try {
      const token = await getIgdbAccessToken();
      const clientId = process.env['IGDB_CLIENT_ID']!.trim();
      if (token) {
        const body = `search "${cleanQuery.replace(/"/g, '')}"; fields name,slug,summary,first_release_date,platforms.name,genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,url; limit 10;`;
        const resp = await fetch('https://api.igdb.com/v4/games', {
          method: 'POST',
          headers: {
            'Client-ID': clientId,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'text/plain',
          },
          body,
        });
        if (resp.ok) {
          const rows = (await resp.json()) as Array<{
            id: number;
            name: string;
            slug: string;
            summary?: string;
            first_release_date?: number;
            platforms?: { name: string }[];
            genres?: { name: string }[];
            involved_companies?: {
              developer?: boolean;
              publisher?: boolean;
              company?: { name: string };
            }[];
            url?: string;
          }>;
          return {
            mode: 'igdb_live',
            results: rows.map((r) => {
              const dt = r.first_release_date
                ? new Date(r.first_release_date * 1000)
                : new Date();
              const dev =
                r.involved_companies?.find((c) => c.developer)?.company?.name || 'Independent';
              const pub =
                r.involved_companies?.find((c) => c.publisher)?.company?.name || dev;
              return {
                externalId: String(r.id),
                source: 'igdb' as const,
                slug: r.slug,
                title: r.name,
                description: r.summary || `${r.name} metadata synced from IGDB.`,
                releaseDate: dt.toISOString().slice(0, 10),
                releaseYear: dt.getUTCFullYear(),
                developer: dev,
                publisher: pub,
                platforms: (r.platforms || []).map((p) => p.name),
                genres: (r.genres || []).map((g) => g.name),
                officialWebsite: r.url || '',
              };
            }),
          };
        }
      }
    } catch (err) {
      console.error('IGDB search error:', err);
    }
  }

  // Fallback to RAWG when configured
  if (status.rawgConfigured) {
    try {
      const apiKey = process.env['RAWG_API_KEY']!.trim();
      const resp = await fetch(
        `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${encodeURIComponent(cleanQuery)}&page_size=10`,
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          results?: Array<{
            id: number;
            slug: string;
            name: string;
            released?: string;
            platforms?: Array<{ platform?: { name: string } }>;
            genres?: Array<{ name: string }>;
          }>;
        };
        return {
          mode: 'rawg_live',
          results: (data.results || []).map((r) => {
            const rel = r.released || '2024-01-01';
            return {
              externalId: String(r.id),
              source: 'rawg' as const,
              slug: r.slug,
              title: r.name,
              description: `${r.name} metadata imported from RAWG catalogue.`,
              releaseDate: rel,
              releaseYear: Number(rel.slice(0, 4)) || 2024,
              developer: 'Verified Studio',
              publisher: 'Verified Publisher',
              platforms: (r.platforms || [])
                .map((p) => p.platform?.name || '')
                .filter(Boolean),
              genres: (r.genres || []).map((g) => g.name),
              officialWebsite: '',
            };
          }),
        };
      }
    } catch (err) {
      console.error('RAWG search error:', err);
    }
  }

  return { mode: 'curated_fallback', results: [] };
}

function normalizePlatformSlug(name: string): string {
  const low = name.toLowerCase();
  if (low.includes('pc') || low.includes('windows') || low.includes('linux') || low.includes('mac'))
    return 'pc';
  if (low.includes('playstation') || low.includes('ps4') || low.includes('ps5'))
    return 'playstation';
  if (low.includes('xbox')) return 'xbox';
  if (low.includes('nintendo') || low.includes('switch')) return 'nintendo';
  if (low.includes('android')) return 'android';
  if (low.includes('ios') || low.includes('iphone')) return 'ios';
  if (low.includes('web') || low.includes('browser')) return 'browser';
  return 'pc';
}

export async function cacheExternalGameInDb(candidate: ExternalGameCandidate) {
  const cleanSlug = candidate.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const existing = await db
    .select()
    .from(games)
    .where(eq(games.slug, cleanSlug))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const [created] = await db
    .insert(games)
    .values({
      slug: cleanSlug,
      title: candidate.title,
      description: candidate.description,
      releaseDate: candidate.releaseDate,
      releaseYear: candidate.releaseYear,
      developer: candidate.developer,
      publisher: candidate.publisher,
      officialWebsite: candidate.officialWebsite || null,
      externalSource: candidate.source,
      externalId: candidate.externalId,
      externalCachedAt: new Date(),
      isDemoData: false,
    })
    .returning();

  const allPlatforms = await db.select().from(platforms);
  const platformBySlug = new Map(allPlatforms.map((p) => [p.slug, p.id]));
  const mappedPlatformSlugs = Array.from(
    new Set(candidate.platforms.map(normalizePlatformSlug)),
  );
  for (const pSlug of mappedPlatformSlugs.length ? mappedPlatformSlugs : ['pc']) {
    const pid = platformBySlug.get(pSlug);
    if (pid) {
      await db
        .insert(gamePlatforms)
        .values({ gameId: created.id, platformId: pid })
        .onConflictDoNothing();
    }
  }

  for (const gName of candidate.genres.slice(0, 3)) {
    const gSlug = gName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!gSlug) continue;
    await db.insert(genres).values({ slug: gSlug, name: gName }).onConflictDoNothing();
    const [gRow] = await db.select().from(genres).where(eq(genres.slug, gSlug)).limit(1);
    if (gRow) {
      await db
        .insert(gameGenres)
        .values({ gameId: created.id, genreId: gRow.id })
        .onConflictDoNothing();
    }
  }

  return created;
}
