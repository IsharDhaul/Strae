# Phase 1 plan

**Last updated:** December 24, 2026

Phase 1 is every screen in the mock, working on an iPhone with real data behind it. This file splits that work between Ishar, Alex and Ishaan so each of us can run several git worktrees at once, with our Claudes, without waiting on each other.

- **What to build** is in [the PRD](prd.md), sections 4 to 7. **How it looks** is in [`DESIGN.md`](../DESIGN.md) and the mock. This file only says who builds what, in what order, and what each piece needs first.
- Screen numbers such as 4.10 are page numbers in the mock's PDFs. `R` numbers are PRD requirements.
- Work starts when [Phase 0](phase-0.md) is done. There is no outside deadline.
- This plan replaces the first draft in pull request #5, which was written before the redesign.

## How big this is

About 40 pieces of work. The earlier four-week scope was already tight, and this is larger, because Phase 1 now covers the whole mock. So the work is grouped into three milestones, each of which is a usable app by itself. If we fall behind, we stop at a milestone instead of shipping half of everything.

| Milestone | A tester can | Pieces |
|---|---|---|
| **M1: the loop, alone** | Sign up, fill their globe from photos, swipe clips, like them, start a trip and watch a checked plan arrive | F1–F5, S1–S3, S5–S7, S9, B1–B3, B5, C1, C3–C6, C8 |
| **M2: with friends** | Invite friends, chat, add places from clips, vote, find friends, search, get told when a vote needs them | S4, S8, S13, B4, B6, B8, C7 |
| **M3: show it off and ship** | Rank where they've been, see boards, make story cards, post a clip, see Strae shorts in the feed, manage privacy and their data, and install from TestFlight | S10–S12, S14, S15, B7, B9, B10, C2 |

## How three people work at once

Four rules do most of the work.

**1. The contract comes first.** Screens never talk to the database. They call data functions in `src/lib/data/`, one file per area, which return shapes defined once in `src/lib/shapes.ts`. In the foundation, every data function returns labelled sample data. Ishar then builds every screen against those functions. Alex and Ishaan make the same functions real, one file at a time. Nobody waits for the other side: when a backend piece merges, the screen that uses it starts showing real data without being touched.

**2. Every piece owns its folders.** Each piece below lists what it owns. Two pieces never own the same file, so two worktrees never edit the same file.

**3. A few files are shared, and each has one rule.**

| File | Rule |
|---|---|
| `src/lib/shapes.ts` and the function names in `src/lib/data/` | Agreed by all three in F3. A later change is a "contract change": its own small pull request with only the shape, the sample data and the function name, merged before the work that needs it, and noted in `docs/now.md` |
| `package.json` | F1, F4 and F5 install everything Phase 1 is known to need. If a piece needs one more package, it adds it in its own small pull request first |
| `src/app/_layout.tsx` and the dock | F1 only. Later pieces add files inside their own route folder |
| `src/components/ui/` | F1 only. A piece that needs a new shared part builds it in its own folder; moving it to `ui/` is a separate pull request |
| `supabase/migrations/` | One new file per pull request, named with the time it was made, adding things only. Never edit a merged one |
| Generated table types | Never edited by hand. If two pull requests both change them, merge `main` and generate them again |
| `docs/now.md` | Edit only your own section |

**4. Small pull requests, merged often.** A piece can be several pull requests. Merge `main` into your branch before opening each one.

### Running a worktree

A worktree is a second copy of the repo in its own folder, on its own branch, so several Claude Code sessions can work at once without touching each other's files.

```sh
git fetch origin
git worktree add ../strae-s5-reels -b ishar/s5-reels origin/main
cd ../strae-s5-reels
npm ci
cp ../Strae/.env .env
npx expo start --port 8082      # a different port for each worktree
```

Open one Claude Code session in each folder and give it one piece from this file by its ID. When the pull request is merged:

```sh
cd ../Strae
git worktree remove ../strae-s5-reels
```

Branches are named person, slash, piece ID and a few words: `ishar/s5-reels`, `alex/b6-chat-votes`, `ishaan/c8-trip-agent`.

## What must be decided or bought first

