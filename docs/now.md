# Now

Who is doing what right now. Edit only your own section, in the same pull request as the work it describes.

Last updated: 2026-12-26

Phase 1 pieces are named by ID in [the Phase 1 plan](phase-1.md), such as S5 or B6. List the ones you have open.

## Ishar: frontend and design

- **Doing now:** S1 (the globe), in review. F4 (the development build): Apple approved the developer account, and Strae runs on Ishar's iPhone. Ishaan's and Alex's iPhones are still to do
- **F1 so far:** the fonts, dock, Plus sheet, route folders and shared parts are built and checked in a browser. Strae now runs on Ishar's iPhone, but nobody has gone through F1's own parts there, so F1 is not done
- **F4 so far:** Mapbox, the cloud build settings and a map test screen, opened with `strae://map-test`, are set up. Expo builds the app in the cloud and it runs on Ishar's iPhone. Whether the map test screen shows a map there is not confirmed. Setup steps are in the README
- **Native packages:** eight were added for Phase 1, with their permission messages in `app.json`. S1 adds a ninth, `@shopify/react-native-skia`, which draws the globe. **All three of us need a new iPhone build once S1 merges**, because the globe can't run in an older one. **Ishaan and Alex:** run `npm install` after pulling
- **S1 so far:** the globe is built in `src/components/globe/`, as our own 3D view: night lights, the dawn edge, lights, rings, home, lifted routes, the plane, turning, pinching, tapping a light, Reduce Motion and VoiceOver. In desktop Chrome it matches the mock side by side. Not run on an iPhone yet: it needs the new build, then a check for smoothness on an iPhone 12 and with VoiceOver. Home shows it with made-up trips, marked as samples, until S3 puts the person's own there. A tap on a light turns the globe; the sheet it opens is S3's. The Mapbox globe test is gone
- **S11 so far:** Post a clip (6.2 to 6.6) is built in `src/app/post/` and `src/components/post/`: pick, trim, cover, details and posting, with the locked, signed-out and failed states. On an iPhone, with sample cities and places, Ishar went from picking a video to "Posted" and it worked. With photo access refused, the choice to use Apple's picker or open Settings shows. The strip that sometimes had no pictures is fixed and works there too. Not confirmed there yet: the cover, the posting bar over Home, and a video that is too long. Nothing is uploaded until C3. The posting bar floats over the whole app. Still to connect: `(tabs)/_layout.tsx` has to tell the Plus sheet when posting is locked
- **How I'm testing:** I'm not using Xcode or the iPhone simulator. Expo builds the app in the cloud and I test on my iPhone
- **S6 (Trips) so far:** the trips list, calendar, new trip and Want to go are built, in `src/app/(tabs)/trips/` and `src/components/trips/`. Merged. Checked in a browser with made-up data. On Ishar's iPhone, also with made-up data, the Trips list showed its three sample trips. New trip opened from a clip in Reels, and closed back onto the same clip, there too. The calendar, Want to go and saving a new trip are not confirmed on an iPhone, and nothing has been tried against a real or private database. "New trip from this clip" in Reels opens New trip over the clip with its city filled in, and closing it leaves you on that clip. A place page can do the same from a saved place, with `/trips?start=want-to-go&id=<Want to go ID>`. Left out for now: the note under the calendar, which is not drawn yet, and the budget slider, which has since been drawn (11.1 to 11.9). "Build the plan" saves the trip and opens it, and waits for S9 to do more
- **Added screens:** the four things the PRD had and the mock didn't are drawn, as screens 11.1 to 11.22 in `Strae 11 Added screens.pdf`, in the Drive folder under "2 Screens": the budget slider, "This place is 18+", leaving a trip you own, and the privacy wording with the phone-number switch. `DESIGN.md` and the Phase 1 plan now point to them. **Alex and Ishaan:** drawing them raised four questions the PRD doesn't answer, open questions 17 to 20. Each affects what the backend sends, so please read them before building those parts
- **S5 (Reels) so far:** screens 5.1 to 5.10 are built, with the "From Strae" badge and its credits sheet, and merged. Checked in a browser, and Ishar compared the share sheet (5.9) with the mock by hand. The rest is untested on an iPhone. The six test videos are drawn by our own code and marked Sample. **Ishaan:** C3 replaces `src/components/clip/sample-videos.ts` with real clips
- **Next:** a new iPhone build with the globe in it, then S2 and S3, which both use it
- **Blocked by:** nothing

## Ishaan: Instagram, clips and AI

- **Doing now:** F5 (`pipeline/` setup) is finished and merged. Agreeing the plan for opening hours with Ishar and Alex
- **Next:** C2 (the shorts builder, quick clips), then C11 (opening hours and costs), which I am taking over from Alex's B2. Also set up the Instagram and Meta accounts, then test about 20 creator accounts
- **Blocked by:** nothing

## Alex: shared backend

