# Kaizen — Manga Reader & Anime Streaming

Kaizen is a React Native (Expo) app that aggregates streaming sources and a self-hosted catalog (Supabase + CDN). This repository contains the Expo app, server scripts, and docs to run and extend the project.

Quick links:
- docs/: operational guides (CDN, auth, content adding)
- app/: Expo Router screens and UI
- lib/: small platform-agnostic helpers (Supabase client, catalog helpers)
- components/: shared UI components
- scripts/: CLI utilities used by maintainers

## Minimal quickstart

1. Copy .env.example -> .env and fill values (Supabase + CDN).
2. Install dependencies: npm install
3. Start Expo: npm run start (or npx expo start)
4. To run on device/emulator: npm run android or npm run ios

Environment variables (see .env.example):
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY (server scripts only)
- EXPO_PUBLIC_CDN_URL

## Development notes

- Code is TypeScript; run the editor's TS server for intellisense.
- UI routes are under app/ using Expo Router conventions.
- Server-side utilities (scripts/) require SUPABASE_SERVICE_ROLE_KEY and should be run from a secure environment.

Important commands (package.json):
- npm run start — start expo
- npm run android / npm run ios — run on device
- npm run lint — run linter
- npm test — run tests

## What was cleaned (moderate cleanup)
- Removed ephemeral files and logs (.expo, expo-*.pid, expo-start*.log, .claude)
- Removed tracked node_modules (repo now ignores node_modules)
- Removed admin/ (static admin UI and server scripts), scripts/ (maintenance CLI tools), and ad-related files (components/AdBanner.tsx, lib/adsService.ts)
- Removed docs/ADS_SETUP.md (ads setup) — remaining docs cover CDN, auth, and content workflows
- Added .gitignore entries and a .env.example

If anything important was removed accidentally, run: git checkout -- <path>

## Contributing
- See CONTRIBUTING.md for contribution rules and development workflow.
- Use docs/ for how to add catalog content, CDN setup, and auth configuration.

## Where to start hacking
- app/(tabs)/explore.tsx — home/explore flow
- app/catalog-details.tsx & lib/catalogApi.ts — catalog and CDN integration
- lib/supabase.ts — Supabase client bootstrap

---

If any further removals are desired (admin/, ads code, scripts), state which areas and the cleanup level (moderate/aggressive) and they will be pruned next.

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