These are not code, and several pieces cannot start without them. Each needs a yes under `CLAUDE.md`.

| # | Decision or purchase | Who settles it | Blocks |
|---|---|---|---|
| D1 | Which video host: Cloudflare Stream or Mux (PRD open question 5). A spend | All three | C3 |
| D2 | Where clips come from: licensed files only, as the PRD says, or Instagram too, as `CLAUDE.md` still says (PRD open question 6) | All three | C1, C5 |
| D3 | Move from Expo Go to a development build. It affects all three phones | All three | F4 |
| D4 | Apple Developer Program. A spend, and whose name it is in | All three | F4, B8, B10 |
| D5 | Phone sign-up through Twilio. A spend | All three | The phone part of B1 only |
| D6 | The launch areas: which cities | All three | B2, C5 |
| D7 | Colour scheme and finish (PRD open question 7) | Ishar | Nothing. Build Sea fog and Flat from tokens |

## Foundation

Five short pieces. F1, F2, F3 and F5 touch different files and run at the same time. Everything else waits for F1, F2 and F3 to merge.

| ID | Owner | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| F1 | Ishar | App shell: the fonts, every token in `DESIGN.md` for dark and light, the floating dock with its five places and the Plus sheet, an empty route folder for each area, the shared parts (buttons, rows, sheets, glass, states) | `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/constants/`, `src/components/ui/`, `assets/` | Phase 0 | You can move between Home, Search, Trips and Reels on your iPhone in Expo Go, and Plus opens its sheet |
| F2 | Alex | Every Phase 1 table from PRD section 13 with row-level security, the generated types, seed data for local use, and the two-strangers test | `supabase/migrations/`, `supabase/seed.sql`, `supabase/tests/` | Phase 0 item 7 (the Supabase project, Ishaan) | The tables show in the dashboard, the test passes, and `supabase start` gives anyone a private copy with sample people and trips |
| F3 | Ishar writes, all three agree in one sitting | The contract: `src/lib/shapes.ts`, every data function name in `src/lib/data/`, each returning sample data from `src/lib/sample/` | `src/lib/shapes.ts`, `src/lib/data/`, `src/lib/sample/` | F2's table list, agreed in the same sitting | The type check passes and a throwaway screen lists sample trips |
| F4 | Ishar | Development build with Mapbox; the build on all three iPhones | `app.json`, `eas.json` | F1, D3, D4 | All three of us open the development build and a map shows |
| F5 | Ishaan | `pipeline/` with its own `package.json`, the root `tsconfig.json` change and a separate checks job (PRD section 11) | `pipeline/`, `.github/workflows/` | Nothing | Checks pass on GitHub with no keys |

The data files in `src/lib/data/`, and who makes each one real:

| File | Made real by |
|---|---|
| `account.ts` | B1 |
| `globe.ts`, `cards.ts` | B3 |
| `friends.ts` | B4 |
| `trips.ts` | B5 |
| `chat.ts` | B6 |
| `rankings.ts` | B7 |
| `notifications.ts` | B8 |
| `uploads.ts` | C3 |
| `feed.ts` | C6 |
| `search.ts` | C7 |

## Ishar: screens

Every piece is built against sample data and needs F1 and F3. "Needs first" lists only what else it needs. S4, S5, S6, S8, S10, S11 and S14 need nothing more, so they can all run from day one.

