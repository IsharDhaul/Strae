# Tables

**Status:** merged at Alex's call before Ishar and Ishaan had gone through the list. The guesses below can still change, but a change is now a new migration, never an edit.

Every Phase 1 table, in plain words. The exact fields and rules are in [the migrations](../supabase/migrations/). "Server" means only our backend code can touch it, never the app directly.

## People

| Table | Holds | Read by | Changed by |
|---|---|---|---|
| `users` | Name, username, birth date, travel style, who can see, upload tier | You | You, except birth date, tier and confirmed phone |
| `taste_profiles` | Your taste as numbers, for the feed | Server | Server |
| `consents` | Each document you accepted, its version and when | You | You |
| `strikes` | Strikes and warnings on uploads | You | Server |
| `creators` | One row turns on the Creator badge; where they live and a short bio | Anyone who can see that person | Server |
| `friendships` | Requests and friends | Both people | Both people |
| `follows` | Who follows which creator | Both people | The follower |
| `blocks` | Who blocked whom | Only the person who blocked | The person who blocked |
| `board_hides` | Friends you don't want on your own boards | You | You |
| `contact_lookups` | How many contacts someone looked up today, never which | Server | Server |

## Places and clips

| Table | Holds | Read by | Changed by |
|---|---|---|---|
| `cities` | The app's own city list, by GeoNames ID, with a region and a photo | Anyone signed in | Server |
| `places` | Our places: kind, location, neighborhood, a short description, hours and cost where known, and its Mapbox ID once someone has looked it up | Anyone signed in. Nightlife is hidden under 18, apart from names in their own group's trip (see "Bars and clubs under 18") | Server |
| `place_signals` | Similarity numbers and quality per place | Server | Server |
| `travel_times` | Saved travel times between two places | Server | Server |
| `clips` | Caption, city, status, video ID, like count, and who reviewed it | Anyone signed in, once live. The uploader always. Never who reviewed it | Server |
| `files_to_delete` | Video files at Mux whose clip was deleted, until they are gone. No names or user IDs | Server | The database adds to it when a clip is deleted. Our server takes rows off |
| `clip_signals` | Tags, similarity numbers and quality per clip | Server | Server |
| `clip_places` | Places in a clip and the second each appears | Anyone who can see the clip | Server |
| `clip_place_flags` | "This isn't that place" | The person who flagged it | The person who flagged it |
| `licenses` | The right to show each clip | Server | Server |
| `strae_shorts` | Shot list, facts, footage credits and the words on screen (`shown_words`, for the reviewer) for our shorts | Server | Server |
| `interactions` | One row per person per clip: like, share, watch, skip, not interested | You | You |
| `search_misses` | Searches that found nothing, without who searched | Server | Server |

## Trips

| Table | Holds | Read by | Changed by |
|---|---|---|---|
| `trips` | Name, destination, dates, where it starts from, the group's budget | Members | Members. Dates and budget: the owner and contributors. Deleting and handing over: the owner |
| `trip_members` | Who is on it, who is a contributor, and each person's own settings | Members | Your own settings, and leaving. The owner can remove people and choose contributors |
| `trip_invites` | Invite links, stored scrambled, for seven days | Server | Server |
| `trip_items` | The stops of the plan | Members | Server |
| `trip_legs` | The journeys the reveal shows, such as the train in: its name, stops, distance, fare and line on the map | Members | Server |
| `trip_ideas` | Places with no day yet | Members | Server |
| `trip_polls`, `poll_votes` | Votes, and each person's answer | Members | Server |
| `chat_messages` | Messages, shared clips, vote cards, Strae's suggestions | Members | Members, for messages and clips |
| `suggestion_places` | The places on one of Strae's suggestions, each with its own vote | Members | Server |
| `plan_runs` | A log of each time the planner ran | Server | Server |

## Been, and the rest

