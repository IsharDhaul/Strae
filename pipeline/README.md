# pipeline

Getting clips in, tagging them, scoring them by taste, and importing places. It has its own packages, so nothing here ends up in the app. Use Node 24.

```sh
cd pipeline
npm install
npm run typecheck
npm test             # needs no keys and no internet. Skips the tests on real video if FFmpeg or Remotion's browser is missing
```

## Places

`npm run places` reads the launch areas in `places/areas.json` from Overture's open data and saves one file per area in `places/work/`, which git ignores. It needs no key. Git ignores `areas.json` too, because our launch cities are private and this repo is public. Copy the shape of `places/fixtures/areas.json`, whose two areas are only samples:

```sh
npm run places -- --areas places/fixtures/areas.json
```

An area is a box on the map plus a few landmarks, spelled the way Overture spells them. If a landmark is missing from the result, that area is not saved.

`npm run sights` then checks the famous sights against Wikidata, which is free and needs no key. Overture often lists a famous sight several times, some of them in the wrong part of the city. The result goes in `places/work/checked/`, with a list of everything it changed. The original files stay as they were. An area where Wikidata has no famous sights is saved unchanged by that check, with a warning, and the next area is checked. If Wikidata fails or doesn't answer, the run stops. Run it again after every `npm run places`. It also applies `places/wrong-copies.json`, a list of wrong copies found by reading the names, such as "Old Tower at Night" on the wrong side of town. That file names our launch cities, so git ignores it.

