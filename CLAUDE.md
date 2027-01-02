# Strae

An iPhone-first travel app for people aged roughly 16 to 30. Users swipe a feed of travel clips and like what they want to do, and an AI agent turns the likes into a day-by-day itinerary, alone or with friends.

Many screens are built and run on an iPhone: sign-up, Home and the globe, Reels, Trips, a trip and its chat, Search and Post a clip. The database is in the real Supabase project, with cities and places filled in. Clips are still samples, posting a clip works on a private copy but waits for phone codes in the real project, and there is no feed ranking, trip planner or booking link yet. `docs/now.md` says how far each piece is, so check that something exists before you build on it. If a request needs a piece that isn't there, say so and ask. Don't build the missing piece, or a fake version of it, on your own. A yes to one piece covers only that piece.

**Like** is the one action that feeds the itinerary. No separate "save" or "bookmark" has been decided, so if someone asks for one, ask whether they mean like.

Three co-founders each use their own Claude Code. This file keeps them in step. Expo's own rules are in the next line's file, and they apply too:

@AGENTS.md

## Each session

**Start:** pull the latest `main`. If there are uncommitted changes, leave them alone and say so first. Read `docs/now.md` to see what the others are doing. Open these only when the task needs them:

- `DESIGN.md`: always, before any screen work
- `docs/phase-1.md`: who builds what, and what each piece needs first. Read your piece before starting it
- `docs/prd.md`: what is in scope and how it should behave. Read sections 3 to 5 before adding a feature
- `docs/decisions.md`: before changing how something is built
- `docs/product.md`: who the app is for and what is still open

The screens themselves are drawn in the mock, which sits in our shared Drive and not in this repo. If you need a screen you can't see, ask for it and don't invent it. If you can't tell whether something users would notice is in scope, ask.

**End:** in the same pull request as the work, update your person's section of `docs/now.md` if their work moved on, and add any new decision to `docs/decisions.md`.

The PRD is the source of truth and wins over the other docs here. Its working copy is `docs/prd.md`. Whenever a decision changes a screen or how the app behaves, put it in the PRD in the same pull request. A major PRD edit needs a second co-founder's go-ahead. Majority vote settles disagreements.

## Stack

In use:
- Expo (React Native) with expo-router. TypeScript everywhere, with no Python backend
- expo-dev-client and Mapbox (`@rnmapbox/maps`), in the build that runs on Ishar's iPhone. Mapbox draws maps and is never a source of hours
- `@shopify/react-native-skia`, which draws the globe in `src/components/globe/`. Use that globe; never make a second one. It runs on Ishar's iPhone, and needs a build made on or after 26 December's globe build
- Supabase: Postgres with PostGIS and pgvector, sign-in, storage and realtime, in the real project. The app connects with `@supabase/supabase-js` in `src/lib/supabase.ts`. Import that; never make a second connection. It keeps people signed in when the app closes
- expo-file-system, which Expo already builds in: the copy of a trip kept for offline (`src/components/trip/saved-trip.ts`)
- expo-secure-store, expo-apple-authentication and expo-web-browser, for sign-in. Used on the sign-up screens. Google and email sign-in work on an iPhone; Apple has not been tried
- The rest of Phase 1's native packages, all in the iPhone build. Reels and Post a clip use expo-video, expo-image-picker and expo-media-library; check before assuming the others are in use. Their permission messages are in `app.json`; keep them true to the PRD:
  - expo-video: the one player for every clip
  - expo-image-picker (system picker) and expo-media-library (photo import, choosing clips to post, saving story cards)
  - expo-location: only while the app is open. No background location
  - expo-notifications and expo-contacts (Find friends only)
  - react-native-view-shot and react-native-share, for story cards. Don't add react-native-share's config plugin: it needs a package we don't have, and `app.json` already has the Instagram entry
- Places: our own table, built from Foursquare and Overture open data. It has no opening hours or prices yet. No Google Places API

Built, but not switched on in the real project:
- Mux: hosts user uploads and clips we hold a license for. Never Instagram video. The steps to switch it on are in `supabase/README.md`

Chosen, but not built yet, apart from what the shorts builder already uses:
- Viator and GetYourGuide: booking links, which open the partner's page. Ranking and the trip agent never see them
- Gemini Flash-Lite: tags clips, and copies hours and ticket prices off venues' own websites. The shorts builder uses it to check footage
- Claude Sonnet: picks and explains itinerary stops. The shorts builder uses it to write scripts. Our own code checks hours, travel time and budget
- Opening hours: from OpenStreetMap, in its own table, then venues' own websites
- Feed ranking: embeddings (AI similarity scores) from day one, made with Gemini Embedding 2 at 768 values
- OSRM: works out walking and driving times in a job of our own. The app never calls it

Clips come mainly from Strae shorts, made by our own automated builder (PRD section 11) and approved by a person, then from uploads by users and signed creators. Nothing comes from Instagram in Phase 1, and nobody makes a short by hand.

## Repo map

| Folder | What is in it | Usual owner |
|---|---|---|
| `src/app/` | Screens only. Every file here becomes a route | Ishar |
| `src/components/`, `src/hooks/`, `src/constants/` | Reusable screen parts, hooks and theme values | Ishar |
| `src/lib/` | Code that talks to Supabase and other services | Shared |
| `modules/` | Our own native code in Swift. A change here needs a new build | Shared |
| `assets/` | Images and fonts | Ishar |
| `supabase/` | `migrations/` for database changes, `functions/` for backend code and the trip agent | Shared |
| `pipeline/` | The Strae shorts builder, getting clips in, tagging, taste scoring, place import, opening hours | Ishaan |
| `site/` | The website: upload terms, copyright, safety pages and removal forms | Alex |
| `docs/` | Decisions, current work, product notes | Shared |

