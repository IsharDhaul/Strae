# Phase 1 plan

The build plan for the 4-week starter app. Read this before adding a feature.

Written on 2026-12-23 from a planning session with Ishar. **Every decision below still needs Ishaan and Alex to confirm it.** We decide by majority, and a major PRD edit needs one other co-founder.

The PRD, linked in the [README](../README.md), is the source of truth. Where this plan differs from it, Ishar has the list of PRD edits to propose. Business details stay out of this file because the repo is public.

Week 1 starts when every item in [Phase 0](phase-0.md) is done. There is no outside deadline.

## Goal

By the end of week 4, a tester can open Strae on an iPhone, swipe a feed of travel clips, like what they want to do, and get a checked weekend plan for one city, alone or with friends.

## Does it fit?

Probably not all of it. The feed, tagging, likes, the trip agent with its checking code, sign-in and chat are a full four weeks for three people new to app development. Uploads with moderation, search, similarity ranking, group plans, voting and rankings come on top.

We chose to keep everything in and let the cut order below do the work if a week slips. Expect rankings and voting to be the first to go.

## Scope

### In

| # | Feature | What it means in Phase 1 |
|---|---|---|
| F1 | Feed | The app opens on a general travel feed. Instagram reels for invited testers, uploads for everyone |
| F2 | Likes, shares and watch events | Like, share, watched to the end, replayed, skipped in under 2 seconds |
| F3 | Sign-in with age | Email sign-in. Sign-up asks for birth year. Accounts start at 16 |
| F4 | Traveler type | Picked at sign-up. Seeds the first feed |
| F5 | Data consent | An optional switch at sign-up and in Settings, off by default. The wording lives in the PRD |
| F6 | AI tagging | Gemini Flash-Lite tags every clip and flags nightlife |
| F7 | Taste scoring and feed ranking | Weights on tags, then similarity scores |
| F8 | Search | Find clips by place or tag |
| F9 | Itinerary | A weekend city plan: morning, afternoon and evening for each day, stops grouped by area, a map, and travel times |
| F10 | Uploads and tiers | Upload a video with a place and a caption. Two tiers: Uploader and Creator |
| F11 | Safety | Approval queue, report, block, contact email, account deletion |
| F12 | Group trips | Join by a six-character code. One city, one plan from everyone's likes. Up to eight people |
| F13 | Trip chat | Live text chat inside a trip |
| F14 | Voting | Members vote stops in or out before the plan is built |
| F15 | Rankings | A first version that ranks people. See the open question under decision 15 |
| F16 | Release | A TestFlight build, a public privacy policy and terms |
| F17 | Analytics | Crash reports (Sentry) and usage tracking (PostHog). Built last. Nothing else may depend on it |

### Out

- Booking links
- Android
- Changing a plan by chatting with the agent ("swap this stop")
- Tappable invite links, notifications, photos or reactions in chat
- Cost splitting, per-person schedules, more than one plan per trip
- AI rejecting uploads automatically
- Uploads from under-18 accounts
- Any sale or sharing of user data
- Meta App Review and forming a company. We decide both at the week 4 checkpoint
- The Import tier from the PRD

### Cut order

If we fall behind, features go in this order, first at the top. We check it at each Sunday demo.

1. Rankings (F15)
2. Voting on stops (F14)
3. Search (F8). A place picker replaces it
4. Similarity-score ranking (part of F7). Simple tag matching replaces it
5. Uploads and tiers (F10), with the approval queue
6. Group plans (the pooled plan in F12). Trips go solo and chat stays
7. Shares (part of F2)

Never cut: the feed, likes, tagging, sign-in with age, the itinerary and its checking code, and trip chat.

**One condition.** If the week 1 Instagram test returns too few playable reels, uploads become protected and leave this list, because they are then the only other way to fill the feed.

## Decisions

Each one was answered by Ishar on 2026-12-23. "Confirm" is who still has to say yes.

