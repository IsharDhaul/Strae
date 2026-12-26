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

`npm run sights` then checks the famous sights against Wikidata, which is free and needs no key. Overture often lists a famous sight several times, some of them in the wrong part of the city. The result goes in `places/work/checked/`, with a list of everything it changed. The original files stay as they were.

Overture has no opening hours and no prices.

`npm run cities` rebuilds the city list the app uses to name photos. The steps are at the top of `places/build-cities.ts`.
