# The reveal's films

The reveal (PRD section 6.3, R38) plays a short film of each way of travelling in a plan: a train, a boat, someone walking. The vehicles are built and animated in Blender with Python, rendered with Cycles, and played in the app as video. The words and the small map stay live app code, because they change with every plan.

Only finished clips go in the app, in `assets/reveal/`. This folder holds the scripts that make them. No frames, `.blend` files, downloaded materials or reference photographs are kept in the repo.

**Where it stands (30 December 2026):** stage 1, proving the look, is with Ishar. The train is modelled and the ferry is roughed out. A draft of the train passing into the ferry has been rendered at a small size. Nothing is in the app yet, and `assets/reveal/` does not exist yet.

## How a clip is made

1. `reveal/` builds a scene from nothing each time it runs: `track.py` and `train.py` for the train, `boat.py` for the ferry, `weather.py` for mist and rain, `materials.py` for surfaces. Scanned materials and night skies come from Poly Haven (free, CC0) and are downloaded into a cache outside the repo.
2. `render.py` renders the frames named in `render-list.json`. A frame that is already there is skipped, so a stopped render carries on where it left off.
3. `finish.py` turns a folder of frames into a clip: it adds the pass at both ends and fine grain, and writes 10-bit HEVC with no sound.
4. `preview.py` lays clips out as the app's screen, with stand-in words and map, to watch a draft before anything is built in.

Nothing is simulated ahead of time. Wheels, springs, rain and waves are all worked out from the frame number, so any machine renders any frame and gets the same picture.

## Rendering

On this computer (Python 3.13):

```sh
python3 -m venv .venv && . .venv/bin/activate && pip install -r art/reveal/requirements.txt
python art/reveal/render.py --out out
python art/reveal/finish.py out/train assets/reveal/train.mp4
```

On GitHub: change `art/reveal/render-list.json` on the branch `ishar/reveal-redo` and push. The workflow "Render the reveal" shares the frames between at most 12 machines and keeps the pictures for five days. Fetch them with `gh run download <run id>`. To carry on after a stop, list only the missing frames and push again.

On a Mac with Blender installed, in place of the first two lines: `/Applications/Blender.app/Contents/MacOS/Blender -b -P art/reveal/render.py -- --out out`.

## The screen

- **Middle, most of the screen:** the film
- **Top, about a fifth:** the map, small and dark, melting into black. Only this leg's line, with a dot that moves in step with the film. Mapbox's logo and credit stay readable
- **Bottom:** the words, on plain dark ground. Only facts from the plan: for a journey, when and where it leaves, the service, when and where it arrives, how long and how far. For the day on foot, each stop's name and time as the walker reaches it, and the minutes between

## The pass

Every clip begins and ends on the same picture: a dark flank with one soft streak of warm light high in the frame. At the end of a shot the vehicle comes so close that its dark side fills the frame and its lit windows smear into that streak. The next clip opens on the identical picture, and the dark side slides away to the right to show the next scene. Because the two pictures are the same, any vehicle can follow any other and the cut can't be seen. Everything travels left to right. Words change inside the pass, never in the middle of a shot.

## Storyboard for the sample trip (about 23 seconds)

| Seconds | Picture | Words and map |
|---|---|---|
| 0.0 to 3.0 | The building screen, as now: the globe turns to Porto | Lisbon, its dates, the real counts |
| 3.0 to 3.4 | The globe's lit edge sweeps across and becomes the streak: the first pass | None |
| 3.4 to 3.8 | The dark slides off to the right. A main line at night after rain: wet rail, ballast, mist | Fade in: 8:40 Porto-Campanhã, Sample train 120, 11:50 Lisboa-Santa Apolónia, 3 h 10 min · 336 km. The map shows the line from Porto to Lisbon |
| 3.8 to 6.5 | Headlamps grow out of the mist. The rails light up toward the camera and rain crosses the beams | The dot sets off from Porto |
| 6.5 to 7.2 | The nose passes close, left to right. The camera turns with it | |
| 7.2 to 8.4 | Lit windows stream by, seats inside, wheels below | |
| 8.4 to 9.4 | The camera pushes in until the windows are one streak: the pass | Words fade out. The dot reaches Lisbon |
| 9.4 to 9.8 | The dark slides off. Black water at water level, a city's lights far off | Fade in: 12:30 Sample east pier, Down the Tagus, 12:55 Sample west pier, 25 min · 7.4 km. The map shows the river |
| 9.8 to 12.4 | The ferry's bow comes out of the dark and parts the water. Its wake catches the light | The dot moves downriver |
| 12.4 to 13.4 | The hull slides by, close | |
| 13.4 to 14.4 | The camera pushes in to the hull: the pass | Words fade out |
| 14.4 to 14.8 | The dark slides off, as the hem of a coat. Wet stone paving at ankle height | Monday |
| 14.8 to 17.3 | Steps, left to right. A pause and a turn of the heel at the first stop | 10:00 Mosteiro dos Jerónimos, with a tick. The map shows the day's walk |
| 17.3 to 20.4 | Walking on. A pause at the second stop | 15 min on foot, then 12:00 Belém Tower, with a tick |
| 20.4 to 21.4 | The coat sweeps close: the last pass | Words fade out |
| 21.4 to 23.0 | The small map grows down to become the plan's own map, and the plan comes up over it | Success |

## Keeping it under 35 seconds

Every journey and every stop on the walked day is always shown and named. Only how long each is held changes.

1. Journeys next to each other by the same vehicle share one shot, and the words change over it.
2. If the film is still over 35 seconds, each journey's shot is cut from 6 seconds toward 4. The cut comes off the approach, never the pass.
3. If it is still too long, the walk between stops is cut from 2.5 seconds toward 1.2 for each stop.

## Sizes the models are built to

- Train: cars 26.1 m long, 2.83 m wide, 4.05 m high over the rail, floor at 1.25 m, bogies 19 m apart with a 2.5 m wheelbase, 920 mm wheels. From Siemens' Viaggio Comfort and Stadler's FLIRT data sheets. It is no real make and carries no logo or livery
- Track: 60E1 rail (172 mm tall, 72 mm head, 150 mm foot), 1,435 mm gauge, concrete sleepers 2.6 m long every 0.6 m, contact wire 5.5 m over the rail
- Ferry: 27 m long, 6.8 m wide. Rough for now
