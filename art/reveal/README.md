# The reveal's films

> **Paused on 30 December 2026.** Ishar paused the film and moved on. It is not in the app, nothing in the app leads to it, and nobody is building it. The reveal in the app is a short map animation that brings someone to their plan (`src/components/reveal/`, PRD section 6.3). Nothing here should be built on without a new decision in the PRD.

The plan was for the reveal (PRD section 6.3, R38) to play a short film of each way of travelling in a plan: a train, a boat, a plane, someone walking. The vehicles are built and animated in Blender with Python, rendered with Cycles, and played in the app as video. The words and the small map stay live app code, because they change with every plan.

Only finished clips would go in the app, in `assets/reveal/`. This folder holds the scripts that make them. No frames, `.blend` files, downloaded materials or reference photographs are kept in the repo.

**Where it stopped:** stage 1, proving the look. The train is modelled, and the ferry and the airliner are roughed out. All three are held to the Black scheme. A draft of the plane, the train and the ferry passing into one another was rendered at a small size. No clip was ever put in the app, and `assets/reveal/` does not exist.

**Before picking it up again, from Ishar's notes on the last draft:**

- The moves from place to place must be much quicker. The draft gave each vehicle five or six seconds
- The point on the small map must travel its line naturally, speeding up and slowing down, never evenly. `preview.py` moves it with a plain ease; the app's reveal has the curve to copy (`covered` in `src/components/reveal/film.ts`)
- The train's side and close views, the ferry and the airliner do not pass for footage yet. They need far more small things: lettering, displays, handles, doors, panel lines, people behind the glass

## How a clip is made

1. `reveal/` builds a scene from nothing each time it runs: `track.py` and `train.py` for the train, `boat.py` for the ferry, `plane.py` for the airliner, `weather.py` for mist and rain, `materials.py` for surfaces. Scanned materials and night skies come from Poly Haven (free, CC0) and are downloaded into a cache outside the repo.
2. `render.py` renders the frames named in `render-list.json`. A frame that is already there is skipped, so a stopped render carries on where it left off.
3. `finish.py` turns a folder of frames into a clip: it adds the pass at both ends, grades the picture to the Black scheme, adds fine grain, and writes 10-bit HEVC with no sound.
4. `preview.py` lays clips out as the app's screen, with stand-in words and map, to watch a draft before anything is built in.

Nothing is simulated ahead of time. Wheels, springs, rain and waves are all worked out from the frame number, so any machine renders any frame and gets the same picture.

## Rendering

On this computer (Python 3.13):

```sh
python3 -m venv .venv && . .venv/bin/activate && pip install -r art/reveal/requirements.txt
python art/reveal/render.py --out out
python art/reveal/finish.py out/train assets/reveal/train.mp4
```

On GitHub: the workflow "Render the reveal" runs only for a branch named `ishar/reveal-redo`, so make a branch with that name (or change the name in `.github/workflows/reveal-render.yml`), change `art/reveal/render-list.json` on it and push. The workflow "Render the reveal" shares the frames between at most 12 machines and keeps the pictures for five days. Fetch them with `gh run download <run id>`. To carry on after a stop, list only the missing frames and push again.

On a Mac with Blender installed, in place of the first two lines: `/Applications/Blender.app/Contents/MacOS/Blender -b -P art/reveal/render.py -- --out out`.

## The screen

- **Middle, most of the screen:** the film
- **Top, about a fifth:** the map, small and dark, melting into black. Only this leg's line, with a dot that moves in step with the film. Mapbox's logo and credit stay readable
- **Bottom:** the words, on plain dark ground. Only facts from the plan: for a journey, when and where it leaves, the service, when and where it arrives, how long and how far. For the day on foot, each stop's name and time as the walker reaches it, and the minutes between

## One night, in the Black scheme

Every clip shares the app's Black scheme (DESIGN.md section 2), so the film and the screen round it are one picture.

- **Black:** the dark of every clip settles on the app's own black, `#0b0c0e`
- **Sea fog (tide):** the one hint of colour. It is the edge light on roofs and noses, the sky's fill and the mist
- **Bone:** every lit window, headlamp and yard lamp
- A navigation lamp keeps the red or green a real boat or aircraft shows, small and dim

The lamps in each scene are set to those colours, and `scheme` in `finish.py` grades every frame the same way: cool tones are drawn toward sea fog, lights come up in bone, stray colours are quietened and the floor is lifted to the app's black. Change the scheme there, once, and every clip follows.

## The pass

