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
| 2026-12-24 | We skip Expo Go and use a development build from day one. This replaces the entry above | The app now opens on the globe, which needs Mapbox, so Expo Go would last only a few days and all three of us would set up twice |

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

| Date | Decision | Why |
|---|---|---|
| 2026-12-24 | The whole app was designed first, as an interactive mock and screen PDFs kept in our shared Drive | Building in parallel goes better when every screen already exists |
| 2026-12-24 | The direction is "Night flight": dark by default, sea-fog blue, bone type, a real night globe. Light mode is a full design | It keeps the place louder than the interface |
| 2026-12-24 | `DESIGN.md` is in the repo root. The mock decides screens, layout and wording; the PRD decides rules about money, age, privacy and safety | One place to look for each kind of question |
| 2026-12-24 | The dock is Home, Search, plus, Trips, Reels. Plus opens a sheet and is not a tab | Chosen in the redesign. It replaces the PRD's Upload tab in last place |
| 2026-12-24 | Colour scheme and finish are still open. We build Sea fog and Flat from tokens until one is picked | A later choice then changes values, not screens |
| 2026-12-24 | The colour scheme is Black, with the Flat finish. This settles the entry above | Chosen from the five schemes in the mock |
| 2026-12-24 | Phase 1 is dark only. Light mode will be redesigned later | We want a better light design before building one |

## Phase 1

| Date | Decision | Why |
|---|---|---|
| 2026-12-24 | `docs/prd.md` is the working PRD. Any decision that changes a screen or how the app behaves goes into it | All three of us, and our Claudes, read the same file |
| 2026-12-24 | The PRD was matched to the mock, with Ishaan's and Alex's yes. Features the mock does not draw, such as the trip book and design packs, stay in the PRD as "later" | The PRD was written before the redesign |
| 2026-12-24 | Phase 1 is every screen in the mock, in three milestones: the loop alone, with friends, show it off and ship | If we fall behind we stop at a milestone |
| 2026-12-24 | Work is split into pieces that each own their folders, one git worktree per piece. Ishar takes screens, Alex takes accounts, trips and data, Ishaan takes clips, the feed and the trip agent | Several Claude Code sessions can run at once without editing the same file |
| 2026-12-24 | Screens only call data functions in `src/lib/data/`, which return sample data until the backend piece for that file merges. All tables are made once, in the foundation | Nobody waits on anyone, and what one person needs from another is a short list |
| 2026-12-24 | This plan replaces the first draft in pull request #5 | That draft came before the redesign |
| 2026-12-24 | Strae shorts from the automated builder are the main source of clips in Phase 1, and signed creators' uploads are the second. Nothing comes from Instagram | We control the supply and the license, and it needs nobody else's approval |
| 2026-12-24 | No short is made by hand. Every builder step but the first is in Phase 1, and the builder is Ishaan's first piece | The effort goes into making the builder work |
| 2026-12-24 | In Phase 1 only signed creators can post. Posting by everyone else comes later | Uploads still ship in the first milestone, without the moderation load of open posting |
| 2026-12-24 | Search moved from Ishaan to Alex, and the review queue for clips sits with Ishaan | The shorts builder adds to Ishaan's work, and the queue belongs with the clips it reviews |
| 2026-12-24 | Posting is open in Phase 1 to anyone 18 or older with a confirmed US phone number, as well as to signed creators. This replaces the entry above that limited posting to signed creators | Uploads from users and creators are the second source of clips |
| 2026-12-24 | Mux hosts every clip | Chosen over Cloudflare Stream. Playback sits behind one module so it can change |
| 2026-12-24 | The Apple Developer account is in Ishar's name, and Alex holds the Twilio account for phone codes | Someone has to own each while there is no company |
| 2026-12-24 | Ten launch cities are chosen. The list is kept privately and read from config | It is a launch plan, and this repo is public |
| 2026-12-24 | The shorts builder uses the stack in PRD section 12: Claude, Pexels, Pixabay, Inworld, FFmpeg and Remotion | Clear licenses, and Remotion is free for a company of up to three |
| 2026-12-24 | Ishar tests on his iPhone, not in the simulator, and does not install Xcode. Expo builds the app in the cloud. Until the Apple Developer account is active, his screens are checked in a browser and marked untested on iPhone | A cloud build needs no Xcode. Ishaan and Alex can still use the simulator |
| 2026-12-24 | A trip with no dates keeps its places in an ideas list, and the plan draws on it first | Without it, adding a place to an undated trip would do nothing. The mock already shows a count of saved places |
| 2026-12-24 | Miles are city to city and never measured from home. A trip counts from the city it says it starts from, such as where a flight leaves from. Otherwise it counts from the user's main city: the biggest city, by metro area, within 50 miles of home. The phone works that out and adds those miles, and the server never gets it | Measuring from home would go against our privacy rules. The main city still counts a real trip in full |
| 2026-12-24 | When a place passes a vote but no day has room, the group can vote to swap a stop out | The PRD described it, but the table had no way to store it |
| 2026-12-24 | Zod checks only data from outside, such as an AI model's plan. Our own shapes are plain TypeScript types | One set of shapes to keep, with checks where bad data can really arrive |
| 2026-12-24 | Clips show their like count | The mock shows it |
| 2026-12-24 | Clips have no save field, and friends read visits through a view without the month | Clips are liked, never saved. Friends never see dates (rule 21) |
| 2026-12-24 | Story cards leave out the user's starting city unless they turn it on. The switch is the same for all ages | A card gets posted in public, and the city says roughly where someone lives |
