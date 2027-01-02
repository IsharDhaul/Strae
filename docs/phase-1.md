# Phase 1 plan

**Last updated:** January 2, 2027

Phase 1 is every screen in the mock, plus booking links, working on an iPhone with real data behind it. This file splits that work between Ishar, Alex and Ishaan so each of us can run several git worktrees at once, with our Claudes, without waiting on each other.

- **What to build** is in [the PRD](prd.md), sections 4 to 7. **How it looks** is in [`DESIGN.md`](../DESIGN.md) and the mock. This file only says who builds what, in what order, and what each piece needs first.
- Screen numbers such as 4.10 are page numbers in the mock's PDFs. `R` numbers are PRD requirements.
- Screens 11.1 to 11.22 are in `Strae 11 Added screens.pdf`, in the same Drive folder. They were drawn after the mock, for rules the PRD had and the mock didn't, and each one names the screen it extends. Build the 11 version where a piece below lists one.
- Work starts when [Phase 0](phase-0.md) is done. There is no outside deadline.

## Three choices that shape this plan

1. **No Expo Go.** We use a development build from the first day, because Expo Go can't run Mapbox.
2. **Our own shorts are the main source of clips.** The automated builder in PRD section 11 makes them, and a person approves each one. Nobody makes a short by hand. The builder is Ishaan's first piece and needs almost nothing before it starts.
3. **Uploads come second, and they are in the first milestone.** Any adult with a confirmed US phone number can post, and so can creators we have signed. A person checks every clip.

## How big this is

About 50 pieces of work, in three milestones. Each milestone is a usable app by itself, so if we fall behind we stop at one instead of shipping half of everything.

| Milestone | A tester can | Pieces |
|---|---|---|
| **M1: the loop, alone** | Sign up, fill their globe from photos, swipe clips made by our builder or posted by users and creators, like them, start a trip, watch a checked plan arrive and open a partner's page to book a stop | F1–F5, S1–S3, S5–S7, S9, S11, S17–S20, B1–B3, B5, B12, B14, C2–C8, C11 |
| **M2: with friends** | Invite friends, chat, add places from clips, vote, find friends, search, get told when a vote needs them. The builder also makes lists, guides and animated shorts, and runs every night | S4, S8, S13, S16, B4, B6, B8, B11, B13, C9, C10, C12, C13, C14 |
| **M3: show it off and ship** | Rank where they've been, see boards, make story cards, manage privacy and their data, and install from TestFlight | S10, S12, S14, S15, B7, B9, B10 |

## How three people work at once

Four rules do most of the work.

**1. The contract comes first.** Screens never talk to the database. They call data functions in `src/lib/data/`, one file per area, which return shapes defined once in `src/lib/shapes.ts`. In the foundation, every data function returns labelled sample data. Ishar then builds every screen against those functions. Alex and Ishaan make the same functions real, one file at a time. Nobody waits for the other side: when a backend piece merges, the screen that uses it starts showing real data without being touched.

**2. Every piece owns its folders.** Each piece below lists what it owns. Two pieces never own the same file, so two worktrees never edit the same file.

**3. A few files are shared, and each has one rule.**