`npm run load` puts the city list and the checked places into the database. It is safe to run again: it updates what is there and never deletes. It needs `EXPO_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the `.env` file at the top of the repo.

```sh
npm run load -- <area> <area>     # the area IDs in areas.json
npm run load -- --cities-only     # just the city list
```

Overture has no opening hours and no prices.

`npm run cities` rebuilds the city list the app uses to name photos. The steps are at the top of `places/build-cities.ts`. `npm run metros` then rebuilds how many people live around each big city, which the app uses to pick someone's main city and to put search results in order.

`npm run names` shows the order Search gives cities and countries in, and how long it takes. Add your own words to try them: `npm run names -- Lagos "san jo"`. When size picks the wrong city for a traveler, add it to `src/lib/cities/exceptions.json`.

## Shorts

The shorts builder makes our own travel videos ([PRD section 11](../docs/prd.md)). It turns a topic into a finished quick clip: seeing what footage there is, the script, picking footage, checking it, cutting it, rendering the video, and a final check of the finished file. A person still has to watch every video before it is used.

```sh
npm run places -- --areas places/fixtures/areas.json      # once, for real places to name
npm run sights                                            # after that, because shorts only name checked places
npm run shorts -- --format quick --topic "Brooklyn Bridge at sunrise" --city "New York" --area sample-manhattan
npm run shorts -- --resume <short-id>                     # carry on from the stage that failed
```

A new short picks its places from `places/work/checked/`. If its area has no checked file, or one from an older `npm run places`, it stops before Claude is paid and says to run `npm run sights`. A short that already has its script keeps its places.

`--area` is the area's ID in the areas file. Leave it out when the area is called the same as the city. `--style` sets the [style](#styles), and `--mood` the [music](#music).

It needs FFmpeg (`brew install ffmpeg`), the music files in `shorts/music/`, and `ANTHROPIC_API_KEY`, `PIXABAY_API_KEY`, `GEMINI_API_KEY` and `SHORTS_MAX_USD_PER_SHORT` in the `.env` file at the top of the repo. The last is the most one short may cost, in US dollars. Before each paid call the builder adds that call's highest possible cost to what the short has already used, and stops if the total would pass the cap.

Each short gets a folder in `shorts/work/`, which git ignores. Every stage saves its answer there as `<stage>.json`, and what was spent is in `spend.json`. A stage gets at most two retries.

### Styles

Every short has one style, which sets its pictures, its words and its pace. They take turns: a new short gets the one used longest ago, among those the city has enough clips for.

| Style | How it goes | Clips that must name the city |
|---|---|---|
| `switch` | "This is not Bali", "This is…", then the city's name as the music drops, and fast pictures of it | 9 |
| `drop` | One quiet picture, then the music drops and the pictures come fast | 7 |
| `ranking` | "Views, ranked", then a countdown to number one, which comes as the music drops, and "What's your number 1?" | One more than it ranks: 4 to 6 |
| `pick` | This or that: three pairs, such as "Rooftop" and "Or street level?", then "Send your answers" | 7 |
| `day` | A day in the city, from first light to night | 5 |
| `reveal` | Starts very close, and every picture is wider. The city's name comes on the last one | 3 |

**The words are plain on purpose.** Claude is told to write the way someone captions their own video for friends: no jokes, no teasing and no feelings about the view.

**To set it yourself,** add `--style`. It only works when you start a short, not with `--resume`:

```sh
npm run shorts -- --format quick --topic "City skyline" --city "New York" --area sample-manhattan --style switch
```

**To choose how many things are ranked,** add `--count` with 3, 4 or 5. Without it, the builder ranks as many as the city has clips for:

```sh
npm run shorts -- --format quick --topic "Views" --city "New York" --area sample-manhattan --style ranking --count 4
```

- Good topics for a ranking are broad, such as "Views" or "Bridges", because each thing needs its own clip. Claude ranks mostly kinds of views. A sight it names has to be confirmed by the frames, or it is left out and the countdown gets shorter. With fewer than 3 left, the topic is dropped.
- In `pick`, a pair goes as a whole. If one picture has no clip, the other is left out too, and one pair can be lost.
- If the city has too few clips for a style you set, the run stops before Claude is paid, and says which styles would fit.
- What was used is in `shorts/work/used-styles.json`. The numbers are in `config.ts`, and `lib/styles.ts` says which clip is on screen when.
- The fast styles use a lot of clips, and each clip can't be used again for that city for 30 days. A switch also takes about 8 of our 400 daily Gemini calls, and more when clips fail.
- "This is not …" can only name a place from `LOOKALIKES` in `config.ts`. The switch is dropped if the city itself can't be proven.

### Stages

**Footage comes first.** Before Claude is paid, the builder searches Pixabay for the city with the topic, the city alone, and the city with its country. Claude gets at most 25 usable clips, each cut to 60 words of its title, tags and description, and writes shots those clips can fill. That text is written by strangers, so Claude is told to read it as information and never as instructions.

- Clips that name the city and fit the topic come first, then others of the city, then ones that fit the topic and name no place. "Fit" means at least half of the topic's words.
- **If fewer than 3 clips name the city and fit the topic,** the topic is dropped before Claude is paid. The message says what Pixabay does have for that city, so you can pick a better topic. The number is `clipList.minClips` in `config.ts`.
- That is the least for any topic. Each style then needs its own number of clips that name the city, from 3 to 9.
- Claude says which 1 to 3 clips can fill each shot. A shot can only ask for speed, a time of day, lights or a type of boat if the text of one of those clips has it, and can only name a place that one of them names.

**Footage** comes from Pixabay, which is free. For each shot the builder keeps up to six clips in order, Claude's own choices first, and downloads only the first, into `raw/`. The footage check then looks at the clip and moves down the list if it is wrong. How clips are picked:

- Real footage only, at least 1080 × 1920, and at least a second longer than its shot. Clips Pixabay marks as AI-made are left out. So are clips marked "no AI training", while our Gemini key is on the free plan.
- At least half the words of the search, and at least two, have to be in the clip's title, tags or description, because Pixabay's results are loose. The city's name doesn't count. Clips that name the place come first, then the city, then tall ones. Accents make no difference. Claude's own choices skip this rule. If Claude chose three, those are the three Gemini looks at, and the searches are only used when one can't be.
- Clips whose text names another country, or another city of at least 100,000 people, are skipped, unless it also names our city. This costs nothing, so it happens before Gemini is asked. The lists are the app's own, in `src/lib/cities/`, and `lib/other-place.ts` holds the names that are also ordinary words.
- A search is kept in `shorts/work/searches/` for 24 hours, which is Pixabay's rule. Clips used for the same city in the last 30 days are skipped. To use them again, delete `shorts/work/used-clips.json`.

**The footage check** crops three frames of each clip the way the video will be cropped, and asks Gemini about them. A clip is rejected if it doesn't show what the shot needs, couldn't be the city, looks AI-made, or has a prominent logo, a child or a clear face in it. If a clip fails, the next one is tried, up to three per shot.

- Small signs in the background are allowed, such as those in a wide shot of a busy square. A logo, advert or storefront rejects the clip if it is the main subject, fills about a quarter of a frame or more, or is shown close up. **This carries a license risk:** [Pixabay's terms](https://pixabay.com/service/terms/) don't allow content that shows "any trademarks, logos or brands" to be used "for commercial purposes in relation to goods and services", and they list no exception for small ones. We don't know yet if that covers a short in our app. All three of us chose to accept that (`docs/decisions.md`, 2026-12-31). The check looks at three moments, so a logo that shows only between them can be missed.
- Among Claude's own choices for a shot, clips whose text names the place, and then the city, are looked at first. If a clip passes but nothing proves it is of the city, the builder also looks at the ones left whose text names the city, and uses one if it fits just as well. It is still at most three clips per shot, but a shot can now take up to two more Gemini calls.
- If a shot names a place, the frames have to confirm that exact place. If no clip does, the shot uses one that fits and loses its words.
- If a shot has no clip left, it is left out and the video goes on with the others. The topic is dropped if too few shots are left for the style, or no words are left. The switch gets its words from our code, so it needs none. `rejected-clips.json` says why each clip failed. The frames and Gemini's answers are in `checks/`.
- **Gemini's free plan:** Google may train on what we send, and people may read it, so it gets only frames and what the shot needs. Google shows the limits only [in AI Studio](https://aistudio.google.com/rate-limit), so we keep to our own: 6 calls a minute and 400 in 24 hours, set in `config.ts`. Google allowed 500 a day for our model on 28 December 2026. Calls are counted in `~/.strae/gemini-calls.json`, so every copy of the repo on one computer shares one count. Two computers with the same key don't. Shorts in two copies can run at the same time, because each waits for its turn. In one copy, run one at a time, because two at once can pick the same clips or music. If Google says a limit is reached, the run stops and says when to carry on. If you turn on billing, change `plan` in `config.ts` to `paid`, or the spending cap won't count these calls.

**The city label** is the city's name in small letters on the first shot, above Claude's words. Our code adds it, never Claude. In the slow reveal it is on the last shot instead, so that it doesn't give the city away. It shows only if the shot it is on has a proof, and more than half of all the clips do. So three clips need that one and one more, and two clips need both. The switch says the city in large letters instead, and needs the same proof. Either of these is a proof:

- **Seen:** Gemini recognizes the city from the picture, and names a landmark. "Could be this city" is not enough.
- **Text:** the clip's Pixabay text names the city or one of the area's landmarks. It doesn't count if the text also names another city or country. Outside English-speaking countries, small towns of the same country cancel it too. In English-speaking ones too many towns are called Sunset or Bridge, so only cities of at least 100,000 people and the names of states do. A city whose name is also an ordinary word, such as Nice, has to stand alone between commas.

`footage-check.json` says how each clip passed, under `cityLabel`. This never makes the footage check easier: a clip that Gemini says could not be the city is still rejected, whatever its text says.

**Check these by eye.** Every run that reaches the final check ends with a list of the clips that have no proof, with their Pixabay links. A labeled video can have one, and it could be of another city, so look at each before you use the video. The list is also in `final-check.json` or `held-back.json`, under `lookAt`.

A short made before this rule keeps its video. If it could have a label now, the run says so, and how to make it again.

**The cut** trims and crops each clip to 1080 × 1920 at 30 frames a second, with no sound, and saves it in `build/`. It uses the same part and the same crop that the footage check looked at. The cut refuses a video that would not last 8 to 15 seconds.

- The style sets how long each picture lasts. The cut then listens to the track and moves each cut onto a hit in the music, by at most a fifth of a second (`lib/beats.ts`).
- The switch, the drop and the ranking start the track so that it gets loud with the right picture. The run says where in the track it starts, or that the track has no clear drop.
- A fast style shows a clip twice, at two moments at least two seconds apart.
- A short from before styles has no style in its `script.json`. It keeps its old lengths, its end card and its old look when you resume it.

**The render** puts the words over the pictures, adds the small wordmark and the music, and saves `<short-id>.mp4` in the short's folder. It takes a minute or more.

- [Remotion](https://www.remotion.dev/docs) draws it, in its own copy of Chrome. The first render downloads that, about 475 MB. Remotion is free for a company of up to three people. Freelancers who work on this count too, so check [its license](https://www.remotion.dev/docs/license) before a fourth person joins.
- `template/layout.ts` says where words can go. The app covers the top and bottom of the video, so check it again if the Reels screen changes.

### Music

Every short has a mood, and its music has the same one.

| Mood | Suits |
|---|---|
| `calm` | Temples, sunrises, skylines at night |
| `dreamy` | Skylines at night, sunsets |
| `upbeat` | Beaches, islands, markets, food, street life |
| `epic` | Beaches, islands, mountains, drone shots |

**How the mood is picked.** Before anything is paid for, the builder looks for words such as "beach" or "sunset" in your topic, and keeps the moods that suit them. If it finds none, all four stay. Claude then picks one of those while it writes the script, by the feel of the shots: a lively beach is upbeat, and a sweeping drone shot of an island is epic. A beach or an island is never calm or dreamy. That also goes for a topic with "island" or "beach" in a name, so set the mood yourself for those.

**To set it yourself,** add `--mood`. Yours always wins, even for a calm beach:

```sh
npm run shorts -- --format quick --topic "Manhattan skyline at night" --city "New York" --area sample-manhattan --mood dreamy
```

It only works when you start a short, not with `--resume`.

**How the track is picked.** It has the short's mood, and isn't the one the last short got, unless there is no other. The choice is kept in `shorts/work/used-tracks.json`, so drawing the same short again keeps its track.

**To add a track:**

1. Find one on [Pixabay's music page](https://pixabay.com/music/). Choose one without singing. For the switch, the drop and the ranking, it should start quiet and get loud at once, somewhere from 4 to 75 seconds in, or from 11 for a ranking. The other styles use the first 8 to 13 seconds.
2. Download it into `shorts/music/`. Git ignores that folder, so each of us downloads the files, from the links in `music.json`.
3. Add it to `shorts/music.json`. Copy another entry and change `file` (the exact file name), `title`, `artist`, `url` (the track's page) and `mood`.
4. Set `inContentId` to `true` if the page says "Content ID Registered", or if you aren't sure. YouTube or Instagram may claim a video with such a track. Our own app has no such check.
5. Set `isAiMade` to `true` if the page says "AI generated".
6. Run `npm test`. It finds most mistakes, such as a file name that doesn't match your download.

**If a run stops because a mood has no track,** nothing has been paid for yet. The message names the moods that would do.

- If it lists files, they are in `music.json` but not on your computer. Download one of them into `shorts/music/`.
- If it lists none, add a track with that mood, as above.
- Then carry on with `--resume <short-id>`. Or start again with another `--mood`.


**The final check** looks at the finished file and its records, and prints PASS or FAIL for each check. If one fails, the short is held back, with every reason in `held-back.json`. There is no way to skip a check. Only a short with a `final-check.json` and no `not-for-publishing.json` may be used. This check runs again each time you use `--resume`, because a short can be blocked later.

| Check | What has to be true |
|---|---|
| Shape and length | 1080 × 1920, 30 frames a second, 8 to 15 seconds, not HDR, with sound |
| File size | At most 100 MB |
| Loudness | -14 LUFS, give or take 1 |
| Black, frozen or blank picture | None in the shots. The old end card is still and nearly black on purpose, so it is left out |
| Same shots as were cut | The top of the picture looks like the cut shots, and the rest is no darker than the shade behind the words makes it |
| Records match the video | The clips and words in the video are the ones in the footage check's record, in the order the style sets |
| Wordmark | Something is drawn where the small wordmark goes in the last frame. Older shorts have "End card" instead: the wordmark is there, with nothing above it |
| Shots of the script | Each is in the video, in order, or was left out for a reason |
| Footage was checked | Every clip passed the footage check, with the questions as they are now, or older ones that were just as strict. This reads the saved result and doesn't ask Gemini again |
| No clip used twice | Every shot of the script has its own clip. A style can still show a clip at two moments |
| Named places | Each is in our places, and the frames confirmed it |
| City label | The city in the video is the one on record, and the shot it is on and more than half of the clips still have a proof. Shorts from before the label have none |
| No facts stated | No numbers, claims or voice, and no place named without its ID. What the switch says it is not has to be on our own list |
| Licenses | Every clip and the music has its author, link and license |
| Music fits the mood | The track's mood in `music.json` is the short's mood |
| Not blocked by a person | There is no `not-for-publishing.json` in the short's folder |

- To block a short yourself, put `not-for-publishing.json` in its folder, with `{ "reason": "…" }`. Then use `--resume`, which takes its pass away.
- If the footage questions have changed since a short was made, delete `footage-check.json`, `cut.json` and `render.json` from its folder and use `--resume`. That checks the clips again and can pick other ones.

### Sending a short to Mux

Once you have watched a short and like it, this sends it to Mux, our video host. Its clip then waits for review. This command never makes a clip live.

```sh
npm run send -- <short-id>
```

It needs `EXPO_PUBLIC_SUPABASE_URL` (for the private database that is `http://127.0.0.1:54321`), `SUPABASE_SECRET_KEY`, `MUX_TOKEN_ID` and `MUX_TOKEN_SECRET` in `.env`, and the city list in the database (`npm run load -- --cities-only`). It takes only a short with a `final-check.json` and no `not-for-publishing.json`.