| # | Decision | Confirm |
|---|---|---|
| 1 | **Places.** We start with two to five places. The list is not picked yet. Few clips over many places makes each one look empty, and a weekend plan needs about 30 playable clips in one city | Ishaan and Alex, who also help pick |
| 2 | **Creator permission.** Alex builds the creator list and sends the messages from the Strae Instagram account, using one agreed message. Each yes is recorded in a private table: handle, date, what they agreed to (showing their reels with credit, and AI tagging), proof, and how to withdraw. A clip without a record cannot reach the feed. Names and the list stay out of this repo | Ishaan and Alex |
| 3 | **Who sees reels.** Until Meta approves the app, only people invited as testers on our Meta app see Instagram reels. Ishaan invites them, and one of us then switches on a flag on their Strae account. The database enforces the flag. Everyone else sees uploads only. Meta allows up to 50 testers on an app that is not linked to a verified business | Ishaan and Alex |
| 4 | **A reel with no video.** Intake drops it. If a link fails at play time, the feed moves to the next clip and marks that one for a recheck. We do not show a cover image with a link out to Instagram | Ishaan and Alex |
| 5 | **Meta approval.** We decide at the week 4 checkpoint whether to form a company and apply. Until then we only do groundwork we need anyway: a domain, a public privacy policy, opt-in records, and a note of which API calls we would ask review for | Ishaan and Alex |
| 6 | **Upload safety.** The smallest set: every Uploader clip waits for one of us to approve it, with Gemini's tags shown beside it. Report on every clip, profile and chat message, which hides the item for the reporter at once, and we review within 24 hours. Block hides both people from each other. A support email in Settings. Account deletion in Settings | Ishaan and Alex |
| 7 | **Tiers.** Two. An Uploader's clips wait for approval. A Creator is invited by us, publishes at once and gets a badge | Ishaan and Alex |
| 8 | **Age.** Accounts start at 16. Sign-up asks for birth year. Under-18 accounts cannot upload in Phase 1, see no nightlife, and are left out of anything built from the consent switch | Ishaan and Alex |
| 9 | **What we store.** Likes, watch events, skips, shares, searches, traveler type, birth year, itineraries and trip membership. Each event records its user, time, place or tag, and whether its clip came from Instagram or an upload. Data from Meta's API is never sold (hard rule 10), so anything from an Instagram clip is left out of consent-based reports by default | Ishaan and Alex |
| 10 | **Consent.** One switch, off by default, with the date and wording version saved. The privacy policy lists every use of data and every company that receives it | Ishaan and Alex |
| 11 | **First feed test.** About 20 of our own vertical travel videos, 10 to 30 seconds each, on Mux's pay-as-you-go plan. The free plan stores 10 videos at most. "Smooth" is defined under week 1 | Ishaan and Alex, because it is a spend |
| 12 | **Contract.** Tables first. Alex writes the first migration on day 1, types are generated from it, and screens use sample rows behind a short list of data functions until real queries replace them | Ishaan and Alex |
| 13 | **Trip agent.** Four steps: pool, score in our code, one Claude Sonnet call, check in our code. One retry, then a plain plan built by code. See "The trip agent" | Ishaan and Alex |
| 14 | **Place hours.** The free place data does not reliably include opening hours or prices. Alex fills in hours and a price band for the places that appear in our clips, from each venue's own website. A place with no hours cannot be scheduled, unless it is marked always open | Ishaan and Alex |
| 15 | **Group trips.** Join by code, one city, one plan from everyone's likes where overlap scores higher, text chat, and voting on stops. **Open:** what rankings can rank in Phase 1, when no travel history exists. This plan assumes counts from built plans and likes, shown only among people who share a trip. That assumption needs all three of us | Ishaan and Alex |
| 16 | **Demo.** Sunday at 12pm Eastern, 5pm GMT, for 30 minutes. Each of us shows our part on our own iPhone against the week's checkpoint. Pull requests that change a screen carry a short screen recording | Ishaan and Alex |
| 17 | **Blocked.** One rule for everyone. See "If you are blocked" | Ishaan and Alex |
| 18 | **Backend.** Shared by all three, as in `CLAUDE.md`. Alex takes the easier backend tasks. Harder ones sit with Ishaan | Ishaan and Alex |
| 19 | **Scope.** Everything in, with the cut order above | Ishaan and Alex |

### Outside rules we checked on 2026-12-23

These shaped the decisions. They are not legal advice. Check them again before acting on them.

