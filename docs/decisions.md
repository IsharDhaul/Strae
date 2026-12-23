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