| Table | Holds | Read by | Changed by |
|---|---|---|---|
| `past_trips` | A finished trip: name, month, how it was added | You | You |
| `visits` | Each city been to: days, order, miles | You. Friends see cities only | You |
| `rankings` | Your order and score for countries, cities and trips | You. Friends see countries and cities | Server, because a score is never typed. You can remove one |
| `comparisons` | Each this-or-that answer | You | Server |
| `want_to` | Want to go | You | You |
| `story_cards` | Cards you made | You | You |
| `notifications` | The list behind the bell | You | Server. You mark them read |
| `notification_settings` | One switch per kind. Only votes start on | You | You |
| `push_tokens` | Which phone to notify | You | Server |
| `reports` | Reports of clips, people and messages | Server | Anyone signed in can send one |
| `code_requests` | Limits on phone codes | Server | Server |
| `config` | Weights and limits we tune, kept out of the repo | Server | Server |

**What friends see** comes through three views, not the tables: `people` (name, username, photo, badge), `shared_visits` (cities only) and `shared_rankings`. They leave out months, dates, days and any place someone may still be.

## The shape of `places.hours`

A draft for C11, agreed before the first row is saved. Empty means unknown. Times are local to the place.

- `always`: true for a place that never closes, such as a bridge
- `weekly`: for each day, a list of opening and closing times. An empty list means closed. Two entries mean a midday break. A closing time earlier than its opening time is the next morning
- `seasons`: for hours that change through the year, such as April to October. Each has a first and last day, without a year, and its own `weekly`. Outside every season, the main `weekly` applies
- `exceptions`: dates with different hours, such as holidays. They win over `weekly` and `seasons`
- `lastEntry`: minutes before closing, where a venue gives it

`hours_source` holds the link to the page, and `hours_checked_on` the date we read it.

Hours from OpenStreetMap use the same shape but never go in this column. C11 adds a separate table for them, because of its license. If both have hours for a place, `places.hours` wins.

## Sign-up

Two functions the app calls once Supabase knows who someone is:

- **`complete_signup`** checks the birth date, then makes the account and stores the accepted terms, privacy policy and community rules in one step. Under 16, it deletes the sign-in and keeps nothing.
- **`is_username_free`** answers yes or no for one exact username.

A confirmed phone number is copied to `users` by itself, whenever it is added, changed or removed.

## Posting a clip

- **`delete_upload`** is for the `delete-upload` function only. It deletes someone's own clip. One with an open report, or one we removed, gets `clips.deleted_at` instead and is hidden, even from its uploader.
- **`clear_old_clips`** is for `npm run clean` in `pipeline/` only. It deletes uploads abandoned for 24 hours, and hidden clips after 30 days once no report on them is open.
- **`is_reviewer`**, **`get_review_queue`**, **`approve_clip`**, **`reject_clip`** and **`take_down_clip`** are for the `review-clip` function only, and each checks the reviewer again. Reviewers are in `config` under `reviewer_ids`, a list of user IDs like `uploader_ids`. They need an account and have to be 18 or older. No list means nobody.
- **A new column on `clips` is hidden from the app until a migration grants it:** `grant select (new_column) on clips to authenticated`. The app has a fixed list of columns there, because `reviewed_by` would tell people who approved a clip. For the same reason `select('*')` on `clips` fails in the app, also when it only counts. Name a column, such as `id`.
- **`check_uploader`** and **`start_upload`** are for `create-upload` only. They check that someone is an adult on the private list, has accepted the upload terms and has fewer than 40 unfinished uploads from the last hour, and then save the clip. The list is in `config` under `uploader_ids`, and the limit can be changed there under `unfinished_uploads`.
- **`post_upload`** saves a clip's caption, city, places, cover, ownership tick and upload license together, once, and only for its uploader. `confirmed_ownership_at` says that a clip's details are in.
- **`duration_seconds`** is what the phone says until Mux sends the real length.

## Friends

- **`get_globe_counts`** gives a person's cities, countries and days away, only to those they let see. It leaves out anywhere they may still be, and miles, which are personal.
- **`match_contacts`** finds people whose confirmed number is in your contacts. The phone scrambles the numbers first and we keep none, only how many were looked up. A daily limit stops anyone trying every number there is. It is 5,000 unless `contact_lookups_per_day` in `config` says otherwise. It leaves out anyone whose `findable_by_phone` is off. That starts on for adults and off under 18, and stays as it is when someone turns 18.
- **`get_person`** is the top of someone's page: name, username and the month they joined. It needs their ID, which only a link to them or their exact username gives.
- **`get_friends`** is your friends with their cities and countries, left empty when their setting hides them.
- **`get_friend_requests`** is who asked you, with the friends you share ("Knows Maya and Tess").
- **`get_creator`** is a creator's page in numbers: clips, places and followers. Only signed creators have a bio and a city.

