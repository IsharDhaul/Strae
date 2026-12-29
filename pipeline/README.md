# pipeline

Getting clips in, tagging them, scoring them by taste, and importing places. It has its own packages, so nothing here ends up in the app. Use Node 24.

```sh
cd pipeline
npm install
npm run typecheck
npm test             # needs no keys and no internet
```

## Places

`npm run places` reads the launch areas in `places/areas.json` from Overture's open data and saves one file per area in `places/work/`, which git ignores. It needs no key. Git ignores `areas.json` too, because our launch cities are private and this repo is public. Copy the shape of `places/fixtures/areas.json`, whose two areas are only samples:

```sh
npm run places -- --areas places/fixtures/areas.json
```

An area is a box on the map plus a few landmarks, spelled the way Overture spells them. If a landmark is missing from the result, that area is not saved.

`npm run sights` then checks the famous sights against Wikidata, which is free and needs no key. Overture often lists a famous sight several times, some of them in the wrong part of the city. The result goes in `places/work/checked/`, with a list of everything it changed. The original files stay as they were. It also applies `places/wrong-copies.json`, a list of wrong copies found by reading the names, such as "Old Tower at Night" on the wrong side of town. That file names our launch cities, so git ignores it.

`npm run load` puts the city list and the checked places into the database. It is safe to run again: it updates what is there and never deletes. It needs `EXPO_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the `.env` file at the top of the repo.

```sh
npm run load -- <area> <area>     # the area IDs in areas.json
npm run load -- --cities-only     # just the city list
```

Overture has no opening hours and no prices.

`npm run cities` rebuilds the city list the app uses to name photos. The steps are at the top of `places/build-cities.ts`. `npm run metros` then rebuilds how many people live around each big city, which the app uses to pick someone's main city and to put search results in order.

`npm run names` shows the order Search gives cities and countries in, and how long it takes. Add your own words to try them: `npm run names -- Lagos "san jo"`. When size picks the wrong city for a traveler, add it to `src/lib/cities/exceptions.json`.

## Shorts

The shorts builder makes our own travel videos ([PRD section 11](../docs/prd.md)). So far it does the first two steps of a quick clip: the script, and finding footage for it. It doesn't make a video yet.

```sh
npm run places -- --areas places/fixtures/areas.json      # once, for real places to name
npm run shorts -- --format quick --topic "Brooklyn Bridge at sunrise" --city "New York" --area sample-manhattan
npm run shorts -- --resume <short-id>                     # carry on from the stage that failed
```

`--area` is the area's ID in the areas file. Leave it out when the area is called the same as the city.

It needs `ANTHROPIC_API_KEY`, `PIXABAY_API_KEY` and `SHORTS_MAX_USD_PER_SHORT` in the `.env` file at the top of the repo. The last is the most one short may cost, in US dollars. Before each paid call the builder adds that call's highest possible cost to what the short has already used, and stops if the total would pass the cap.

Each short gets a folder in `shorts/work/`, which git ignores. Every stage saves its answer there as `<stage>.json`, and what was spent is in `spend.json`. A stage gets at most two retries.

**Footage** comes from Pixabay, which is free. For each shot the builder keeps up to six clips in order and downloads only the first, into `raw/`. The next stage, the footage check, will look at the clip and move down the list if it is wrong. How clips are picked:

- Real footage only, at least 1080 × 1920, and at least a second longer than its shot. Clips Pixabay marks as AI-made are left out.
- At least half the words of the search, and at least two, have to be in the clip's title, tags or description, because Pixabay's results are loose. The city's name doesn't count. Clips that name the place come first, then the city, then tall ones.
- A search is kept in `shorts/work/searches/` for 24 hours, which is Pixabay's rule. Clips used for the same city in the last 30 days are skipped. To use them again, delete `shorts/work/used-clips.json`.

| File or folder in `shorts/` | What it is |
|---|---|
| `run.ts` | Runs the stages in order |
| `config.ts` | Every model name, price and limit |
| `schema.ts` | The shot list format: the file that says what each shot shows and says |
| `stages/` | One file per stage |
| `sources/` | One file per footage source. All Pixabay code is in `pixabay.ts` |
| `prompts/` | The instructions given to Claude |
| `lib/` | Shared parts: spending, retries, errors and choosing places |
| `fixtures/` | Saved answers. Tests read these instead of calling a paid service, so they need no key |

| File in `shorts/fixtures/` | Stands in for |
|---|---|
| `places.json` | Our places table. Four real Lisbon places and one in New York, in the shape `npm run places` saves |
| `claude-quick.json`, `claude-list.json` | Claude writing a shot list |
| `pixabay-search.json` | A footage search. One tall clip and one wide clip of the right place, one of another place, one that is not sharp enough, and one marked as AI-made |
| `gemini-check-pass.json`, `gemini-check-fail.json` | Gemini looking at frames of a clip |
| `inworld-voice.json` | The voice reading `claude-list.json`, with the time of every word. The sound itself is silence |

**`claude-quick.json` is a real answer, and `pixabay-search.json` holds real results from several searches, with the authors' names and IDs replaced. The others are written by hand from each service's documentation.** We had no keys when we made them. Whoever builds a stage replaces its file with a real answer, first taking out keys and anything personal. The questions in the two Gemini files come from the PRD and may change with the prompt.

`placeId` in these files is a place's `overtureId`. Once the places table exists, it is the table's own ID.