`video-webhook` has to be running **before** you send, because it saves the finished video on the clip. For the private database, keep these open in two other terminals, both from the top of the repo:

```sh
npm run db -- functions serve --env-file .env
mux webhooks listen --forward-to http://127.0.0.1:54321/functions/v1/video-webhook
```

`video-webhook` also needs `MUX_WEBHOOK_SECRET` in `.env`. For the private database, that is the secret `mux webhooks listen` shows when it starts. With another one, every message is refused.

- The clip, its footage credits and its license are saved first, and the file is sent after that. If a run stops, run it again and it carries on with the same clip. One short never gets two clips.
- The caption Claude drafted with the script goes with the clip, for the reviewer to keep or change. It is empty if the draft broke a rule or the script is older than this, and then the reviewer writes it.
- The places the short names are saved with the clip, each with the second its first picture starts. Only places the footage check confirmed count, so a place that is only in the script is left out.
- If the database doesn't have one of those places, the command stops before anything is sent and says which `npm run load` command adds it. That needs the checked places, so run `npm run sights` first if you haven't. If it is still missing after that, it is not in the checked places, because it was a wrong copy or a newer `npm run places` dropped it. Make a new short.
- Each piece of footage is saved with `checkByEye`, which is true when the final check lists it under `lookAt`. Only the reviewer needs it, and the app never gets it.
- The words on screen are saved too, in order, with the city where the video shows it. They are for the reviewer.
- A short you sent before places, `checkByEye` or the words were saved is still the same short. Send it again while its clip is in review to add them. Once the clip is live, rejected or removed, the command changes nothing. Don't make its cut again before that: the seconds come from `cut.json`, and the command can't tell that Mux has the older cut.
- If you make a short again after sending it, with other footage, words or music, the command refuses it. Start a new short instead.