| File | Rule |
|---|---|
| `src/lib/shapes.ts` and the function names in `src/lib/data/` | Agreed by all three in F3. A later change is a "contract change": its own small pull request with only the shape, the sample data and the function name, merged before the work that needs it, and noted in `docs/now.md` |
| `package.json` | F1, F4 and F5 install everything Phase 1 is known to need. If a piece needs one more package, it adds it in its own small pull request first. A package with native code also means a new development build for all three phones, so it needs a yes |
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
npx @expo/agent-cli dev --ios    # gives this worktree its own iPhone simulator
```

Open one Claude Code session in each folder and give it one piece from this file by its ID. Each worktree gets its own simulator, so sessions don't fight over one. When the pull request is merged:

```sh
cd ../Strae
git worktree remove ../strae-s5-reels
```

Branches are named person, slash, piece ID and a few words: `ishar/s5-reels`, `alex/b6-chat-votes`, `ishaan/c2-quick-clips`.

## What must be decided or bought first

These are not code. Each needs a yes under `CLAUDE.md`.

| # | Decision or purchase | Status | Blocks |
|---|---|---|---|
| D1 | Which video host | Decided: Mux | Nothing now |
| D2 | Where clips come from | Decided: our own shorts from the builder first, then uploads from users and signed creators. Nothing from Instagram in Phase 1 | Nothing now |
| D3 | Expo Go or a development build | Decided: a development build from day one | Nothing now |
| D4 | Apple Developer Program. A spend | Done: in Ishar's name, and approved on December 26, 2026 | Nothing now |
| D5 | Phone sign-up through Twilio. A spend | Decided: yes. Alex sets up and holds the account | Nothing now |
| D6 | The launch areas: which cities | Decided: ten cities. The list is a launch plan, so it is kept privately and read from config, not written here | Nothing now |
| D7 | Colour scheme and finish | Decided: Black, with the Flat finish. Light mode will be redesigned later, so Phase 1 is dark only | Nothing now |
| D8 | The shorts builder's tools | Decided: the stack in PRD section 12. Claude writes scripts, Pixabay gives footage and music, Inworld gives the voice, FFmpeg and Remotion cut and render. Remotion is free for a company of up to three. The machine for the nightly run is still to pick, by Ishaan when C10 starts. It also runs tagging and place embeddings (C5) and travel times (C13). Until then Ishaan runs each by command on a Mac | C10's nightly run, until a server is picked and Pixabay agrees in writing to that many downloads |
| D9 | A domain for the policy pages, community rules and removal forms. A spend | Open. All three | B12, and so turning uploads on for testers |
| D10 | What someone under 18 sees of an 18+ place in their group's trip, and how they vote on it | Decided on December 27, 2026: PRD section 6.3 | S16 and B13 |
| D11 | Who joins Viator and GetYourGuide for us and holds the logins. Free, but it creates accounts and accepts their terms, so it needs a yes | Open. All three. Viator's basic API access opens as soon as we join. GetYourGuide's API asks an app for 50,000 downloads, so its links are made with its partner tools | B14's last check, and tracked links |
| D12 | The legal check on earning from bookings, described in the private PRD | Open. All three. Ask as early as possible, because an answer can take weeks | Tracked links only. Ordinary links can go out without it |

## Foundation

Five short pieces that touch different files, so all five run at the same time. Everything else waits for F1, F2 and F3 to merge, except Ishaan's C2.

| ID | Owner | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| F1 | Ishar | App shell: the fonts, every token in `DESIGN.md` for the Black scheme, read by name so a light mode can be added later as values, the floating dock with its five places and the Plus sheet, an empty route folder for each area, the shared parts (buttons, rows, sheets, glass, states) | `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/constants/`, `src/components/ui/`, `assets/` | Phase 0 | You can move between Home, Search, Trips and Reels on an iPhone or in the iPhone simulator, and Plus opens its sheet |
| F2 | Alex | Every Phase 1 table from PRD section 13 with row-level security, the generated types, seed data for local use, and the two-strangers test | `supabase/migrations/`, `supabase/seed.sql`, `supabase/tests/` | Phase 0 item 7 (the Supabase project, Ishaan) | The tables show in the dashboard, the test passes, and `supabase start` gives anyone a private copy with sample people and trips |
| F3 | Ishar writes, all three agree in one sitting | The contract: `src/lib/shapes.ts`, every data function name in `src/lib/data/`, each returning sample data from `src/lib/sample/` | `src/lib/shapes.ts`, `src/lib/data/`, `src/lib/sample/` | F2's table list, agreed in the same sitting | The type check passes and a throwaway screen lists sample trips |
| F4 | Ishar | The development build with Mapbox, built in the cloud by Expo and installed on all three iPhones. The full setup steps in the README | `app.json`, `eas.json`, the README's setup section | D4 | All three of us open Strae's own build on our iPhones and a map shows |
| F5 | Ishaan | `pipeline/` with its own `package.json`, the shot list format, saved API answers for tests, the root `tsconfig.json` change and a separate checks job (PRD section 11, build step 2) | `pipeline/`, `.github/workflows/` | Nothing | Checks pass on GitHub with no keys |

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
| `search.ts` | B11 |
| `uploads.ts` | C3 |
| `feed.ts` | C6 |

## Ishar: screens

Every piece is built against sample data and needs F1 and F3. "Needs first" lists only what else it needs.

| ID | Milestone | Builds (mock screens) | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| S1 | M1 | The globe: night lights, dawn edge, lights and rings, routes, the plane, turning with the finger. Our own 3D view, not Mapbox (PRD open question 12) | `src/components/globe/` | F4 | The sample globe turns smoothly on an iPhone 12 and passes VoiceOver |
| S2 | M1 | Onboarding 1.1–1.26, including the photo import that runs on the phone. "Who can see it" is built from 11.19 and 11.20 | `src/app/(onboarding)/`, `src/lib/photo-import/` | S1 | A new person goes from welcome to a full globe on your iPhone, by each of the three photo answers |
| S3 | M1 | Home 2.1–2.9: globe, counts, scroll, a place, a past trip, miles | `src/app/(tabs)/home/` | S1 | Home matches the mock in both states: first day and with trips |
| S4 | M2 | Search 3.1–3.4 and the place page | `src/app/(tabs)/search/`, `src/app/place/` | Nothing more | You can search, miss, and open a place |
| S5 | M1 | Reels 5.1–5.10: the player, like, add to trip, places in a clip, More, report, share, a creator. Also the "From Strae" badge and its credits sheet, which Ishar designs first because the mock doesn't draw them (PRD open question 15) | `src/app/(tabs)/reels/`, `src/app/creator/`, `src/components/clip/` | Nothing more | Sample clips swipe with no black frame, one sound plays at a time, and a sample short shows its badge and credits |
| S6 | M1 | Trips 4.1–4.3, new trip 4.14 with the budget slider from 11.1–11.5, Want to go 4.27 | `src/app/(tabs)/trips/` (not `[trip]/`) | Nothing more | You can start a trip three ways and see it in the list and the calendar |
| S7 | M1 | A trip 4.4–4.9 and 4.28: the plan sheet over the real map, a stop, the menu, people, settings, offline copy. Also from section 11: the budget slider in trip settings (11.6, 11.7), an 18+ stop and its pin (11.10, 11.11), and leaving a trip you own (11.14–11.18) | `src/app/(tabs)/trips/[trip]/` (not `chat`), `src/components/trip/`, `src/components/map/` | F4 | The sheet rests at three heights over a map of the sample trip |
| S8 | M2 | Trip chat and votes 4.10–4.13, and the notification ask 8.1–8.2. An 18+ idea and vote are built from 11.12 and 11.13 | `src/app/(tabs)/trips/[trip]/chat/` | Nothing more | A sample vote passes and the card closes itself |
| S9 | M1 | First plan and the reveal 4.15–4.19 | `src/components/reveal/` | S1, S7 | The sample trip is revealed by train, boat and on foot, and a tap skips it |
| S10 | M3 | Been, boards and ranking 4.20–4.26 | `src/app/been/` | Nothing more | You can rank a city in three steps and drag it to overrule |
| S11 | M1 | Post a clip 6.1–6.6, for anyone 18 or older with a confirmed phone number and for signed creators. Under 18 it is locked with the reason | `src/app/post/` | Nothing more | You can pick, trim and describe a clip; an under-18 account sees it locked |
| S12 | M3 | Story cards 6.7–6.11: the eight cards of PRD section 6.6, the style picker and Send it. The route card is Later | `src/app/cards/`, `src/components/cards/` | S1 for Your globe | The pass and receipt open in Instagram's story editor from your iPhone |
| S13 | M2 | Profile and friends 7.1–7.6 | `src/app/profile/`, `src/app/friends/` | S1 | You can send, accept and open a friend on sample data |
| S14 | M3 | Settings 7.8–7.19 and notifications 2.6. Not Appearance (7.14): light mode waits for its redesign. Travel style is built from 11.8 and 11.9, and Privacy from 11.21 and 11.22 | `src/app/settings/`, `src/app/notifications/` | Nothing more | Every setting in the mock but Appearance opens and saves |
| S15 | M3 | States pass: every empty, loading, failed, offline, under-18 and large-text state in section 9 of the mock | Small fixes inside each area's folder | The area being checked | Each state in the mock has been seen on an iPhone |
| S16 | M2 | A bar or club in a trip with someone under 18: name, time, pin and age label, and the three-answer vote (PRD section 6.3). Casinos and adult venues keep "This place is 18+" | The 18+ parts of `src/components/trip/`, `src/components/map/` and `src/components/chat/` | S8 merged. Screens 11.10 to 11.13 are redrawn (December 31, 2026): `Strae 11 Added screens 11.10 to 11.13.pdf` in the Drive folder under "2 Screens" | The sample trip shows each case to someone under 18, and a three-answer vote passes |
| S17 | M1 | Real trips from photos: two current homes, past homes the import asks about, the rule for what counts as a trip, and routes and miles that start from where the person lived then (PRD section 6.5). New screens for the questions, approved by Ishar | `src/lib/photo-import/`, `src/lib/home.ts`, the home and photo steps in `src/app/(onboarding)/`, and what reads home in `src/components/home/` | S2, S3 | Made-up photos of years abroad, a term in a second city and a hiking weekend give the right trips, and Ishar's own photos do on his iPhone |
| S18 | M1 | The reveal as a short lead-in to the plan: after the building screen a point runs the trip on the map from place to place, quickly and never at one even speed, and the plan comes up (PRD section 6.3, R38). **The film of large, hyperrealistic vehicles is paused**; what was made for it is kept in `art/reveal/`. 4.15 stays as it is | `src/components/reveal/` | S9 | The reveal passes on Ishar's iPhone, and a tap still skips it |
| S20 | M1 | The photo pipeline: a photograph for each launch city and its landmarks, from Pixabay. It works like the shorts builder with the video steps taken out: search, a check by Gemini, a person's pick of three, then save. Fills the photo slots the app already has, so no new screens (PRD section 11, Place photos). Two pull requests: search, check and the page of three; then the migration and saving. Not in it: country photos (C12), photo posts in Reels, a nightly run | `pipeline/photos/`, and one migration that adds a public `place-photos` bucket and a `photo_source` link on `cities` and `places` | C2's search and check code, and B2's checked places. Both are merged. Saving to the real project needs its cities and places loaded, which they are | On Ishar's iPhone, one launch city and one landmark show a picked photo with its credit. Running it again changes nothing, and a photo nobody picked never shows |

**What Ishar can run side by side**

| When | Worktrees that can be open together | Why they don't collide |
|---|---|---|
| During the foundation | F1 and F4. F3 once the table list is agreed | F1 is screens and tokens, F4 is build settings, F3 is `src/lib/` |
| First round, M1 | S1, S5, S6, S7 and S11, all at once | Each owns a different route or component folder. S7 is the one that needs Mapbox from F4 |
| Second round, M1 | S2 and S3 together, as soon as S1 merges. S9 once S7 has merged too | S2 is onboarding, S3 is Home, S9 is its own component folder. All three use the globe but none edits it |
| Third round, M1 | S17, S18 and S20 | S17 is the photo import, home and onboarding. S18 is the reveal's own folder. S20 is in `pipeline/photos/` and touches no screen |
| M2 | S4, S8 and S13 together | Search, the chat folder and the profile folders are separate |
| M3 | S10, S12 and S14 together, then S15 last | S15 touches every area, so run it alone, one area at a time |

Keep S1 to one worktree at a time. Everything that shows the globe imports it, so a second worktree changing it would break the others. The same goes for `src/components/map/` in S7.

## Alex: accounts, trips and data

Every piece needs F2 and F3, and makes its data file real. Each can be built and tested on a private copy with seed people, so none has to wait for B1.

| ID | Milestone | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| B1 | M1 | Sign-up by Apple, Google, email and phone; the age check; stored acceptance of terms; usernames; who can see | `src/lib/data/account.ts`, `complete_signup` in `supabase/migrations/` | Nothing more. Alex sets up Twilio for the phone codes | A new account on an iPhone survives closing the app, and an under-16 birth date leaves nothing behind |
| B2 | M1 | Places for the launch areas from Foursquare and Overture; the city list the app carries for naming photos. **Do this first:** Ishaan's shorts take their facts from it | `pipeline/places/`, `src/lib/cities/` | F5 | A known landmark in each area shows in the dashboard, and the city list names a test photo's place |
| B3 | M1 | Visits, past trips, counts, miles, the Home scroll, story card records | `src/lib/data/globe.ts`, `src/lib/data/cards.ts`, the past trip functions in `supabase/migrations/` | Nothing more | Trips imported on one iPhone are still on its globe after signing in again |
| B4 | M2 | Friend requests, find friends, contact matching, follows, blocks, and who-can-see enforced in the database | `src/lib/data/friends.ts`, `match_contacts` and `get_globe_counts` in `supabase/migrations/` | Nothing more | Two test accounts become friends, and "Only you" hides one from the other |
| B5 | M1 | Trips, members, invite links that last seven days, trip settings, Want to go, the calendar | `src/lib/data/trips.ts`, `join_trip` and the other trip functions in `supabase/migrations/` | Nothing more | A second iPhone joins a trip from a link |
| B6 | M2 | Live chat, votes with the three rules, removal votes, Strae's suggestion cards | `src/lib/data/chat.ts`, `cast_vote` and the other vote functions in `supabase/migrations/` | Nothing more | A message crosses two iPhones in a second or two, and the third yes of four adds the place |
| B7 | M3 | Rankings, comparisons, scores, and the boards among friends and everyone | `src/lib/data/rankings.ts`, the ranking and board functions in `supabase/migrations/` | B4 merged, because both change who can read visits | Ranking a city on an iPhone moves its score and the friends board |
| B8 | M2 | The notifications list and push, with one switch per kind | `src/lib/data/notifications.ts`, `supabase/functions/send-push/` | F4 | An open vote reaches a locked iPhone |
| B9 | M3 | Safety: the queue for reports, the strike log, download a copy, delete account | `supabase/functions/delete-account/`, `export_my_data` and `private.handle_report` in `supabase/migrations/` | C3 for removing clip files | Deleting a test account removes its rows and its clips |
| B10 | M3 | Release: privacy policy and terms pages, the support inbox, PostHog and Sentry, a load test, the TestFlight build. Deletes `src/lib/sample/` once every data file is real | Release settings, `docs/` | F4, and everything in M1 | A friend installs Strae from TestFlight |
| B11 | M2 | Search across places, people and clips, with typo tolerance | `src/lib/data/search.ts`, the search functions in `supabase/migrations/` | Nothing more | "Lisbom" offers Lisbon on an iPhone |
| B12 | M1 | Upload safety pages on our domain: the upload terms, the public copyright page with its takedown form, the intimate-image removal form that works without an account, and the child-safety reporting process. Also the community rules, which sign-up asks people to accept: they are not written yet, and all three of us read them first | The static site for policy pages | D9. Needs neither F2 nor F3 | A test removal request sent from each form reaches us |
| B13 | M2 | The database side of S16: who may read a bar's or club's name, time and pin, a way to tell casinos and adult venues apart from bars, the third vote answer, and the local age label | A new migration in `supabase/migrations/`, `src/lib/data/trips.ts`, `src/lib/data/chat.ts` | S8 merged | The database tests show someone under 18 gets a bar only inside their own group's trip, and never a casino or adult venue |

**What Alex can run side by side**

| When | Worktrees that can be open together | Why they don't collide |
|---|---|---|
| During the foundation | F2 alone, then the F3 sitting | Every later piece builds on these tables |
| First round, M1 | B2 first, with B1, B3, B5 and B12 alongside | B2 is in `pipeline/` and has no data file. B12 is web pages outside the app. The other three each own one data file and their own function folder |
| M2 | B4, B6, B8 and B11 together | Four different data files |
| M3 | B7 and B9 together, then B10 last | B10 is the release, so it waits for everything else |

Two worktrees may each add a migration, and that is fine: each is a new file. The one thing to avoid is two open worktrees changing the access rules of the same table, which is why B7 waits for B4.

## Ishaan: shorts, clips, feed and the trip agent

The shorts builder comes first. It reads places from a small saved file and writes video files to a folder, so C2 needs only F5 and can start on day one, before the database, the app shell or the phone build exist.

| ID | Milestone | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|
| C2 | M1 | Shorts builder, quick clips from start to finish: script and shot list, footage, footage check, cut, render, final check (PRD section 11, build step 3) | `pipeline/shorts/` | F5 | One command turns a topic into a finished video file that passes every automatic check |
| C3 | M1 | Mux: upload from the phone and from the builder, the webhook, license records, signed video links, and the one playback module the app uses | `src/lib/video/`, `src/lib/data/uploads.ts`, `supabase/functions/create-upload/`, `supabase/functions/video-webhook/`, `supabase/functions/play-clip/` | F2, F3 | A clip uploaded from an iPhone plays back in the app |
| C4 | M1 | The review queue and publishing (PRD section 11, build step 6). One queue for every clip: a short beside its words on screen, sources and footage list, an uploaded clip beside its tags. Approving a short publishes it with the "From Strae" badge and its records | `pipeline/review/`, `supabase/functions/review-clip/` | C2, C3 | An approved short plays in the app with its badge and credits, and a rejected one never appears |
| C5 | M1 | Tagging, embeddings for clips and places, the travel filter, and matching each clip to places. One command does every new clip, from the builder or a phone, before review | `pipeline/tagging/` | F2, C3 | Every live clip shows its tags and places in the dashboard, and every place has an embedding |
| C6 | M1 | The feed: watch events, taste, ranking, Following, the place feed, the cap on shorts as a share of the feed, the limit on how many of those are animated, and the banned-field test | `src/lib/data/feed.ts`, `supabase/functions/get-feed/` | F2, F3 | After liking five food clips on an iPhone, the next clips lean towards food |
| C7 | M1 | Who can post: the rule that an uploader is 18 or older with a confirmed phone number and has accepted the upload terms; for creators, the license page, `sign-license` and the Creator badge | `supabase/functions/sign-license/` | C3 | An adult with a confirmed number can post and a 17-year-old cannot; a creator who accepts the license gets the badge; every clip waits in the review queue |
| C8 | M1 | The trip agent: the validator and its tests first, then the pool, scoring, one model call, the fallback, placing a voted stop, and suggestions for free hours. Travel times are estimated from distance until C13 | `supabase/functions/build-plan/`, `supabase/functions/_shared/planner/` | F2, F3 | "Build the plan" on an iPhone returns a plan that passed the validator, a plan with a closed venue is rejected, and a place with unknown hours appears only if someone liked or saved it |
| C9 | M2 | Shorts builder, lists and guides: the voice stage, word-by-word captions and the research stage (build steps 4 and 5) | The voice and research stages in `pipeline/shorts/stages/` | C2 | Captions stay in time with the voice for a whole list, and every fact in a guide opens to a page that says it |
| C10 | M2 | Shorts builder, topic picker and nightly run on our own server (build step 7). The machine also runs C5's and C13's jobs, `npm run clean`, and deletes the working files of shorts that are done | The topic stage in `pipeline/shorts/stages/`, and the nightly job | C4, and a server (D8) | It runs for a week with nobody touching anything but the review queue |
| C11 | M1 | Opening hours, ticket prices and typical meal prices, for places people will see. First the shared hours format, a table for OpenStreetMap hours, and those hours matched to our places with a check on each match. Then 50 places in one city completed by hand, and a reader for venues' own websites that fills what is missing, with its checks, a list of failures for a person, and the refresh (PRD rule 6 and section 12) | `pipeline/hours/` | B2. The reader also needs the rule 6 exception merged | 50 places in one city have hours with their source and a date, a wrong OpenStreetMap match is caught, and a site that is closed, blocked or unclear lands on the list for a person |
| C12 | M2 | City research, in the background: the best months for each launch city, with a reason and a source, refreshed yearly; and a photograph for each country, suggested by an agent from photos we may use and picked by Ishaan. City and landmark photos moved to Ishar's S20, whose code this can reuse. The contract has the fields (`BestMonths`, `photo`); the tables for best months and countries are part of this piece | `pipeline/cities/` | C9's research stage for best months. Photos need nothing more | Each launch city shows its best months with a link that says so, and no photo shows without a person's pick and its credit |
| C13 | M2 | Real walking and driving times from OSRM, replacing the estimates C8 saves in `travel_times`. A job on Ishaan's Mac, then on the nightly machine; the app never calls OSRM. Transit stays an estimate. It adds a column to `travel_times` for the line on the map | `pipeline/travel-times/` | C8 | Every walk and drive in a sample plan uses a real time, and planning still works with OSRM off |
| C14 | M2 | Animated shorts: drawn attractions moved by our own code, in three formats, labeled "Made with AI" (PRD rule 9 and section 11). In parts: the player for drawings, researched facts, the three formats, then sending them with the right credits. The last part changes a shared shape and Reels' credits sheet, so it names Ishar and Alex. Drawings stay out of Git | `pipeline/shorts/animated/`, and its own formats in `pipeline/shorts/` | C2 and C3. The last part needs C4 | One short of each format plays in the app with its label and credits, and one with a nightlife scene never shows to someone under 18 |

C5, C6 and C8 start against a small file of sample places and clips in the same shape as the real tables, so they do not wait for B2.

**Who approves shorts.** A person watches every short before it goes live; that rule does not change. Agree between the three of us who clears the queue each day, or shorts will pile up behind it.

**What Ishaan can run side by side**

| When | Worktrees that can be open together | Why they don't collide |
|---|---|---|
| During the foundation | F5, then C2 straight after it | C2 needs nothing from the app or the database |
| First round, M1 | C2, C3, C6, C8 and C11, as soon as F2 and F3 merge | The builder, the video host, the feed, the planner and the hours reader are separate folders. C11 needs no F3, so it can start earlier |
| Second round, M1 | C4, C5 and C7 together, once C3 has merged. C4 also needs C2 | Review, tagging and the license function are separate folders |
| M2 | C9 and C10 together, C12 after C9, C13 any time after C8, and C14 any time | C9, C10 and C14 add different stages to the builder. Agree any change to `run.ts` first, because all three touch it. C12 and C13 have their own folders |

If there is only time for one thing at a time in M1, the order is C2, C3, C4, C6, C8, C11, C5, C7. Fill the first 50 places of C11 by hand before C8's last check. That gets real shorts into a real feed first.

## Booking links

Booking links moved into Phase 1 on January 1, 2027 (PRD section 6.10). Alex said yes on January 2, to the move and to owning B14. Ishar hasn't answered yet, so S19's owner is still a suggestion.

| ID | Milestone | Owner | Builds | Owns | Needs first | Done when |
|---|---|---|---|---|---|---|
| B14 | M1 | Alex (agreed) | The tables for partner matches and taps, in the `finance` schema; the job that suggests which tour belongs to which place, for a person to check; the daily refresh of links and "from" prices; `booking-links`, which refuses anyone under 18; the two switches in config; a database test that ranking and the planner can't read any of it. The contract change for links is its own small pull request first | `supabase/functions/booking-links/`, `pipeline/booking/`, `src/lib/data/booking.ts`, a new migration in `supabase/migrations/` | B2. D11 for real links | A checked match returns its link and "from" price to an adult and nothing to a 17-year-old, and a tap is saved |
| S19 | M1 | Ishar (suggested) | The booking button on a stop and on a place page, with the partner's name, the "from" price and when it was checked, and the commission line. The mock doesn't draw it, so Ishar designs it first. It must not make the plan read as a booking site (`DESIGN.md`) | `src/components/booking/`, and one line each in the stop sheet and the place page | S4, S7, and B14's contract change | On an iPhone, a sample stop opens the partner's page; an under-18 account sees no button and no gap |

- **They don't hold up M1.** Both sit behind a switch. If they aren't ready when the rest of M1 is, M1 goes out with links off and they follow.
- **Links earn nothing until D11, D12 and the list in PRD section 18 are done.** Until then they are ordinary links to the same page.
- **C8 doesn't change.** The planner never knows which places have a link.

## What each of us needs from the others

Everything that crosses between two people is listed here, and nowhere else. **Hard** means the piece cannot start. **Soft** means it can be built and merged against sample data, and only the final check on real data waits.

| # | What is needed | From | Needed by | Hard or soft | Meanwhile |
|---|---|---|---|---|---|
| X1 | The Supabase project (Phase 0 item 7) | Ishaan | Alex: F2 | Hard | Alex drafts the migration on a private copy |
| X2 | The table list agreed | Alex: F2 | Ishar: F3 | Hard | Settled in the one sitting for F3 |
| X3 | The app shell and the contract | Ishar: F1, F3 | Alex: all of B but B2. Ishaan: C3, C6, C8 | Hard | F5, C2, B2 and B12 need neither |
| X4 | The development build | Ishar: F4 | Alex and Ishaan: every check on a phone, and Alex's push in B8 | Hard for push and TestFlight, soft for the rest | The iPhone simulator on each Mac, and private copies of the database |
| X5 | Places for the launch areas | Alex: B2 | Ishaan: C4's first real shorts, C5, C8. Ishar: S2's city names | Soft for building, hard for publishing a short that names a real place | The saved places file from F5, and a sample city list from F3 |
| X6 | The playback module | Ishaan: C3 | Ishar: S5 | Soft | S5 plays sample video files kept in the app |
| X7 | Upload from the phone | Ishaan: C3 | Ishar: S11. Alex: B9 | Soft for S11, hard for B9's clip removal | S11 stops at the Post button; B9 builds export and the report queue first |
| X8 | Real shorts and clips with places | Ishaan: C4, C5 | Ishar: S5, S4. Alex: B5's add to trip, B11's clip results | Soft | Sample clips |
| X9 | The plan function | Ishaan: C8 | Alex: B5's "Build the plan", B6's placing a voted stop. Ishar: S9 | Soft | B5 returns the sample plan; B6 keeps a voted place in the trip's ideas |
| X10 | Trips and votes | Alex: B5, B6 | Ishaan: C8's group plans | Soft | The tables exist from F2; use seed trips |
| X11 | Follows | Alex: B4 | Ishaan: C6's Following | Soft | The table exists from F2; use seed follows |
| X12 | Sign-in | Alex: B1 | Everyone's last check on a phone | Soft | Seed people on a private copy |
| X13 | The Meta app ID (Phase 0 item 8) | Ishaan | Ishar: S12's share to Instagram | Soft | Save to the camera roll works without it |
| X14 | The `pipeline/` setup | Ishaan: F5 | Alex: B2 | Hard | F5 needs nothing, so it is the first thing Ishaan merges |
| X15 | The "From Strae" badge and credits in the player | Ishar: S5 | Ishaan: C4's done check | Soft | C4 checks the badge and credits in the dashboard until S5 merges |
| X16 | Searches that found nothing | Alex: B11 | Ishaan: C10's topic picker | Soft | Pick topics from the areas with the fewest clips |
| X17 | A confirmed phone number on the account | Alex: B1 | Ishaan: C7's check on who can post | Soft | The field exists from F2; use seed people with and without it |
| X18 | The upload terms and both removal forms | Alex: B12 | Ishaan: turning uploads on for testers, after C4 and C7 | Hard for turning uploads on, soft for building them | Build and test uploads between the three of us |
| X19 | The "Hours not confirmed" mark on a stop: a field in the contract, and how it looks | Ishar: F3, S9 | Ishaan: C8 | Soft | C8 returns it, and the screen ignores it until S9 shows it |
| X20 | What the contract needs that the database doesn't have yet, listed by owner in [the table list](tables.md#what-the-contract-still-needs) | Alex and Ishaan | Ishar: the screens that show it | Soft | Sample data |
| X21 | Best months and country photos. City and landmark photos are Ishar's own S20 | Ishaan: C12 | Ishar: S4, S10. Ishaan: C8 reads the months | Soft | The page leaves them out when they are empty |
| X22 | The shape of a booking link in the contract | B14 (Alex) | S19 (Ishar, suggested) | Hard | In the contract since January 2, with sample links: `src/lib/data/booking.ts` |

Three things keep this list short. All tables are made once, in F2, so no backend piece waits for another's tables. Screens only know the contract, so no screen waits for a backend piece. And each data file has exactly one owner.

The two that matter most now are X5 and X4. Real shorts need Alex's places, and anything on a phone needs Ishar's build, so B2 and F4 are the first things Alex and Ishar finish.

## If we fall behind

Stop at a milestone before cutting inside one. The shorts builder and creator uploads are not on any cut list, because they fill the feed.

Inside M2, guides go before lists, and the nightly run goes before either: one of us can run the builder's command each day.

Inside M3, things go in this order, first at the top:

1. The Everyone board. Friends boards stay
2. The story cards not in the mock: In four, the title card, the contact sheet, the invite tag, Your globe and the place card. The pass and receipt stay. The route card has already moved to Later
3. Offline trips

**Don't turn on uploads for testers until** the upload terms, the public copyright page, both removal forms and the review queue all work (B12, C4 and C7). Until then only the three of us post.

Never cut: sign-up with the age check, the privacy defaults, report, block and delete account, the plan validator, a person's approval of every short, and the two tests in `CLAUDE.md`.

Booking links (B14, S19) can slip past M1 without holding it, but they stay in Phase 1.

## Checking in

- **Start of a session:** read `docs/now.md`. Under your name, list the pieces you have open by ID.
- **Blocked:** say so the same day in your "Blocked by" line, naming the X number or the person. Carry on against sample data. After 48 hours anyone may take the blocking piece, and names its usual owner in the pull request.
- **Weekly demo:** each of us shows our pieces on our own iPhone. The first draft set this for Sundays at 12pm Eastern; confirm the time between the three of us.
- **Done** means what `CLAUDE.md` says under "Before you say done", plus the mock screens named in the piece, seen on an iPhone.

## Risks

| Risk | Early warning | Fallback |
|---|---|---|
| The shorts look generic, or the footage isn't of the city named | The footage check in C2 rejects most clips for a topic, or we reject most shorts in the queue | Keep shots neutral and don't name the place on screen, as the PRD says; add our own and creators' footage to the footage step; animated shorts (C14) for places with too little footage; sign more creators |
| Shorts pile up waiting for approval | More than a day's shorts are in the queue | Fewer shorts a night; share the queue between all three |
| Too few clips | Under about 30 live clips for an area when M1 is otherwise ready | Fewer launch areas; more quick clips per area; creators |
| The globe is too slow or can't be drawn as designed | S1's first test misses 2 seconds on an iPhone 12 | A simpler globe with the same lights and routes; the look is tuned later |
| The photo import is slow or wrong on real libraries | S2 on our own three phones | Keep the review step, which already lets people fix trips, and lean on adding by hand |
| The agent's plans keep failing the validator | More than one in three test plans needs the fallback | Fewer places per plan and a tighter prompt; the code-built plan always works |
| A native package forces a new build on everyone mid-week | A pull request adds one | Batch them: F1, F4 and F5 install what we know we need |
| Apple rejects the TestFlight build | A rejection in B10 | Fix what it names. The usual causes are report, block, deletion and policy links, which S14, B9 and B10 cover |
| The ten launch areas spread the clips too thin | Any area has under about 30 live clips while others have plenty | Fill the areas in order, a few at a time, and show an area in the app only when it is full enough |
| A partner turns us down or is slow | No answer two weeks after applying | Keep ordinary links, and go out with the other partner alone |
| Costs run past what we expect | A bill or alert we did not plan for | Spending alerts on every paid account when it is created; the builder's own cap per short and per month |