- **Doing now:** F2 (every Phase 1 table) is finished. The tables and access rules are in the real Supabase project. They match the private copy we tested, and signed-out visitors are refused. Please read [the table list](tables.md). If something looks wrong, say so and a new migration fixes it
- **Also open:** B2 (places). The city list and the places import are built, the ten launch cities' famous sights are checked. The city list (137,607 cities) and all ten launch areas (441,929 places) are in the real Supabase project, and their landmarks show there. Misplaced copies of famous sights are cleaned out, though a few with unusual names may be left. Hours and costs are missing, because the open data has none. Also added the shared part of F5: the `pipeline/` packages, settings and GitHub check
- **Also open:** B12 (safety pages). The pages, both removal forms and the function that saves them are written and tested on a private copy, not published
- **B12 needs from all three of us:** a domain (D9), a legal name and street address to show, and someone to read the upload terms
- **Also open:** a place can now hold its Mapbox ID in the code (`places.mapbox_id`). Nothing fills it in yet: that comes with live lookups, which need a Mapbox token
- **Also open:** B1 (sign-up). `account.ts` is real: codes, the age check, usernames, settings, adding a phone or email, reports and the copy of your data. It was tested against a private copy with Supabase's real sign-in service, not on an iPhone, and Apple and Google sign-in are untested. **Ishar:** the app now starts signed out. To get in while you build, use the private copy (see `supabase/README.md`). Still sample or missing: the terms pages and their version (B12), deleting an account (C3, which also has to delete the profile photo). Profile photos work too. **Ishar:** ask the picker for a square at a lower `quality`, because the limit is 5 MB. Google sign-in is built: call `signInWithGoogle()`, which opens Google's page itself (`signInWithProvider` is now `signInWithApple`, a contract change no screen used yet). The real project now sends people back to the app afterwards. It is untested with a real Google account. The real project now emails its codes: Alex got one on 26 December. Nobody has typed one into the app there yet. Phone sign-in waits for Twilio, and Apple sign-in for the developer account
- **Also open:** B5 (trips). `trips.ts` is real and tested against a private copy: trips, members, invites, ideas, likes and Want to go. Waiting for Ishaan's planner (C8): `buildPlan` still hands back the sample plan and doesn't save it, and `moveStop` and removing a stop from a solo trip fail with a clear message. Invite links open the app with `strae://` until we have a domain (D9)
- **Also open:** B3 (the globe). `globe.ts` and `cards.ts` are real and tested against a private copy. **Ishar:** home and the main city are kept on the phone by `src/lib/home.ts`. The home step of onboarding calls `setHome` with the account's ID and the city, and nothing in that file may ever go to the server. Miles now count automatically too: with counting on, call `recordCityVisit` with the city from `findCity` each time the app comes to the front. Untested with a real phone's location
- **Also open:** B6 (chat and votes). `chat.ts` is real and tested against a private copy: messages, clips, votes, nudges and Strae's suggestions. Live updates between two phones are untested. Swap votes, and a passed vote landing in the plan, wait for Ishaan's planner (C8)
- **Also open:** B11 (search). `search.ts` is real and tested against a private copy: search, "did you mean", what shows before typing, and the city, country and place pages. Best months and country photos wait for C12, clip pictures for C3, and view counts for C6
- **Also open:** B4 (friends). `friends.ts` is real and tested against a private copy. **Ishar:** Find friends turns each phone number into a hash on the phone first; the format is written above `findFriendsFromContacts`. **All three of us:** should people be able to turn off being found by their number?
- **Also open:** B7 (rankings). `rankings.ts` is real and tested against a private copy: ranking with at most four questions, dragging, and the boards
- **Also open:** B8 (notifications). `notifications.ts` is real and tested against a private copy. Pushes to a phone wait for F4
- **Also open:** B9 (safety). Downloading a copy of your data, and the report queue, are written and tested in the database. Deleting an account waits for C3, because clip files have to go too. **All three of us:** how many strikes end upload rights?
- **Also open:** the database code now has what we agreed on the call about trips and friends: $0 budgets, being found by phone number, dropping an idea, picking the next owner, what a group liked, and vote reminders. The boards' second lines, friends' recent activity, search inside one city, and the numbers on place, friend and creator pages are in too.
- **Every migration up to `20261226190000` is in the real Supabase project,** added with Alex's yes on 26 December and checked against the tested private copy. No one has signed in to it yet
- **Next:** switching on phone sign-in, now that our own limits on codes are built and tested. It needs the Twilio upgrade, which Alex has put off for a bit; the steps are in `supabase/README.md`. Hours and costs moved to Ishaan's C11
- **Supabase:** the real project exists, and `src/lib/supabase.ts` connects the app to it. The README says what to put in `.env`. No screen uses it yet
- **Blocked by:** nothing

## Shared: backend

All three of us build the backend parts our own features need.