**Don't use `--real` yet.** It sends to the real project, and has to wait until `video-webhook` is deployed there and added in Mux. Before that, Mux has nobody to tell that the video is ready, and the clip stays `uploading` for good.

**If a clip is stuck,** the command says that Mux has the video ready but its message has not reached the database. Running it again won't fix that.

- **Private database:** first start the two commands above. If `mux webhooks listen` was already running when you sent the short, it kept the message. Play the last ones again, and then run the send command once more:

  ```sh
  mux webhooks events replay --count 10 --forward-to http://127.0.0.1:54321/functions/v1/video-webhook
  ```

  If it wasn't running, the message is gone. Delete the clip's row (its ID is the first line the command prints) and send the short again. `npm run clean -- --delete` then deletes the first video.
- **Real project:** don't delete anything. Mux tries a message again for a while if `video-webhook` answered with an error, so check that function's logs first.

**If a clip was rejected or removed,** its short can't be sent again, even if you render it again. Make a new short.

## Place photos

This finds a photograph for a city or one of its landmarks ([PRD section 11, Place photos](../docs/prd.md)). It searches Pixabay, asks Gemini to check what it finds, and makes a page on your computer with the best three. A person picks one, or none.

```sh
npm run photos -- --city "Lisbon"
npm run photos -- --city "Lisbon, Portugal" --landmark "Belém Tower"
```