## Trips

Seven functions, because the app can't do these itself:

- **`create_trip_invite`** gives any member a link's secret part, once. It lasts seven days.
- **`get_trip_invite`** is the card someone sees before joining: the trip's name, city, dates, number of members and who invited them.
- **`join_trip`** adds the person and says so in the chat. It refuses an old link and a thirteenth person.
- **`add_trip_ideas`** works at once, only on a trip with one person. It stops once the trip has a plan, because the planner has to find a time. A group votes (B6).
- **`remove_trip_idea`** drops an idea at once. In a group, only the owner or a contributor can.
- **`leave_trip`** takes you off a trip. An owner can pick who gets it. Otherwise it goes to whoever joined next.
- **`get_trip_likes`** is who on the trip liked which clips of its city, only for people on the trip.
- **`get_hidden_trip_likes`** gives someone under 18 one row for each 18+ place in those clips: who liked it, and which one only when it is a bar or club they may know by name.

A budget can be 0, for a trip and for someone's own day.

When someone leaves, the links they made stop working. When someone is removed, every open link to the trip stops, so they can't come straight back.

## Bars and clubs under 18
PRD section 6.3. The rule on `places` still hides every nightlife row, so what someone under 18 may know comes only from two functions.

- **`places.minimum_age`** marks a bar or club, and is its age label. A trigger sets it from the category, the name and the country, so nothing else has to. Nightlife without one is a casino, an adult venue or unclear, and stays hidden.
- **Open data lists some strip clubs, casinos and other adult venues as bars.** Words in the name catch many. For one that they miss, set `places.is_adult_venue` by hand; importing again never changes it.
- **`get_trip_bars`** gives someone under 18 the name, pin and age of the bars and clubs on their trip, in its votes, or in clips it liked. Never a photo, description or hours. It gives nothing when nobody on the trip is 18 or over.
- **The label is the national drinking age,** never under 18. It only tells people: what someone sees depends on whether they are 18.

## Votes

- **`propose_places`** opens one vote for each place, with the person's own yes and a card in the chat. **`propose_removal`** does the same to drop a stop, and **`propose_suggestion`** puts one of Strae's suggestions to the vote.
- **`cast_vote`** saves an answer, which can change until the vote closes. A vote to add a bar or club has a third, `yes-without-me`, which counts as a yes. Under 18 it refuses a plain `yes` there. More than half of everyone on the trip passes it at once.
- **After 48 hours** a timer in the database, checked every minute, settles it by the majority of votes cast. A tie leaves things as they are.
- When someone leaves the trip, their answer stops counting and open votes are checked again.
- **`nudge_voters`** sends one reminder to each person who still has votes to answer. Each vote gets one reminder, from any member.
- **A passed place goes to the trip's ideas,** not into the plan. Giving it a day waits for the planner (C8), because no plan is shown until our code has checked it. Swaps wait for the same reason.

## Rankings and boards

- **`save_ranking`** ranks a city, country or past trip you have been to, or ranks it again. The phone asks the this-or-that questions, then sends the reaction, where it belongs and the answers. **`move_ranking`** is dragging a row.
- **Scores** come only from the order, spread evenly inside Loved (6.7 to 10), Fine (3.4 to 6.6) and Not for me (0 to 3.3). Taking a city off your globe takes its ranking with it.
- **`get_board`** gives one measure at a time: cities, countries, days away or flights. Friends counts everything they let you see. Everyone counts only trips since each person joined, lists only people who chose Everyone, and is locked under 18. People with the same number share a place. Each row also has its countries and days away, and your own says how many people are behind you.
- **`get_friend_activity`** is the last 20 things friends did: a finished Strae trip, or a city ranked for the first time. It never sends a date, and leaves out places someone may still be in.
- A score for a place someone may still be in is hidden from friends, and so is the gap it would leave.
- **A flight** is any leg marked as by plane. That is a guess until the PRD's open question 9 is answered.

## Notifications and live chat