- **Meta, missing video.** The API leaves out a reel's video link when the reel uses licensed or library audio, or when its owner has turned off downloads. Many travel reels use library music. [Changelog](https://developers.facebook.com/documentation/instagram-platform/changelog)
- **Meta, who can see data.** Standard Access is for apps used by people who hold a role on them. Wider use needs Advanced Access, which needs App Review and a verified registered business. [Access levels](https://developers.facebook.com/documentation/development/graph-api/overview/access-levels), [App Review](https://developers.facebook.com/documentation/instagram-platform/app-review)
- **Meta, testers.** Up to 50 on an app not linked to a verified business. [App roles](https://developers.facebook.com/documentation/development/build-and-test/app-roles)
- **Apple, user content.** Filtering before posting, reporting, blocking and published contact details. Creator apps restrict by declared or verified age. Accounts can be deleted in the app. TestFlight builds follow the same guidelines. [Guidelines 1.2, 1.2.1, 2.2 and 5.1.1](https://developer.apple.com/app-store/review/guidelines/)
- **Apple, consent.** Consent before collecting usage data, and an easy way to withdraw it. The policy states every use.
- **Mux.** The free plan stores up to 10 videos. [Pricing](https://www.mux.com/pricing)
- **Place data.** Foursquare lists hours and price as paid attributes. [Schemas](https://docs.foursquare.com/data-products/docs/places-pro-and-premium)

## The contract between screens and backend

### How it works

1. Tables are the contract. Types are generated from them and never edited by hand.
2. Screens never query the database directly. They call the data functions below, which live in `src/lib/`.
3. In week 1 the data functions return rows from one labelled sample file. Task 2.9 swaps in real queries and deletes that file.
4. Shapes that are not tables go in one shared file in `src/lib/`.
5. Every table has row-level security (hard rule 7). No table has a column for an Instagram video link (hard rule 3).

### First tables (week 1, task 1.1)

| Table | Columns |
|---|---|
| `profiles` | `id`, `display_name`, `birth_year`, `traveler_type`, `tier` (uploader or creator), `can_see_instagram`, `created_at` |
| `creator_optins` | `id`, `handle`, `agreed_at`, `scope`, `proof_ref`, `withdrawn_at`. Private: only we can read it |
| `places` | `id`, `name`, `category`, `city`, `area`, `location`, `hours`, `always_open`, `price_band`, `source`, `source_id` |
| `clips` | `id`, `source` (instagram or upload), `creator_optin_id`, `uploader_id`, `instagram_media_id`, `mux_playback_id`, `caption`, `place_id`, `tags`, `embedding`, `nightlife`, `status` (pending, live, hidden or unavailable), `created_at` |
| `likes` | `user_id`, `clip_id`, `created_at` |

### Later tables

| Week | Table | What it holds |
|---|---|---|
| 2 | `events` | `user_id`, `clip_id`, `kind` (watched, replayed, skipped, shared, searched), `clip_source`, `place_id`, `created_at` |
| 2 | `consents` | `user_id`, `granted`, `wording_version`, `changed_at` |
| 3 | `itineraries` | `id`, `owner_id`, `trip_id`, `city`, `plan` (the Itinerary shape), `created_at` |
| 3 | `trips`, `trip_members` | A trip's city, dates and join code, and who is in it |
| 3 | `reports`, `blocks` | Who reported or blocked what, and when we reviewed it |
| 4 | `messages` | `trip_id`, `sender_id`, `body`, `created_at` |
| 4 | `votes` | `trip_id`, `user_id`, `place_id`, `vote` |

### Shapes that are not tables

Agreed in task 2.10, before the agent or the itinerary screens start.

- **FeedClip:** what the feed shows for one clip. `id`, `source`, `caption`, `creator_name`, `place_name`, `city`, `liked_by_me`, and either a Mux playback ID or a short-lived video link.
- **Itinerary:** `city`, and a list of days. Each day has `date` and three slots: `morning`, `afternoon`, `evening`. Each slot is a list of stops.
- **Stop:** `place_id`, `name`, `area`, `reason` (one sentence), `start_time`, `minutes_from_previous`.
- **CheckResult:** `passed`, and a list of problems, each with a `stop` and a `rule` (closed, too far, over budget, not in our database).

### Data functions

| Week | Functions |
|---|---|
| 1 | `getFeed`, `likeClip`, `unlikeClip`, `getProfile`, `saveProfile` |
| 2 | `recordEvent`, `shareClip`, `searchClips`, `setConsent`, `setTravelerType` |
| 3 | `buildItinerary`, `getItinerary`, `startUpload`, `deleteAccount` |
| 4 | `createTrip`, `joinTrip`, `sendMessage`, `castVote`, `report`, `block`, `getRankings` |

## The trip agent

1. **Pool.** The places from clips this user liked, in one city. For a group, every member's liked places.
2. **Score, in our code.** Rank by likes and taste tags. For a group, a place liked by more members scores higher, and votes move it up or out. Keep about the top 12.
3. **One Claude Sonnet call.** It gets place IDs, names, categories, areas and hours. It never gets a name, email, phone number or home address (hard rule 6). It returns the Itinerary shape with one sentence on why each stop was chosen.
4. **Check, in our code.** Every stop is in our database, open in its slot, reachable from the last stop in time, and within the price band for the budget. Travel time starts as straight-line distance turned into minutes.

If the check fails, the problems go back for one retry. If it fails again, our code builds a plain plan by area with no model. No plan is shown until it has passed (hard rule 5).

## How to read the tasks

- Each task is sized for one Claude Code session and one pull request, unless it says "no code".
- **Depends on** lists task numbers that must be merged first. "Phase 0" means the [Phase 0 checklist](phase-0.md).
- **Done when** is something you can see, on a phone wherever that is possible.
- Everyone works the same way: the same task format, the same self-review from `CLAUDE.md`, and the same rules.
- The usual owner is named. Anyone may work in any folder, and names the usual owner in the pull request.

## Week 1

**Checkpoint:** 20 of our own clips swipe smoothly on a real iPhone, and we know how many Instagram reels we can play.

**"Smooth" means all five, on Wi-Fi and on mobile data:**

1. The first clip is playing within one second of the feed opening.
2. After a swipe, the next clip is playing within half a second, with no spinner and no black frame.
3. Only one clip's sound plays at a time, including during the swipe.
4. Three passes through all 20 clips with no stutter, freeze or crash.
5. Sound and video stop when you leave the app, and resume on the same clip when you return.

| # | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 1.1 | Write the first migration for the five first tables, with row-level security, and generate the types. Agree the columns with all three in one sitting first | Alex | Phase 0 | The tables show in the Supabase dashboard and the type check passes |
| 1.2 | Email sign-in. A profile row is created at sign-up with birth year. Under 16 is refused | Alex | 1.1 | You can sign up on your iPhone, close the app, and still be signed in |
| 1.3 | Build the creator list for the chosen places and send the first messages. No code. The list stays private | Alex | Decision 1 | At least 20 creators have been messaged and each reply is logged |
| 1.4 | Test Instagram access on about 20 creator accounts and count how many reels come back with a video. Results stay out of the repo | Ishaan | Phase 0 | All three of us know the number at the Sunday demo |
| 1.5 | Move Mux to pay-as-you-go and load about 20 of our own clips. Needs a yes, because it is a spend | Ishaan | Phase 0 | Each clip has a row in `clips` and plays in a browser |
| 1.6 | Start reel intake: for a creator with an opt-in record, save each reel's ID, caption and date. Never the video or its link | Ishaan | 1.1, 1.4 | Rows for one test account show in the Supabase dashboard |
| 1.7 | App shell: tabs for Feed, Trips, Ranks and Profile, using the existing theme | Ishar | Phase 0 | You can move between four empty tabs on your iPhone |
| 1.8 | Data functions for week 1, returning rows from one labelled sample file | Ishar | 1.1 | The feed tab lists 20 sample clips by caption |
| 1.9 | Swipe feed with expo-video, one clip per screen, next clip loaded ahead | Ishar | 1.5, 1.8 | The five "smooth" checks pass on your iPhone |
| 1.10 | Sign-in, birth year and profile screens | Ishar | 1.2 | A new person can sign up and see their profile on an iPhone |

**Spare tasks, if blocked:** Ishaan, read the Gemini video docs and write the tag list. Ishar, the empty, loading and error states for the feed. Alex, draft the creator message and the report-review routine.

## Week 2

**Checkpoint:** real tagged clips are in the feed, with likes, shares and search.

| # | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 2.1 | Migration for `events` and `consents`, plus the `can_see_instagram` rule on clips | Alex | 1.1 | A like and a skip from your iPhone show as rows in the dashboard |
| 2.2 | Record each creator's yes in `creator_optins`, and make a clip without a record impossible to mark live. Data entry plus one small migration | Alex | 1.3, 1.6 | A reel from a creator with no record never shows in the feed |
| 2.3 | Upload storage: a function that starts a direct upload to Mux and saves the clip as pending. Refuses under-18 accounts | Alex | 1.5, 1.2 | A test upload shows in the dashboard as pending |
| 2.4 | Search function: clips by place name or tag | Alex | 2.6, 2.7 | Typing a place name on your iPhone returns its clips |
| 2.5 | Enrol in the Apple Developer Program as an individual. No code. Needs a yes, because it is a spend. Agree whose name it is in | Alex | none | The account is active and all three have access |
| 2.6 | Load place data for the chosen places from Foursquare and Overture open data into `places` | Ishaan | 1.1, Decision 1 | A known landmark in each place shows in the dashboard with its location |
| 2.7 | Tagging: Gemini reads each clip and returns tags, a nightlife flag and an embedding. An Instagram reel is read from a fresh link and nothing is kept | Ishaan | 1.6, 1.5 | Every live clip shows its tags in the dashboard |
| 2.8 | Link refresh and place matching: a function gives a signed-in tester a fresh video link for a reel, and each clip is matched to a place. Unmatched clips go on a review list | Ishaan | 2.1, 2.6, 2.7 | A reel plays on a tester's iPhone, and does not for an account without the flag |
| 2.9 | Swap sample data for real queries and delete the sample file. The feed drops a clip whose video fails and moves on | Ishar | 2.8 | The feed on your iPhone shows real tagged clips and no sample ones |
| 2.10 | Agree and write the shapes that are not tables, with all three | Ishar | none | The shared file is merged and the type check passes |
| 2.11 | Like and share buttons, and watch, replay and skip events | Ishar | 2.1 | Liking, sharing and skipping on your iPhone each save a row |
| 2.12 | Traveler-type step and the consent switch at sign-up, plus the switch in Settings | Ishar | 2.1 | A new account picks a type, and the switch is off until turned on |
| 2.13 | Search screen | Ishar | 2.4 | You can search a place on your iPhone and open a clip from the results |
| 2.14 | Fill in opening hours and a price band for each place that has a clip. No code. Carries on through week 3 | Alex | 2.8 | Every place with a live clip has hours or is marked always open |

**Spare tasks, if blocked:** Ishaan, the checking code (3.4) needs only the shapes from 2.10. Ishar, the itinerary screens on a sample plan (3.6). Alex, place hours (2.14) and the policy draft (3.12).

## Week 3

**Checkpoint:** a user's likes produce a checked itinerary.

| # | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 3.1 | Migration for `itineraries`, `trips`, `trip_members`, `reports` and `blocks` | Alex | 2.1 | The tables show in the dashboard with row-level security on |
| 3.2 | Approval queue: a saved view in the Supabase dashboard of pending uploads with their tags, where one of us sets a clip live or hidden. Creator-tier clips skip it | Alex | 2.3, 2.7 | An Uploader's clip appears in the feed on an iPhone only after approval |
| 3.3 | Account deletion: removes the profile, likes, events, consent and uploads, including the files on Mux | Alex | 2.3 | Deleting a test account on an iPhone removes its rows and its clips |
| 3.4 | Checking code with tests: rejects closed venues, impossible travel times, blown budgets and places not in our database | Ishaan | 2.10 | The tests pass, and a plan with a closed venue is rejected |
| 3.5 | Taste scoring: weights on each clip's tags per user. Share +4, like +3, watched to the end or replayed +2, skipped −1 | Ishaan | 2.1, 2.7 | After liking five food clips on an iPhone, your top tags in the dashboard are food tags |
| 3.6 | Itinerary screens: pick city, dates and budget, the reveal, then the day view. Built on a sample plan first | Ishar | 2.10 | You can step through a sample weekend plan on your iPhone |
| 3.7 | Feed ranking: similarity scores, never two clips in a row from one creator, and clips outside your tastes mixed in. With the test that no money field can reach ranking | Ishaan | 3.5 | After liking food clips, the next ten clips on your iPhone lean towards food |
| 3.8 | Trip agent: pool, score, one Claude Sonnet call, check, retry and fallback | Ishaan | 3.4, 3.5, 2.14, 3.1 | Tapping "build plan" on an iPhone returns a plan that passed the check |
| 3.9 | Move to a development build and add Mapbox. Needs a yes, because the app stops opening in Expo Go | Ishar | 2.5 | All three have the development build on their iPhones and a map shows |
| 3.10 | Map of the plan's stops with travel times between them | Ishar | 3.9, 3.6 | The plan's stops show on a map on your iPhone in order |
| 3.11 | Connect the itinerary screens to the real agent, and add the upload screen | Ishar | 3.8, 2.3 | Your own likes produce a plan on your iPhone, and you can upload a clip |
| 3.12 | Draft the privacy policy and terms, and buy a domain. No code. The domain needs a yes | Alex | Decisions 9 and 10 | Both drafts are shared with all three, and the domain is ours |

**Spare tasks, if blocked:** Ishaan, the fix list from tester feedback. Ishar, report and block screens (4.7). Alex, place hours, and inviting testers to TestFlight and the Meta app.

## Week 4

**Checkpoint:** the remaining features work, and testers have a TestFlight build.

| # | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| 4.1 | Migration for `messages` and `votes`, with live updates on messages | Alex | 3.1 | A message row added in the dashboard appears without a refresh |
| 4.2 | Trip functions: create a trip with a join code, join by code, up to eight members | Alex | 3.1 | Two test accounts end up in one trip |
| 4.3 | Apply blocks and reports to the feed, search and chat queries | Ishaan | 3.1, 4.1 | A blocked person's clips and messages vanish from your iPhone |
| 4.4 | Group plan: pool every member's liked places, score overlap higher, apply votes | Ishaan | 3.8, 4.1, 4.2 | A place two members liked appears in the group plan ahead of a place one liked |
| 4.5 | Trip screens: create, show the code, join, and the member list | Ishar | 4.2 | Two iPhones join the same trip by code |
| 4.6 | Trip chat screen, text only | Ishar | 4.1, 4.5 | A message sent on one iPhone appears on the other within a second or two |
| 4.7 | Report and block on clips, profiles and messages. Settings with the support email, policy and terms links, and delete account | Ishar | 3.1, 3.3, 4.3 | You can report a clip, block a person and delete your account on your iPhone |
| 4.8 | Publish the policy and terms on the domain, and set up the support inbox. No code | Alex | 3.12 | Both links open from Settings on an iPhone, and a test email arrives |
| 4.9 | Voting screen and function: members vote stops in or out before the plan is built | Ishar | 4.4, 4.5 | A stop voted out by the group is missing from the rebuilt plan |
| 4.10 | Rankings: the function and the screen, using the assumption under decision 15 | Ishar | 4.2, Decision 15 | The Ranks tab on your iPhone lists the people you share a trip with |
| 4.11 | TestFlight: build, submit for Apple's beta review by the middle of the week, and invite testers. Each tester who should see reels is also invited on the Meta app | Alex | 2.5, 4.7, 4.8 | A friend installs Strae from TestFlight |
| 4.12 | Crash reports (Sentry), then usage tracking (PostHog), which respects the consent switch. Last of all | Ishaan | 4.11 | A test crash shows in Sentry, and nothing else in the app depends on either tool |

**Spare tasks, if blocked:** the fix list from testing, for all three.

## Coverage

Every in-scope feature has a screen task, a backend task and a data task.

| Feature | Screen | Backend | Data |
|---|---|---|---|
| F1 Feed | 1.9, 2.9 | 1.6, 2.8 | 1.1 |
| F2 Likes, shares, events | 2.11 | 1.8, 2.1 | 1.1, 2.1 |
| F3 Sign-in with age | 1.10 | 1.2 | 1.1 |
| F4 Traveler type | 2.12 | 2.1 | 1.1 |
| F5 Consent | 2.12 | 2.1 | 2.1 |
| F6 Tagging | 2.9 | 2.7 | 1.1 |
| F7 Taste and ranking | 2.9 | 3.5, 3.7 | 2.1 |
| F8 Search | 2.13 | 2.4 | 2.6 |
| F9 Itinerary | 3.6, 3.10, 3.11 | 3.4, 3.8 | 2.6, 2.14, 3.1 |
| F10 Uploads and tiers | 3.11 | 2.3, 3.2 | 1.1 |
| F11 Safety | 4.7 | 3.2, 3.3, 4.3 | 3.1 |
| F12 Group trips | 4.5 | 4.2, 4.4 | 3.1 |
| F13 Trip chat | 4.6 | 4.1 | 4.1 |
| F14 Voting | 4.9 | 4.4, 4.9 | 4.1 |
| F15 Rankings | 4.10 | 4.10 | 3.1 |
| F16 Release | 4.7 | 4.11 | 4.8 |
| F17 Analytics | none needed | 4.12 | held by Sentry and PostHog |

## If you are blocked

1. Say so the same day in your "Blocked by" line in [now.md](now.md): what you are waiting for, and from whom.
2. Build against the contract, not the person. Carry on with sample data in the agreed shape.
3. Pick up your spare task for the week.
4. After 24 hours, message the group. After 48 hours, anyone may take the blocking task, and names its usual owner in the pull request.
5. If you are stuck on a bug, the two-tries rule in `CLAUDE.md` applies. Write down what was tried and bring it to the group.
6. If the block is a decision, two of three can decide.

## Risks

| Risk | Early warning | Fallback |
|---|---|---|
| Too few Instagram reels come back with a video | Task 1.4 returns fewer than about 30 playable reels for a place | Uploads become protected. We film and upload clips ourselves, ask creators to upload directly, and start with fewer places |
| Creators do not reply or say no | Fewer than five yeses by the end of week 1 | Widen the list, ask people we know first, and fill the feed with uploads |
| The feed is not smooth | Any of the five checks fails at the week 1 demo | Shorter clips at lower quality, load only one clip ahead, and spend week 2's first days on it before adding features |
| Tagging a reel without keeping a copy does not work | Task 2.7 cannot read a reel from its link | Tag from the caption and cover image, and add tags by hand for the first clips |
| Testers will not accept a Meta invite | Fewer than ten testers accepted by week 3 | Those testers see uploads only, which the app already supports |
| Places are missing hours | Task 2.14 is under half done at the week 2 demo | Limit plans to places with hours, and split the data entry across all three |
| The development build breaks the app | Task 3.9 is not on all three iPhones within two days | Keep the plan as a list with travel times and add the map after Phase 1 |
| The agent's plans keep failing the check | More than one in three test plans needs the fallback | Tighten what the model is asked for, give it fewer places, and lean on the code-built plan |
| Apple's beta review rejects the build | A rejection in week 4 | Fix what it names. The usual causes are missing report, block, deletion or policy links, which task 4.7 covers |
| The scope does not fit | A checkpoint is missed at a Sunday demo | Apply the cut order from the top, the same day |
| Costs run past what we expect | A bill or usage alert we did not plan for | Set spending alerts on Mux, Gemini and Anthropic when each key is made, and pause tagging of new clips first |
| One account is in one person's name | That person is away when the account is needed | All three have access to every account, and logins live in the password manager |

## Accounts and keys

Keys go in `.env` and the password manager, never in the repo. Each paid step needs a yes first.

| When | Account or key | Who | Cost |
|---|---|---|---|
| Phase 0 | Supabase project, Instagram professional account, Meta developer app, Expo | Ishaan, all three | Free |
| Week 1 | Mux on pay-as-you-go | Ishaan | Usage-based |
| Week 2 | Gemini key | Ishaan | Usage-based |
| Week 2 | Access to the Foursquare and Overture open place data | Ishaan | Free |
| Week 2 | Apple Developer Program | Alex | $99 a year |
| Week 3 | Anthropic key | Ishaan | Usage-based |
| Week 3 | Mapbox token | Ishar | Free to start |
| Week 3 | Expo build service (EAS) | Ishar | Free to start |
| Week 3 | Domain | Alex | A yearly fee |
| Week 4 | Support email on the domain | Alex | Free or low |
| Week 4 | Sentry, then PostHog | Ishaan | Free to start |