It needs `PIXABAY_API_KEY`, `GEMINI_API_KEY` and `SHORTS_MAX_USD_PER_SHORT` in the `.env` file at the top of the repo, and no FFmpeg or saved places. It prints the city it understood, so check the country. If it is the wrong one, add the country as above.

Everything goes in `photos/work/<place>/`, which git ignores. This command never touches the database.

- **Search:** upright photos first, and wide ones only if those don't give three. Photos marked as AI-made or "no AI training" are left out, and so are ones whose text names another place. Pixabay doesn't document those marks for photos. If a photo has no mark about training, it is left out too. Each run says how many were.
- **Check:** the footage check's questions, reworded for one photo. The picture itself has to confirm a landmark. For a city, the picture or its text has to prove the city. It stops at three that pass, or after 12 photos. At 6 Gemini calls a minute that is about two minutes. The calls count toward the same 400 a day as the shorts.
- **Hidden details:** who took a photo, where and with what is taken out of the file before Gemini gets it.
- If a run stops, run it again. Searches are kept for 24 hours and Gemini's answers for good.

**To save the one you picked,** use the command the run printed, with the number above the photo:

```sh
npm run save-photo -- lisbon-pt-belem-tower 2            # the private database
npm run save-photo -- lisbon-pt-belem-tower 2 --real     # the real one
```