| ID | Milestone | Builds (mock screens) | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| S1 | M1 | The globe: night lights, dawn edge, lights and rings, routes, the plane, turning with the finger. Starts by testing whether Mapbox can draw it (PRD open question 12) | `src/components/globe/` | F4 | The sample globe turns smoothly on an iPhone 12 and passes VoiceOver |
| S2 | M1 | Onboarding 1.1–1.26, including the photo import that runs on the phone | `src/app/(onboarding)/`, `src/lib/photo-import/` | S1 | A new person goes from welcome to a full globe on your iPhone, by each of the three photo answers |
| S3 | M1 | Home 2.1–2.9: globe, counts, scroll, a place, a past trip, miles | `src/app/(tabs)/home/` | S1 | Home matches the mock in both states: first day and with trips |
| S4 | M2 | Search 3.1–3.4 and the place page | `src/app/(tabs)/search/`, `src/app/place/` | Nothing more | You can search, miss, and open a place |
| S5 | M1 | Reels 5.1–5.10: the player, like, add to trip, places in a clip, More, report, share, a creator. Also the "From Strae" badge and its credits, which the mock doesn't draw yet (PRD open question 15) | `src/app/(tabs)/reels/`, `src/app/creator/`, `src/components/clip/` | Nothing more | Sample clips swipe with no black frame, and one sound plays at a time |
| S6 | M1 | Trips 4.1–4.3, new trip 4.14, Want to go 4.27 | `src/app/(tabs)/trips/` (not `[trip]/`) | Nothing more | You can start a trip three ways and see it in the list and the calendar |
| S7 | M1 | A trip 4.4–4.9 and 4.28: the plan sheet over the real map, a stop, the menu, people, settings, offline copy | `src/app/(tabs)/trips/[trip]/` (not `chat`), `src/components/map/` | F4 | The sheet rests at three heights over a map of the sample trip |
| S8 | M2 | Trip chat and votes 4.10–4.13, and the notification ask 8.1–8.2 | `src/app/(tabs)/trips/[trip]/chat/` | Nothing more | A sample vote passes and the card closes itself |
| S9 | M1 | First plan and the reveal 4.15–4.19 | `src/components/reveal/` | S1, S7 | The sample trip is revealed by train, boat and on foot, and a tap skips it |
| S10 | M3 | Been, boards and ranking 4.20–4.26 | `src/app/been/` | Nothing more | You can rank a city in three steps and drag it to overrule |
| S11 | M3 | Post a clip 6.1–6.6 | `src/app/post/` | Nothing more | You can pick, trim and describe a clip; under 18 it is locked |
| S12 | M3 | Story cards 6.7–6.11: pass, receipt, route, preview and share | `src/app/cards/`, `src/components/cards/` | S1 for the route card | The pass and receipt open in Instagram's story editor from your iPhone |
| S13 | M2 | Profile and friends 7.1–7.6 | `src/app/profile/`, `src/app/friends/` | S1 | You can send, accept and open a friend on sample data |
| S14 | M3 | Settings 7.8–7.19, notifications 2.6, light mode | `src/app/settings/`, `src/app/notifications/` | Nothing more | Every setting in the mock opens, and Appearance switches the whole app |
| S15 | M3 | States pass: every empty, loading, failed, offline, under-18 and large-text state in section 9 of the mock | Small fixes inside each area's folder | The area being checked | Each state in the mock has been seen on an iPhone |

## Alex: accounts, trips and data

Every piece needs F2 and F3, and makes its data file real. Each can be built and tested on a private copy with seed people, so none has to wait for B1.

| ID | Milestone | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| B1 | M1 | Sign-up by Apple, Google, email and phone; the age check; stored acceptance of terms; usernames; who can see | `src/lib/data/account.ts`, `supabase/functions/complete-signup/` | D5 for phone only. F4 to try Apple and Google sign-in on a phone; email works without it | A new account on an iPhone survives closing the app, and an under-16 birth date leaves nothing behind |
| B2 | M1 | Places for the launch areas from Foursquare and Overture, with hours and a cost where known; the city list the app carries for naming photos | `pipeline/places/`, `src/lib/cities/` | F5, D6 | A known landmark in each area shows in the dashboard, and the city list names a test photo's place |
| B3 | M1 | Visits, past trips, counts, miles, the Home scroll, story card records | `src/lib/data/globe.ts`, `src/lib/data/cards.ts` | Nothing more | Trips imported on one iPhone are still on its globe after signing in again |
| B4 | M2 | Friend requests, find friends, contact matching, follows, blocks, and who-can-see enforced in the database | `src/lib/data/friends.ts`, `supabase/functions/match-contacts/` | Nothing more | Two test accounts become friends, and "Only you" hides one from the other |
| B5 | M1 | Trips, members, invite links that last seven days, trip settings, Want to go, the calendar | `src/lib/data/trips.ts`, `supabase/functions/join-trip/` | Nothing more | A second iPhone joins a trip from a link |
| B6 | M2 | Live chat, votes with the three rules, removal votes, Strae's suggestion cards | `src/lib/data/chat.ts`, `supabase/functions/cast-vote/` | Nothing more | A message crosses two iPhones in a second or two, and the third yes of four adds the place |
| B7 | M3 | Rankings, comparisons, scores, and the boards among friends and everyone | `src/lib/data/rankings.ts` | Nothing more | Ranking a city on an iPhone moves its score and the friends board |
| B8 | M2 | The notifications list and push, with one switch per kind | `src/lib/data/notifications.ts`, `supabase/functions/send-push/` | F4, D4 | An open vote reaches a locked iPhone |
| B9 | M3 | Safety: the admin tool with the review queue for uploads and reports, the strike log, download a copy, delete account | `supabase/functions/delete-account/`, `supabase/functions/export-data/` | C3 for removing clip files | Deleting a test account removes its rows and its clips |
| B10 | M3 | Release: policy, terms and upload terms pages, both removal forms, the support inbox, PostHog and Sentry, a load test, the TestFlight build. Deletes `src/lib/sample/` once every data file is real | Release settings, `docs/` | D4, and everything in M1 | A friend installs Strae from TestFlight |