Every clip begins and ends on the same picture: a dark flank with one soft streak of bone light high in the frame. At the end of a shot the vehicle comes so close that its dark side fills the frame and its lit windows smear into that streak. The next clip opens on the identical picture, and the dark side slides away to the right to show the next scene. Because the two pictures are the same, any vehicle can follow any other and the cut can't be seen. Everything travels left to right. Words change inside the pass, never in the middle of a shot.

## Storyboard for the sample trip (about 23 seconds)

| Seconds | Picture | Words and map |
|---|---|---|
| 0.0 to 3.0 | The building screen, as now: the globe turns to Porto | Lisbon, its dates, the real counts |
| 3.0 to 3.4 | The globe's lit edge sweeps across and becomes the streak: the first pass | None |
| 3.4 to 3.8 | The dark slides off to the right. A main line at night after rain: wet rail, ballast, mist | Fade in: 8:40 Porto-Campanhã, Sample train 120, 11:50 Lisboa-Santa Apolónia, 3 h 10 min, 336 km. The map shows the line from Porto to Lisbon |
| 3.8 to 6.5 | Headlamps grow out of the mist. The rails light up toward the camera and rain crosses the beams | The dot sets off from Porto |
| 6.5 to 7.2 | The nose passes close, left to right. The camera turns with it | |
| 7.2 to 8.4 | Lit windows stream by, seats inside, wheels below | |
| 8.4 to 9.4 | The camera pushes in until the windows are one streak: the pass | Words fade out. The dot reaches Lisbon |
| 9.4 to 9.8 | The dark slides off. Black water at water level, a city's lights far off | Fade in: 12:30 Sample east pier, Down the Tagus, 12:55 Sample west pier, 25 min, 7.4 km. The map shows the river |
| 9.8 to 12.4 | The ferry's bow comes out of the dark and parts the water. Its wake catches the light | The dot moves downriver |
| 12.4 to 13.4 | The hull slides by, close | |
| 13.4 to 14.4 | The camera pushes in to the hull: the pass | Words fade out |
| 14.4 to 14.8 | The dark slides off, as the hem of a coat. Wet stone paving at ankle height | Monday |
| 14.8 to 17.3 | Steps, left to right. A pause and a turn of the heel at the first stop | 10:00 Mosteiro dos Jerónimos, with a tick. The map shows the day's walk |
| 17.3 to 20.4 | Walking on. A pause at the second stop | 15 min on foot, then 12:00 Belém Tower, with a tick |
| 20.4 to 21.4 | The coat sweeps close: the last pass | Words fade out |
| 21.4 to 23.0 | The small map grows down to become the plan's own map, and the plan comes up over it | Success |

## The plane (5 seconds, not in the sample trip)

The sample trip has no flight, so the plane's clip is not in the storyboard above. The draft plays it first, with a made-up flight's words.

| Seconds | Picture |
|---|---|
| 0.0 to 0.4 | The dark slides off to the right. Night above a cloud deck, stars over it |
| 0.4 to 3.2 | The airliner comes on from ahead and to one side, banking toward the camera, cabin windows lit. It gains on the camera |
| 3.2 to 4.4 | The nose goes by, left to right, and the camera drops in beside the cabin, just over the wing |
| 4.4 to 5.0 | The lit windows stream by faster and faster until they are one streak: the pass |

The brief asks for a shot from off the wingtip. From straight abeam a 37 m aircraft is a thin line on an upright screen, so the camera starts ahead of the wingtip and looks back along the aircraft, which fills the width.

## Keeping it under 35 seconds

Every journey and every stop on the walked day is always shown and named. Only how long each is held changes.

1. Journeys next to each other by the same vehicle share one shot, and the words change over it.
2. If the film is still over 35 seconds, each journey's shot is cut from 6 seconds toward 4. The cut comes off the approach, never the pass.
3. If it is still too long, the walk between stops is cut from 2.5 seconds toward 1.2 for each stop.

## Sizes the models are built to

- Train: cars 26.1 m long, 2.83 m wide, 4.05 m high over the rail, floor at 1.25 m, bogies 19 m apart with a 2.5 m wheelbase, 920 mm wheels. From Siemens' Viaggio Comfort and Stadler's FLIRT data sheets. It is no real make and carries no logo or livery
- Track: 60E1 rail (172 mm tall, 72 mm head, 150 mm foot), 1,435 mm gauge, concrete sleepers 2.6 m long every 0.6 m, contact wire 5.5 m over the rail
- Ferry: 27 m long, 6.8 m wide. Rough for now
- Airliner: 37.57 m long, 35.8 m in span, a fuselage 3.95 m wide, wings swept 25 degrees, engines 2.05 m across the fan and 5.75 m out from the centre line. The sizes single-aisle twin-jets share, from Airbus's published A320neo figures. It is no real make and carries no logo or livery. Rough for now
