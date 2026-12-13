# GameLedger – Community Video Game Review Platform

A community-driven video game discovery, rating, and review platform built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, PostgreSQL, and Firebase Authentication.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, dynamic SEO metadata (`og:*`, `twitter:*`, canonical URLs, JSON-LD `VideoGame` & `WebSite` schema).
- **Backend**: Express server (`server.ts`, plus `api/index.ts` serverless entrypoint for Vercel) exposing REST endpoints under `/api/*`, `/sitemap.xml`, and `/robots.txt`.
- **Database**: PostgreSQL managed via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`).
- **Authentication**: Firebase Authentication (Google Sign-In + Email/Password, verification, and password reset) verified server-side via `firebase-admin`.

## Deploying to Vercel

1. **Provision a Free PostgreSQL Database** (e.g., **Neon** or **Supabase** free tier).
2. **Add Environment Variables in Vercel Project Settings**:
   - `SQL_HOST` — your PostgreSQL host (e.g. `ep-xxx.aws.neon.tech` or `db.xxx.supabase.co`)
   - `SQL_PORT` — `5432` (or your pooler port)
   - `SQL_USER` — database username
   - `SQL_PASSWORD` — database password
   - `SQL_DB_NAME` — database name (e.g. `neondb` or `postgres`)
   - `SQL_SSL` — `true`
   - `GUEST_SIGNING_SECRET` — a long random string (32+ chars) for signing/hashing guest sessions
   - `INITIAL_ADMIN_EMAIL` — your email address for initial Admin Console access
   - `BRAND_NAME` & `VITE_BRAND_NAME` — platform brand name (defaults to `GameLedger`)
   - Optional: `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`, `RAWG_API_KEY`, `VITE_GA4_MEASUREMENT_ID`
3. **Push the PostgreSQL Schema**:
   Run `npx drizzle-kit push --config=src/db/drizzle.config.ts --force` locally with `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD` pointing to your database.
4. **Authorize Your Vercel Domain in Firebase Auth**:
   In the Firebase Console → **Authentication → Settings → Authorized domains**, add your `*.vercel.app` (and custom) domain so Google Sign-In works in production.
5. **Deploy**:
   Push to GitHub and import into Vercel (or run `vercel --prod`). `vercel.json` routes `/api/*`, `/sitemap.xml`, and `/robots.txt` to `api/index.ts` and serves the built SPA from `dist/`.