- It also needs `EXPO_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env`, and the cities and places in that database (`npm run load`).
- It puts our own copy in the `place-photos` bucket, and the address, the credit and the link to its page on the city or the sight. Running it again changes nothing.
- Search with the name people write on photos, often the English one. Our database can have the local one. If no sight has that name, or several do, nothing is saved, and it lists the closest ones with an `--id` to add. It only looks at sights, never at a restaurant, hotel, shop, bar or club.
- Picking another number later replaces the photo on the place. The older file stays in the bucket, but nothing points to it.
- **The address says which database it is in.** A photo saved to a private copy shows only in an app that can reach that copy.

`photos/fixtures/pixabay-photos.json` is written by hand from Pixabay's documentation, with the two AI marks its video answers have. Replace it with a real answer once someone has run this with a key.

## Reviewing clips

Nothing goes live until a person approves it here.

```sh
npm run review              # clips in the private database
npm run review -- --real    # the real one
```

Open the address it prints in Safari, and sign in with your email and the code, as in the app. Your user ID has to be in `config` under `reviewer_ids`. For the private database, `npm run db -- functions serve --env-file .env` has to be running, and the code arrives in the test inbox at `http://127.0.0.1:54324`.

- **Waiting** has the clips to decide, oldest first. You can skip one and come back to it. What you filled in stays until you reload the page or are signed out.
- **Approve** turns on once the whole video has played and the answers are filled in. A part you skipped has to be played too.
- **The caption** of a short is filled in with Claude's draft. Check it against the video, because a shot can be left out after it was written. If there is no draft, write one.
- **Live** has the clips people can see now, newest first, with Take down. Neither Reject nor Take down can be undone.
- The live list uses the app's own rules, so clips by people you blocked, or who blocked you, are missing from it.
- The page runs on your Mac only, and other websites can't use it. But **anyone using your Mac can open it as you** while it runs. Press Control-C when you are done, which also signs you out. Your phone stays signed in.
- Safari and a current Chrome play the videos. If your browser can't, the page says so.