## Ishaan: clips, feed and the trip agent

| ID | Milestone | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| C1 | M1 | Settle D1 and D2 with the others, and write the answers into the PRD and `CLAUDE.md`. No code | The PRD's open questions 5 and 6 | Nothing | Both questions are closed in the PRD |
| C2 | M3 | Strae shorts: a few made by hand, then quick clips from steps 1 to 3 of the builder (PRD section 11). A person watches each one and uploads it by hand with the "From Strae" badge | `pipeline/shorts/` | F5. C3 to upload them | A quick clip made by one command plays in the feed with its badge and credits |
| C3 | M1 | Video host: upload from the phone, the webhook, license records, and the one playback module the app uses | `src/lib/video/`, `src/lib/data/uploads.ts`, `supabase/functions/create-upload/`, `supabase/functions/video-webhook/` | F2, F3, C1 | A clip uploaded from an iPhone plays back in the app |
| C4 | M1 | Tagging, embeddings, the travel filter, and matching each clip to places | `pipeline/tagging/` | F2, C3 | Every live clip shows its tags and places in the dashboard |
| C5 | M1 | The first clips: get licensed clips for each launch area into the app. Mostly not code, and it carries on all phase | Nothing in the repo. Creator names stay out | C3, D2, D6 | Each launch area has enough clips to plan a weekend from |
| C6 | M1 | The feed: watch events, taste, ranking, Following, the place feed, and the banned-field test | `src/lib/data/feed.ts`, `supabase/functions/get-feed/` | F2, F3 | After liking five food clips on an iPhone, the next clips lean towards food |
| C7 | M2 | Search across places, people and clips, with typo tolerance | `src/lib/data/search.ts` | F2, F3 | "Lisbom" offers Lisbon on an iPhone |
| C8 | M1 | The trip agent: the validator and its tests first, then the pool, scoring, one model call, the fallback, placing a voted stop, and suggestions for free hours | `supabase/functions/build-plan/`, `supabase/functions/_shared/planner/` | F2, F3 | "Build the plan" on an iPhone returns a plan that passed the validator, and a plan with a closed venue is rejected |

C4, C6, C7 and C8 start against a small file of sample places and clips in the same shape as the real tables, so they do not wait for B2 or C5.

## What each of us needs from the others

Everything that crosses between two people is listed here, and nowhere else. **Hard** means the piece cannot start. **Soft** means it can be built and merged against sample data, and only the final check on real data waits.

