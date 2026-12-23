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

## Design

## Phase 1