- **The database writes every line itself** when a vote opens, the group drops a stop, the dates change, someone sends a message or a clip, Strae suggests something, or a friend request arrives. Nobody gets a line for what they did themselves.
- **Lines never name a place,** because a member under 18 may not see it, and never repeat what a message said. `poll_id` leads to the vote, so the screen can put open votes first.
- Each trip has one unread chat line, which moves up with every message. Leaving a trip removes its lines. Taking back a friend request removes that one.
- **The switches are for pushes only.** The list always has everything. Sending a push (`send-push`) waits for the development build (F4).
- **`save_push_token`** remembers a phone. If someone else signs in on it, it moves to them.
- **Live updates** are on for messages, votes, answers and notifications. Supabase sends a change only to people whose access rules let them read it.

## Your data and reports

- **`export_my_data`** is Settings, download a copy. It returns everything we hold about the person asking. Other people appear only by username. A test fails when a new table about people is added, until someone decides whether the copy needs it.
- **`private.report_queue`** is every open report, oldest first, with what it is about and how many strikes that person has. The app can't reach it. We read it in the Supabase dashboard.
- **`private.handle_report`** closes a report, and every other one about the same thing. It can take a clip down and give a strike or a warning. The person sees what we wrote as the reason.
- **Not built:** ending upload rights after repeat strikes, which needs a number from us.
- **Deleting an account** is the `delete-account` function: the person's photos, then their sign-in, and every table follows. Group trips pass on, and what they wrote in a group chat stays without their name. Their clips go and the files land on `files_to_delete`, but a clip with an open report, or one we removed, stays hidden with no uploader. `clear_old_clips` deletes it after 30 days, once no report on it is open.

## Search

- **`search_places`** finds cities and places by any part of the name, whatever the accents or capitals. Exact names come first. Under 18 never finds nightlife.
- **`search_people`** finds people you have a link to by part of their name. Anyone else is found only by their whole username, so nobody can page through strangers (rule 23).
- **`search_clips`** finds live clips by caption, city or a place in them.
- Places and clips can be searched **inside one city** ("Search Venice").
- **`get_saved_count`** and **`get_saved_this_week`** say how many people put something in Want to go, never who. The weekly list needs at least three people.
- **`get_short_credits`** gives the credits on one of our own shorts. The shot list and facts stay on the server.
- **`search_missed`** is for a search that found nothing. It offers the name it was probably meant to be, or counts the miss, without who searched. Emails and phone numbers are never kept. **Ishaan:** a missed search can still be someone's name, so the shorts topic picker must not send these to an AI model as they are (rule 17).

The two search indexes take about 43 MB with every city and place we have now.

## Past trips and miles