Ishar does frontend and design. Ishaan does the shorts builder, clips and AI. Ishar, Ishaan and Alex all build the backend. If you don't know which of them you are working with, check `git config user.name`, then ask.

Work in any folder the task needs. If you change one that someone else usually works in, name that person in the pull request and say what changed.

## Commands that work today

```sh
npm install          # after pulling, if package.json changed
npx expo start       # start the dev server, then open Strae's development build. Expo Go can't run this app
npm run ios          # open it in the iPhone simulator. Needs Xcode
npm run typecheck
npm run lint
npm test                 # the photo import against made-up photo libraries, and the reveal
npm run db -- start      # a private copy of the database, with sample people. Needs Docker
npm run db -- db reset   # rebuild that copy after pulling a new migration
npm run db -- test db    # the database tests, against that copy
npm run db:types         # after changing a table
```

`pipeline/` and `site/` have their own packages and commands, listed in the `README.md` of each.

`supabase/README.md` explains the private copy.

## Hard rules

If a request would break one of these, stop and say which.

1. Feed ranking and the trip agent never see commission, revenue or creator earnings.
2. No scraping. Never download or re-host a clip without its creator's license. One exception: `pipeline/hours/` may read opening hours and ticket prices from venues' own websites, within the limits in PRD rule 6.
3. Refresh Instagram video links when needed. Never store the video file or its link.
4. Every clip has a license or opt-in record.
5. The trip agent only uses places from our database. No plan is shown until our code has validated it.
6. Names, emails, phone numbers and home addresses never go to an AI model.
7. Every Supabase table has row-level security, which controls who can read or change each row.
8. Under-18 accounts see no nightlife and no booking links, and cannot post publicly. The one exception is a bar's or club's name, time and pin inside their own group's trip (PRD section 6.3). Phase 1 has booking links for people 18 or older (PRD section 6.10).
9. No secrets in the repo. Keys go in `.env`. Anything named `EXPO_PUBLIC_` ships inside the app, so anyone can read it.
10. Data from Meta's API is never sold.

The repo and its history are public. Keep out revenue plans, competitor notes, creator names and personal contact details, including in commits and pull requests.

## What needs a yes

Ask your person first, and say what could go wrong and whether it can be undone, before you:

- spend money or create an account
- run a migration that deletes or rewrites data in the real database
- add a package with native code, or an Expo upgrade, because all three of us then need a new development build
- discard someone else's unmerged work

Everything else, do it and say so afterwards. That includes adding free packages, running migrations that only add things, deleting files, pushing your branch and merging your own pull request.

## How we work

1. Branch from `main`, named like `ishar/swipe-feed`. Never push straight to `main`.
2. Commit in small steps. Messages are short and start with a verb: "Add swipe feed".
3. Open a pull request and read your own diff.
4. When the GitHub checks (type check and lint) are green and the list under "Before you say done" is finished, squash and merge.

**Data shapes:** `src/lib/database-types.ts` is generated from the tables, so never edit it by hand. Whoever changes a table regenerates it in the same pull request. Shapes that are not tables, such as an itinerary, go in one shared file in `src/lib/`. Never edit a merged migration; add a new one.

**Tests:** the photo import has some, in `src/lib/photo-import/`; run them when you change homes, trips or miles. The reveal has some too, in `src/components/reveal/`. Write them alongside these two when they are built. Other code does not need tests yet.
- The itinerary validator rejects closed venues, impossible travel times, blown budgets and places not in our database.
- Commission, revenue and creator earnings cannot reach feed ranking or the trip agent.

**Style:** keep TypeScript strict. No `any` or `@ts-ignore` without a comment saying why. File names are lowercase with dashes: `themed-text.tsx`. Comments explain why, not what. A file with tricky logic opens with a line or two on what it does.

## Before you say done

1. Type check, lint and any tests pass.
2. For screen changes, open the app in the iPhone simulator and look at a screenshot.
3. Read the diff for secrets, leftover code and broken hard rules.
4. Say what you checked, what you could not check, and what to try on a phone.

If you could not run something, call it untested, not done, in both the pull request and your message. You may still merge it.

## Never

- Say something works without running it.
- Add features or tidy unrelated code nobody asked for.
- Leave fake data or placeholder buttons in the app without saying so.
- Hide an error or weaken a test to make a check pass.
- Keep retrying a failed fix. After two tries, stop and explain the problem.
- Add a second way to do something the repo already does.

## Talking to us

Our experience is mostly Claude Code plus some Python. Use plain words, and explain a technical term briefly the first time.

- **After normal work:** a few sentences on what changed, what to try and what is unfinished. Add at most one sentence on how it works or why, and only if it is worth learning.
- **When we need to choose:** one question at a time, with two to four options and the one you recommend.

## Shared and personal files

Anything that affects the code goes here. Your name, role, how much explanation you like and anything specific to your Mac go in `CLAUDE.local.md`, which git ignores. If the two disagree, this file wins: a personal file can make Claude more careful, never less.

`.claude/settings.json` lets Claude run routine commands without a pop-up, and blocks reading `.env`, force pushing and pushing straight to `main`. Never work around a block. Your own permission choices go in `.claude/settings.local.json`, which git also ignores.
