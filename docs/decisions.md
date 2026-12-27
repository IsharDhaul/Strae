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
| 2026-12-24 | The places import starts with Overture alone. Foursquare's own download can be added later | Overture needs no account and already includes many Foursquare places. Foursquare's now needs an account and a token |
| 2026-12-24 | The app's city list comes from GeoNames. Suburbs and districts count as their big city | It is free with a credit, and a photo in "Paris 15 Vaugirard" should say Paris |
| 2026-12-24 | Alex's Claude set up the shared part of F5, with Alex's yes: `pipeline/` packages, settings and GitHub check. The shot list format and saved API answers stay with Ishaan | The places import could not start without it |
| 2026-12-24 | Ishar tests on his iPhone, not in the simulator, and does not install Xcode. Expo builds the app in the cloud. Until the Apple Developer account is active, his screens are checked in a browser and marked untested on iPhone | A cloud build needs no Xcode. Ishaan and Alex can still use the simulator |
| 2026-12-24 | The development build is `com.strae.app.dev`, as the PRD proposed. `com.strae.app` is kept for the App Store version | Test builds and the real app can then sit on the same phone |
| 2026-12-24 | `eas.json` has two profiles: `development` for our iPhones, and `simulator`, used only to prove the app compiles in the cloud | The second one needs no Apple Developer account, so we can find build problems early |
| 2026-12-24 | The splash screen is plain near-black, using a blank image, until we have a Strae logo file | With no image at all, Expo's splash plugin ignores our colour and leaves a broken launch screen file |
| 2026-12-24 | A trip with no dates keeps its places in an ideas list, and the plan draws on it first | Without it, adding a place to an undated trip would do nothing. The mock already shows a count of saved places |
| 2026-12-24 | Miles are city to city and never measured from home. A trip counts from the city it says it starts from, such as where a flight leaves from. Otherwise it counts from the user's main city: the biggest city, by metro area, within 50 miles of home. The phone works that out and adds those miles, and the server never gets it | Measuring from home would go against our privacy rules. The main city still counts a real trip in full |
| 2026-12-24 | When a place passes a vote but no day has room, the group can vote to swap a stop out | The PRD described it, but the table had no way to store it |
| 2026-12-24 | Zod checks only data from outside, such as an AI model's plan. Our own shapes are plain TypeScript types | One set of shapes to keep, with checks where bad data can really arrive |
| 2026-12-24 | Clips show their like count | The mock shows it |
| 2026-12-24 | Clips have no save field, and friends read visits through a view without the month | Clips are liked, never saved. Friends never see dates (rule 21) |
| 2026-12-24 | Story cards leave out the user's starting city unless they turn it on. The switch is the same for all ages | A card gets posted in public, and the city says roughly where someone lives |
| 2026-12-25 | The app talks to Supabase through one file, `src/lib/supabase.ts`. Sign-ins are not kept on the phone until B1 | Keeping them needs a package with native code, which means a new development build for all three of us, so it needs a yes first |
| 2026-12-25 | A trip's owner can hand it to another member or make members contributors, who can change its dates. If the owner leaves, the trip passes to whoever joined first. Alex's call. Ishar confirmed handing over and contributors; the rest is Ishar's and Ishaan's to check in the table list | A group keeps its plan, and someone can always run it |
| 2026-12-25 | A block changes nothing in the chat of a trip two people share. Alex's call; Ishar and Ishaan to check it in the table list | The group's conversation stays whole. Someone can still leave the trip, or its owner can remove a person |
| 2026-12-25 | Budget is set with a slider, and each trip has one budget: what each person spends over the whole trip, the same for everyone in the group. The owner and contributors can change it. Alex's call; Ishar and Ishaan to check it in the table list | A group needs one number to plan to |
| 2026-12-25 | The website is plain static pages in `site/`, with no framework. Its two removal forms save to our own database through one function | Any host can serve it, and there is little to break on pages the law expects to work |
| 2026-12-25 | Names, addresses and emails on the website are filled in from `.env` when it is built | The repo is public, and some of them are a person's own details |
| 2026-12-25 | Famous sights are checked against Wikidata, and copies in the wrong spot are removed or moved | Overture lists some sights several times across a city, and its confidence score does not catch that. Wikidata is free to use with no conditions |
| 2026-12-26 | Friends see the scores someone gives places, as well as cities and counts, and never dates. Miles are counted from the main city, never from home, and story cards hide that city unless the person turns it on. Alex said yes to both today; Ishar and Ishaan had already agreed | It is what the mock shows, and neither rule gives away where someone lives or when they travel |
| 2026-12-26 | A place can hold its Mapbox ID, saved when someone looks the place up. Alex's call | It makes the next live lookup direct. Mapbox's product terms (October 20, 2026) let us store its IDs "for internal business purposes" (2.7.6), but not its hours, and forbid automated scans (1.9). It can change or drop an ID without notice |
| 2026-12-26 | Opening hours come from OpenStreetMap first, then venues' own websites, only for places people will see. Ticket prices come from venues' own websites. Reading those sites is the one exception to PRD rule 6. Ishaan builds it (C11), taking hours and costs over from B2 | Overture and Foursquare's open data have no hours, and Google's can't be stored. Alex matched OpenStreetMap to our places: it has hours for 8.6% of them, and about half of the most famous sights |
| 2026-12-26 | Hours from OpenStreetMap stay in their own table, never in `places.hours`, and are shown with its credit. Alex's request | Its license (ODbL) can make us share a database that mixes its data with ours. This is our reading, not legal advice |
| 2026-12-26 | Mapbox draws maps and is not a source of hours. `places.mapbox_id` stays, but nothing uses it for hours | Its October 20, 2026 terms limit preview features to internal evaluation (1.12) and forbid bulk lookups (1.9) and use with AI (1.5) |
| 2026-12-26 | The planner never picks a place with unknown hours by itself. One that someone liked or saved can appear, marked "Hours not confirmed" | Dropping it would lose places people asked for, only because we lack data |
| 2026-12-26 | Finishing sign-up is a function in the database, `complete_signup`, not an edge function | The account and the accepted terms are saved together or not at all, there is nothing extra to deploy, and the database tests cover it |
| 2026-12-26 | Three packages with native code join the first development build: `expo-secure-store`, `expo-apple-authentication` and `expo-web-browser`. Alex's yes | Sign-up needs them, and adding them before the first build saves all three of us a second one |
| 2026-12-26 | A sign-in is kept in the iPhone's Keychain, in pieces, and stays on that phone. In a browser it is in local storage | The Keychain is the phone's safest place, but some iPhones have refused values over about 2,048 bytes and a sign-in can be longer. The Keychain can outlast deleting the app, so someone who reinstalls may still be signed in |
| 2026-12-26 | Joining a trip is a function in the database, `join_trip`, not an edge function. Someone who leaves takes the links they made with them, and removing someone ends every open link to that trip. Claude's call while building; easy to change | Two people can't take the last seat, and a removed person can't use an old link to come back |
| 2026-12-26 | Friends see a past trip only once its month has ended and its number of days has gone by. Past trips count for miles from the month after someone joined. Claude's call while building; easy to change | Only the month leaves the phone, and rule 15 says never show where someone is now |
| 2026-12-26 | Votes are counted by functions in the database, not an edge function, and a timer there closes them after 48 hours. Until the planner exists, a place that passes goes to the trip's ideas instead of the end of its day. Claude's call while building; easy to change | Two answers at once can't settle a vote twice, and a plan never shows a stop our code has not checked |
| 2026-12-26 | Search runs inside our own database. A stranger is found only by their exact username. Claude's call while building; easy to change | It needs no extra service, and rule 23 says nobody can page through strangers |
| 2026-12-26 | Someone with your confirmed number in their contacts can find you in Find friends. There is no setting to turn that off yet, which is for the three of us to decide before testers join | The PRD asks for finding friends from contacts and doesn't mention a setting |
| 2026-12-26 | The phone asks the this-or-that questions and the database works out every score from the order. Friends don't see a score for a place someone may still be in. Claude's call while building; easy to change | Nobody can type a score, and rule 15 says never show where someone is now |
| 2026-12-26 | The database writes the notifications list itself, and the switches only control pushes. Lines name people but never places or what a message said. Claude's call while building; easy to change | Nothing that opens a vote or sends a message can forget to tell people, and a member under 18 must not see a nightlife name |
| 2026-12-26 | Downloading a copy is a function in the database, `export_my_data`, not an edge function. Reports are handled with a function only we can run, from the Supabase dashboard. Claude's call while building; easy to change | The copy is only rows, so nothing else is needed, and the app never has a way into the report queue |
| 2026-12-26 | Where the mock and the rules disagree, the rules win. Phase 1 has no "People your friends know" and no written notes under the trip calendar. A friend's scores show, but never the year. Only votes start on in notifications. Closing votes after 48 hours and hiding trips until they end are facts on the screen, not settings. Ishar and Ishaan agreed | The mock was drawn before some of the rules |
| 2026-12-26 | All three of us agreed Ishar's four proposals on F3: people can change their main city, and it stays on the phone; the owner or a contributor can drop an idea the group voted for; an owner who leaves can pick the next one, or it goes to whoever joined next; people can turn off being found by their phone number | Agreed on the call |
| 2026-12-26 | Being found by phone number starts on for adults and off under 18. This replaces the entry above that said there was no setting. Ishar's call | Friends should find each other, and nobody should find a 16-year-old from a number |
| 2026-12-26 | Best months for a city, and the photo for a country, are picked by an agent in the background and approved by Ishaan. The trip agent only reads them. Ishar's call | Researching a city for every plan would be slow, and the answer could change from trip to trip |
| 2026-12-26 | A view is 3 seconds, or the whole clip if shorter, once per person. Interest is separate and starts at 40% watched. Ishar's call | 40% of a long clip is a lot to ask for a view, and 40% of a short one is almost nothing. TikTok and Instagram also keep the two apart |
| 2026-12-26 | The trip budget slider runs from $0 to $10,000 with steps that grow, and people can type an amount. It starts as "Not set". Ishar's call | Even steps make a wide slider hard to land on a number |
| 2026-12-26 | No notifications about rankings or boards in Phase 1. Ishar's call | Rankings are the last milestone, and nobody had said what one would open |
| 2026-12-26 | Where the contract and the database only differ in form, the contract changes. Where the database lacks something, whoever owns that piece adds it when they build it. Ishar's call | The database is built and tested |
| 2026-12-26 | How many people live around a big city comes from Natural Earth, a free public-domain list, in `src/lib/cities/metros.json`. The phone uses it to pick someone's main city | The city list only knows how many live inside a city's own borders, so Livermore would have counted from San Jose and not San Francisco |
| 2026-12-26 | Eight more packages with native code join the first iPhone build: `expo-video`, `expo-image-picker`, `expo-media-library`, `expo-location`, `expo-notifications`, `expo-contacts`, `react-native-view-shot` and `react-native-share`. Ishar's yes | Phase 1 needs them all, and adding them now saves all three of us another build |
| 2026-12-26 | The app can ask for photos, saving to photos, location while it is open, contacts and notifications. It has no messages for camera, microphone, motion or "Always" location, so it can't ask for those. iOS's own repeat question to people who shared only some photos is turned off | Nothing in Phase 1 needs the others, and the PRD says nobody is asked twice. Background location comes later and will need a new build |
| 2026-12-26 | Miles counted automatically give way to a trip that covers the same cities in the same months, or the same dates. It is worked out each time miles are shown, not stored | Someone may add the trip later, change it or remove it, and no mile may count twice. When unsure it counts too few |
| 2026-12-26 | Friends see an automatically counted city 31 days after the app was last opened on that journey | The phone can't tell us someone has left, and friends must never see where someone is now (PRD rule 15) |
| 2026-12-26 | Profile photos are in a public bucket with addresses nobody can guess, not behind a new short-lived address each time. The phone removes the photo's hidden details, such as where it was taken, before uploading | Phones can keep a copy, so lists of friends load fast. Photos from a phone often carry its exact location |
| 2026-12-26 | Supabase makes each phone code and hands it to our own `send-code` function, which checks our limits and texts it through Twilio Verify | Asking Supabase directly would otherwise get round our limits, and each text costs money |
| 2026-12-26 | Three parts of a trip that the mock doesn't draw are made only from parts it does: the sheet for moving a stop, what opens from Name, Dates and Starts from in Trip settings, and a trip with no plan. Ishar's yes | Drawing them first would have held up the whole trip screen |
| 2026-12-26 | The offline copy of a trip is one file for each account and trip, plus a Mapbox offline map around its stops. It saves by itself from seven days before the trip. Turning it off, or leaving the trip, deletes both. Claude's call while building; easy to change | The PRD asks for a copy a week ahead, and another account on the same phone must not open it |
| 2026-12-26 | The trip map is Mapbox's own dark style with our greys put over it in code, not a style made in Mapbox Studio. Claude's call while building; easy to change | There is nothing extra to keep in an account. The map can't use our font until we upload it to Mapbox |
| 2026-12-26 | The birth date wheel has to be turned before Continue works, and the name step has no Back button, though the mock draws both otherwise. Claude's call while building; easy to change | The wheel has to start somewhere, and nobody should get an age by not touching it. Once the account exists its birth date can't be changed (R19), so Back would lead to a screen that ignores you |
| 2026-12-26 | Someone who taps "I have an account" but turns out to be new sees the terms line above Continue on the birth date screen. Claude's call while building; easy to change | That way in skips the sheet with the terms, and signing up stores that they were accepted (R26) |
| 2026-12-26 | The phone remembers that sign-up was finished, not who by, so the app opens on Home with no connection. Claude's call while building; easy to change | The account is read from the server, and someone offline would otherwise be stuck |
| 2026-12-26 | The app's name under its icon is "Stræ". The slug, scheme and bundle ID stay as `strae`, `strae` and `com.strae.app.dev`. The name shows after the next development build | It matches the wordmark. The name is built into the app, so a build made before this still says "Strae" |
| 2026-12-26 | Parts of the trip chat the mock doesn't draw are made only from parts it does: a shared clip, someone joining, an empty chat, a chat that didn't load, and a vote that didn't pass. The keyboard's Send key sends, because no button is drawn. Claude's call while building; easy to change | The screens can't work without them |
| 2026-12-26 | A message written with no signal waits and sends itself while the app stays open. A vote that didn't send needs a tap on "Try again". Claude's call while building; easy to change | It is what screen 9.10 shows. A vote sent much later could surprise the person who cast it |
| 2026-12-26 | The line "passed and is in Saturday's plan" shows only to someone who had the chat open when the vote passed. Claude's call while building; easy to change | The chat has no such message stored. The vote's own card always says the same thing |
| 2026-12-26 | Someone under 18 sees an 18+ place the group liked as "This place is 18+" with who liked it, on real trips too. The database sends only the names, never the place or the clip. Ishar's yes | Screen 11.12 draws it, and the phone must not hold what it may not show |