- **`add_past_trips`** and **`replace_past_trip`** save a trip with all its cities, or nothing. They take only what may leave the phone: a name, a month, cities and days.
- **`add_finished_trips`** puts your Strae trips that have ended on your globe, once each. The app calls it when it opens the globe. One you remove does not come back.
- **Profile photos** are files in the `profile-photos` bucket (Supabase's file storage), each in a folder named after its owner. Only the owner can add, list or delete them. Anyone with a photo's address can open it, but only people allowed to find that person are given the address. The phone takes out the place, date and other hidden details first.
- **Photos of cities and sights** are files in the public `place-photos` bucket. Only our pipeline can add, change, delete or list them. `photo_source` on `cities` and `places` is the page a photo came from, kept as proof and not shown in the app.
- **`start_code_request`** decides whether a phone code may be texted, before it costs anything. There are limits per number, per network address and overall, each hour and each day. The numbers are private, in `config`. If they are missing, nothing is sent. Phone numbers and addresses are scrambled, and deleted after 30 days.
- **`record_city_visit`** saves the city an adult opened the app in, away from home. The phone never calls it near home. It is told only whether someone came from their main city, not which one. Friends see none of a journey's cities until 31 days after the last time the app was opened on it. During a Strae trip it saves nothing, because the trip counts its own miles.
- **Miles** between cities are worked out here, in a straight line, from the city list. Home is never involved. A Strae trip records only its destination city for now, not each city its plan passed through.
- **When friends see a past trip:** we only know its month, so it waits until that month has ended and its number of days has gone by (rule 15). With a month but no number of days it waits another 31 days. One added with no month shows at once.
- **What counts for miles:** a trip from a month after you joined. The month you joined in counts as before.

## Booking links

PRD section 6.10. Everything is in the `finance` schema, which nobody can open, not even our own server. Ranking and the planner run as that server, so this is what keeps them from learning what can be booked (rule 1). A test lists the only functions that reach into it.

- **`finance.booking_options`** is a partner's tour or ticket for a place, with an ordinary link, a tracked one if there is one, and a "from" price. It shows only once it is `approved`, one for each partner at a place.
- **`finance.booking_clicks`** is who opened a link, from which stop or place. It is in the copy under Your data, and goes with the account.
- **`get_booking_links`** and **`save_booking_tap`** are for the `booking-links` function alone. Someone under 18 gets nothing, and so does a trip whose plan isn't final.
- **Three values in `config`:** `booking_links` is `true` or off. `booking_tracked_partners` lists the partners whose links may earn, such as `["viator"]`. `booking_price_hours` is how old a price may be and still show: 1 unless set.

## Where this differs from PRD section 13

- **No `trip_chats`.** Every trip has exactly one chat, so members, invites and messages belong to the trip.
- **New tables** the screens or rules need: `cities`, `past_trips`, `trip_legs`, `poll_votes`, `suggestion_places`, `board_hides`, `clip_place_flags`, `strikes`, `notification_settings`, `push_tokens`, `search_misses` and `config`.
- **Similarity numbers and quality scores** sit in their own tables, so they are never sent to a phone.
- **The server writes stops, ideas and votes,** where the PRD says trip members. Otherwise the app could skip the vote or our plan check.
- **Someone you block is not told.** The PRD lets both people read a block.
- **Anyone signed in can send a report.** The PRD says server only. Nobody can read one back.
- **Left out until they are designed:** `trip_books`, `trip_photos`, `purchases`, `schools`, `earnings` and `payouts`.
- **Booking links sit in their own schema,** `finance`. Places and stops get no booking fields, and a database test fails if one is added.

## Guesses to check

1. When a trip's owner leaves or deletes their account, the trip passes to whoever joined first. A trip with nobody left is deleted. **Alex said yes,** and added that the owner can hand the trip over at any time and choose contributors, who can change the dates and the budget. **All three of us agreed on December 26,** and that an owner who leaves can pick the next one first.
2. Usernames are 3 to 30 lowercase letters, numbers, dots or underscores. Trip names are up to 80 characters, messages up to 2,000.
3. Blocking someone changes nothing in a trip you share: you both still see each other's messages there. It works everywhere else. **Alex chose this.**
4. Anyone signed in can see the name and photo of a person with a live clip.
5. A trip has both dates or neither.
6. Settled: similarity numbers have 768 values, from Gemini Embedding 2.

## From Ishar's check against the mock

Ishar's comment on pull request 13 lists what the mock shows and the contract doesn't carry. Where that needs storing, it is in these tables: city photos and regions, place descriptions and neighborhoods, details of each journey, walking distance and line, suggestions with several places, who did a notification, a creator's bio, how each miles leg was travelled, a clip's cover frame, hiding a friend from the boards, the "filmed without agreeing" report reason, and the community rules.

Counts, scores, join dates and "who liked it" can be worked out from what is stored. **Best months** for a city come from C12. **Ranking notifications** are not in Phase 1, so the `board` kind is unused.

**Budget is settled by Alex:** a slider, and one budget on each trip: what each person spends over the whole trip, the same for everyone. Someone's own budget in Settings stays a private amount per day. The mock's three ranges (screen 7.13) need redrawing.

## What the contract still needs

The contract (F3) and the tables now agree on form. These are missing from the database. Whoever owns the piece adds each one, as a new migration, when they build it. Until then the screens show sample data.

| Needed | For | Owner |
|---|---|---|
| State or region for each city, here and in the phone's own list | Telling two Bostons apart | Alex: B2 |
| Views on a clip: people who watched 3 seconds, or finished it | Creator pages | Ishaan: C6 |
| `buildPlan`, moving and removing stops, placing a voted stop, adding places to a planned solo trip, and swap votes | Plans | Ishaan: C8 |
| "Hours not confirmed" on a stop, worked out from the place's hours | Plans | Ishaan: C8, C11 |
| Best months for a city, and a photo for each country | Place pages, Been | Ishaan: C12 |

Two things the server must leave out for a reader under 18: a nightlife place, which the contract shows as "This place is 18+", and its name in any text beside it, such as why a stop is in the plan.