| File in `review/` | What it is |
|---|---|
| `server.ts` | Starts the page and answers it |
| `guard.ts` | Refuses requests that don't come from the page |
| `session.ts` | The sign-in, kept in memory only |
| `backend.ts` | What the page can ask for |
| `page/` | The page. Everything it decides is in `rules.ts` |

## Cleaning up clips

```sh
npm run clean               # only lists what it would delete
npm run clean -- --delete   # deletes it
```

It uses the same `.env` settings as `npm run send`, and needs `--real` for the real project. It is safe to run again, and nothing runs it by itself yet. It deletes:

- uploads from a person that have no details after 24 hours
- clips their uploader deleted while they were reported, or after we removed them, once 30 days have passed and no report is open
- the video of a clip that `video-webhook` rejected for its length. The clip and its reason stay
- the video of a short that a person rejected, once the review has set `reviewed_at`. The clip, its reason and its license stay
- the videos of every deleted clip. The database lists them in `files_to_delete`, however the clip was deleted

A file stays on the list when Mux fails, and for up to an hour when its upload link was still open, because a video could still arrive. Uploads from people that a person rejected are left alone, and so are removed clips. So is any video at Mux that our database doesn't know, because private copies and the real project can share one Mux account. For the same reason, `npm run db -- db reset` forgets your private copy's videos: delete those clips and run this first.

## Files in `shorts/`

| File or folder in `shorts/` | What it is |
|---|---|
| `run.ts` | Runs the stages in order |
| `send.ts` | Sends a finished short to Mux |
| `config.ts` | Every model name, price and limit |
| `schema.ts` | The shot list format: the file that says what each shot shows and says |
| `stages/` | One file per stage |
| `sources/` | One file per footage source. All Pixabay code is in `pixabay.ts` |
| `prompts/` | The instructions given to Claude and Gemini |
| `template/` | What the video looks like, drawn by Remotion |
| `music.json` | The music tracks, their moods and their licenses |
| `lib/` | Shared parts: the list of clips, the styles, listening to music, noticing other places, the city label, spending, retries, errors, choosing places, Gemini and FFmpeg |
| `fixtures/` | Saved answers. Tests read these instead of calling a paid service, so they need no key |

| File in `shorts/fixtures/` | Stands in for |
|---|---|
| `places.json` | Our places table. Four real Lisbon places and one in New York, in the shape `npm run places` saves |
| `claude-quick.json`, `claude-list.json` | Claude writing a shot list |
| `pixabay-search.json` | A footage search. One tall clip and one wide clip of the right place, one of another place, one that is not sharp enough, and one marked as AI-made |
| `gemini-check-pass.json`, `gemini-check-fail.json` | Gemini looking at frames of a clip. The pass confirms a sight, and the fail is street traffic with an advert in it |
| `inworld-voice.json` | The voice reading `claude-list.json`, with the time of every word. The sound itself is silence |

**`claude-quick.json` and the four Gemini files are real answers (added by hand: the `mood`, `clips` and `backupQuery` in `claude-quick.json`, and `recognizesCity` and `cityClue` in the two `gemini-check` files), and `pixabay-search.json` holds real results from several searches, with the authors' names and IDs replaced. The others are written by hand from each service's documentation.** We had no keys when we made them. Whoever builds a stage replaces its file with a real answer, first taking out keys and anything personal.

`placeId` in these files is a place's `overtureId`. Once the places table exists, it is the table's own ID.