| # | What is needed | From | Needed by | Hard or soft | Meanwhile |
|---|---|---|---|---|---|
| X1 | The Supabase project (Phase 0 item 7) | Ishaan | Alex: F2 | Hard | Alex drafts the migration on a private copy |
| X2 | The table list agreed | Alex: F2 | Ishar: F3 | Hard | Settled in the one sitting for F3 |
| X3 | The app shell and the contract | Ishar: F1, F3 | Alex: all of B. Ishaan: C3, C6, C7, C8 | Hard | F5 and C1 need neither |
| X4 | The development build | Ishar: F4 | Alex: B8, B10, and the Apple and Google part of B1 | Hard for push and TestFlight, soft for B1 | Build the notifications list and email sign-up first |
| X5 | Places and the city list | Alex: B2 | Ishaan: C4, C8. Ishar: S2 | Soft | Sample places and a sample city list from F3 |
| X6 | The playback module | Ishaan: C3 | Ishar: S5 | Soft | S5 plays sample video files kept in the app |
| X7 | Upload from the phone | Ishaan: C3 | Ishar: S11. Alex: B9 | Soft for S11, hard for B9's clip removal | S11 stops at the Post button; B9 builds export and the report queue first |
| X8 | Real clips with places | Ishaan: C4, C5 | Ishar: S5, S4. Alex: B5's add to trip | Soft | Sample clips |
| X9 | The plan function | Ishaan: C8 | Alex: B5's "Build the plan", B6's placing a voted stop. Ishar: S9 | Soft | B5 returns the sample plan; B6 adds a voted stop to the end of its day |
| X10 | Trips and votes | Alex: B5, B6 | Ishaan: C8's group plans | Soft | The tables exist from F2; use seed trips |
| X11 | Follows | Alex: B4 | Ishaan: C6's Following | Soft | The table exists from F2; use seed follows |
| X12 | Sign-in | Alex: B1 | Everyone's last check on a phone | Soft | Seed people on a private copy |
| X13 | The Meta app ID (Phase 0 item 8) | Ishaan | Ishar: S12's share to Instagram | Soft | Save to the camera roll works without it |
| X14 | The `pipeline/` setup | Ishaan: F5 | Alex: B2 | Hard | F5 needs nothing, so it is the first thing Ishaan merges |

Three things keep this list short. All tables are made once, in F2, so no backend piece waits for another's tables. Screens only know the contract, so no screen waits for a backend piece. And each data file has exactly one owner.

Inside one person's own work, the only order that matters is: S1 before S2, S3, S9, S12 and S13; S7 before S9; C3 before C4, C5 and uploading C2's shorts.

## If we fall behind

Stop at a milestone before cutting inside one. Inside M3, things go in this order, first at the top:

1. The shorts builder. The shorts stay handmade
2. The Everyone board. Friends boards stay
3. The route story card. The pass and receipt stay
4. Following. For You stays
5. Light mode
6. Offline trips
7. Post a clip, if C5 has filled the feed without it

**Don't turn on Post a clip for testers until** the upload terms, both removal forms and the review queue all work (S11, B9 and B10).

Never cut: sign-up with the age check, the privacy defaults, report, block and delete account, the plan validator, and the two tests in `CLAUDE.md`.

## Checking in

- **Start of a session:** read `docs/now.md`. Under your name, list the pieces you have open by ID.
- **Blocked:** say so the same day in your "Blocked by" line, naming the X number or the person. Carry on against sample data. After 48 hours anyone may take the blocking piece, and names its usual owner in the pull request.
- **Weekly demo:** each of us shows our pieces on our own iPhone. The first draft set this for Sundays at 12pm Eastern; confirm the time between the three of us.
- **Done** means what `CLAUDE.md` says under "Before you say done", plus the mock screens named in the piece, seen on an iPhone.

## Risks

| Risk | Early warning | Fallback |
|---|---|---|
| The globe is too slow or can't be drawn as designed | S1's first test misses 2 seconds on an iPhone 12 | A simpler globe with the same lights and routes; the look is tuned later |
| The photo import is slow or wrong on real libraries | S2 on our own three phones | Keep the review step, which already lets people fix trips, and lean on adding by hand |
| Too few clips | C5 has under about 30 playable clips for an area when M1 is otherwise ready | Fewer launch areas; film our own; open Post a clip earlier |
| The agent's plans keep failing the validator | More than one in three test plans needs the fallback | Fewer places per plan and a tighter prompt; the code-built plan always works |
| Apple rejects the TestFlight build | A rejection in B10 | Fix what it names. The usual causes are report, block, deletion and policy links, which S14, B9 and B10 cover |
| Costs run past what we expect | A bill or alert we did not plan for | Spending alerts on every paid account when it is created |
