# Decisions

Each entry has a date, the decision and why. Add new ones at the bottom of their section. If a decision changes, add a new entry instead of rewriting the old one.

## Repo

| Date | Decision | Why |
|---|---|---|
| 2026-12-23 | One public GitHub repo | GitHub Actions is free on public repos |
| 2026-12-23 | The repo is `IsharDhaul/Strae`, on Ishar's personal account. Ishaan and Alex are collaborators | It is the quickest setup. We can move it to an organization later |
| 2026-12-23 | Keys, revenue plans, competitor notes and creator names stay out. The PRD is linked or shared, never copied in | Anyone can read the repo and its history |
| 2026-12-23 | No license. The README says all rights are reserved | We keep our rights, and can add a license later |
| 2026-12-23 | One project: app in `src/`, backend in `supabase/`, clip work in `pipeline/` | It matches the Expo and Supabase defaults and keeps us out of each other's files |
| 2026-12-23 | npm and Node 24 | npm comes with Node, and Node 24 has long-term support |
| 2026-12-23 | Every change goes through a branch and a pull request. The author reviews and merges it, with no approval needed | We see each change before it reaches `main`, and nobody waits on anyone |
| 2026-12-23 | Force pushes to `main` and deleting `main` are blocked | Either could wipe out someone's work |
| 2026-12-23 | Branches are named like `ishar/swipe-feed` | You can see whose it is |
| 2026-12-23 | GitHub checks types and linting only | There are no features to test yet |
| 2026-12-23 | Tasks live in `docs/now.md`. GitHub Issues is off | One place to look, and Claude Code can read it |
| 2026-12-23 | Expo SDK 58, run through Expo Go. We move to a development build when we add Mapbox or share-sheet import | Expo Go is the fastest way onto our phones, but it cannot run those two |

## Working rules

| Date | Decision | Why |
|---|---|---|
| 2026-12-23 | Claude can add free packages, run migrations that only add things, delete files, push its branch and merge its own pull request without asking | We want to move fast, and git can bring files back |
| 2026-12-23 | Claude reads its own diff and merges once checks pass. This changes the Repo rule that the author reviews first, so a person may not see a change before it reaches `main` | Nobody waits, and the checks before "done" are stricter in return |
| 2026-12-23 | Claude needs a yes to spend money, create an account, delete or rewrite data in the real database, break Expo Go, or discard someone else's unmerged work | These are costly, hard to undo or stop all three of us |
| 2026-12-23 | Claude works in any folder, and names the usual owner in the pull request | Most features need both screen and backend work |
| 2026-12-23 | TypeScript types are generated from the Supabase schema. Shapes that are not tables go in one shared file in `src/lib/` | A renamed column then fails the type check instead of breaking a screen |
| 2026-12-23 | Only the itinerary validator and the ranking rule get tests for now | They are the riskiest parts, and screens still change every week |
| 2026-12-23 | Before saying "done", Claude runs the checks, looks at screen changes in the simulator, reads its diff and says what it could not check | Claude merges its own work, so it has to show proof |
| 2026-12-23 | Claude reads `docs/now.md` at the start of a session and other docs only when needed. It updates docs in the same pull request as the work | It keeps our three Claudes in step without slowing each session |
| 2026-12-23 | Shared rules go in `CLAUDE.md`. Personal preferences go in `CLAUDE.local.md`, which git ignores and which cannot loosen a shared rule | One person's settings should not change how everyone's code is built |
| 2026-12-23 | A small shared Claude Code settings file comes next, in its own pull request. Shared commands wait until we know what we repeat | Settings can enforce rules that `CLAUDE.md` only asks for |

## Design

## Phase 1

Answered by Ishar on 2026-12-23 while writing [phase-1.md](phase-1.md). Each one still needs Ishaan and Alex to confirm.

| Date | Decision | Why |
|---|---|---|
| 2026-12-23 | We start with two to five places. The list is picked by all three | Few clips over many places makes each one look empty |
| 2026-12-23 | Alex builds the creator list and asks each creator. Every yes is recorded in a private table, and a clip without a record cannot reach the feed | Meta's terms put display rights on us, and outreach needs no code |
| 2026-12-23 | Only people invited as testers on our Meta app see Instagram reels. Everyone else sees uploads. The database enforces it | Before App Review, Meta's access is for people with a role on the app |
| 2026-12-23 | A reel with no video is dropped at intake. A link that fails at play time is skipped | Meta leaves out the video for reels with licensed audio or downloads turned off |
| 2026-12-23 | Whether to form a company and apply for Meta approval is decided at the week 4 checkpoint | Approval needs a finished app and a registered business |
| 2026-12-23 | Upload safety is the smallest set Apple expects: approval queue, report, block, support email, account deletion. Trip chat is covered too | Apple applies these rules to TestFlight builds |
| 2026-12-23 | Two tiers: Uploader, whose clips wait for approval, and Creator, invited by us | The second tier is one field on the user |
| 2026-12-23 | Accounts start at 16. Under-18 accounts cannot upload in Phase 1 | It keeps hard rule 8 simply |
| 2026-12-23 | One consent switch, off by default, with its date and wording version saved. Every event records whether its clip came from Instagram | Apple expects consent before usage data is collected, and hard rule 10 keeps Meta data apart |
| 2026-12-23 | The first feed test uses about 20 of our own videos on Mux's pay-as-you-go plan | We own them, and the free plan stores 10 videos at most |
| 2026-12-23 | Tables are the contract. Screens call data functions that return sample rows until real queries replace them | Screens and backend can be built at the same time |
| 2026-12-23 | The trip agent is four steps: pool, score in code, one Claude Sonnet call, check in code. One retry, then a plan built by code | It is the simplest version that always returns a checked plan |
| 2026-12-23 | Alex fills in opening hours and a price band for places that have a clip | The free place data does not reliably include them |
| 2026-12-23 | Group trips: join by a six-character code, one plan from everyone's likes, text chat, and voting on stops | A code works in Expo Go and keeps trips among people you chose |
| 2026-12-23 | The checking code is built in week 3, with the agent | Hard rule 5: no plan is shown until it has passed |
| 2026-12-23 | The Apple Developer account is needed in week 2 | The map needs a development build, which needs the account |
| 2026-12-23 | All features stay in scope, with a cut order: rankings, voting, search, similarity ranking, uploads, group plans, shares. Uploads become protected if Instagram returns too few reels | We want the full starter app, and a fixed order avoids arguing in a bad week |
| 2026-12-23 | Demo every Sunday at 12pm Eastern, 5pm GMT | It is inside the hours we share |
| 2026-12-23 | When blocked: note it in `now.md`, keep building on sample data, message the group after 24 hours, and anyone may take the task after 48 | A five-hour gap can cost a day per question |
