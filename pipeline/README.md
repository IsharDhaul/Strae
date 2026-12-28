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

The shorts builder makes our own travel videos ([PRD section 11](../docs/prd.md)). So far `shorts/` has its two starting pieces, and nothing here makes a video yet:

- **`schema.ts`, the shot list format.** A shot list is the file that says what each shot shows and says. Claude writes it, and the builder checks it before downloading anything.
- **`fixtures/`, saved answers for tests.** A test reads these files instead of calling a paid service, so it needs no key.

| File in `shorts/fixtures/` | Stands in for |
|---|---|
| `places.json` | Our places table, until it exists. Four real Lisbon places, in the shape `npm run places` saves |
| `claude-quick.json`, `claude-list.json` | Claude writing a shot list |
| `pixabay-search.json` | A footage search. The first clip is too short to use, one is tall, and one is wide but sharp enough to crop |
| `gemini-check-pass.json`, `gemini-check-fail.json` | Gemini looking at frames of a clip |
| `inworld-voice.json` | The voice reading `claude-list.json`, with the time of every word. The sound itself is silence |

**The answers are written by hand from each service's documentation, not recorded.** We had no keys when we made them. Whoever builds a stage replaces its file with a real answer, first taking out keys and anything personal. The questions in the two Gemini files come from the PRD and may change with the prompt.

`placeId` in these files is a place's `overtureId`. Once the places table exists, it is the table's own ID.
