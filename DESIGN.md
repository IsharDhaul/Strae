# Strae design system

**Last updated:** December 31, 2026

Design only. This file describes how Strae looks, moves and speaks. It contains no app code, no keys and no business plans.

- **What each screen does** is in `docs/prd.md`. **How it looks** is here. **Who builds it, and when,** is in `docs/phase-1.md`.
- **The screens themselves** are drawn in the interactive mock and the screen PDFs (`Strae 01 Onboarding` to `Strae 11 Added screens`), with this file drawn as `Strae Design system.pdf`. They sit in the team's shared Drive folder, not in this repo. Screen numbers such as 4.10 are the page numbers in those files. Section 11 is a PDF only: the interactive mock does not hold it, and where the two differ on those screens, section 11 is the newer one.
- **If they disagree:** the mock decides screens, layout and wording. `docs/prd.md` decides rules about money, age, privacy and safety. Stop and raise anything else.
- Pages marked Proposed in the mock (Home Screen widgets, a Live Activity, a trip roll, Compare globes) are ideas, not scope. Don't build them.

## Screen map

| Mock section | Screens | PRD |
|---|---|---|
| 1 Onboarding | 1.1 to 1.26: welcome, sign up, birth date, name, home, two question screens, photo import, who can see it, your globe | Section 6.2, R31, R33, R37 |
| 2 Home | 2.1 to 2.9: globe, scrolled stats, a place, a past trip, notifications, miles | Section 6.5, R15, R21, R29 |
| 3 Search | 3.1 to 3.4: search, results, nothing found, a place | R7 |
| 4 Trips | 4.1 to 4.28: trips, calendar, plan over the map, chat and votes, new trip, the reveal, Been, boards, ranking, Want to go | Sections 6.3 and 6.4, R11, R14, R22, R23, R28, R30, R38 |
| 5 Reels | 5.1 to 5.10: clips, add to trip, places in a clip, report, share, a creator | R2, R8, R10, R28 |
| 6 Plus | 6.1 to 6.11: post a clip, story cards | Section 6.6, R3, R24 |
| 7 Profile | 7.1 to 7.19: profile, friends, settings, privacy, your data | R36, R37, R39, R40 |
| 8 Navigation | The dock, sheets, flows, permissions | Section 6.1 |
| 9 States | Empty, loading, failed, offline, under 18, large text | Section 16 |
| 10 Motion | Timings and keyframes | Section 6 of this file |
| 11 Added screens | 11.1 to 11.22, drawn after the mock and already in Black: the budget slider on New trip, trip settings and Travel style; a bar or club under 18, and "This place is 18+" (redrawn December 31, 2026, in `Strae 11 Added screens 11.10 to 11.13.pdf`); leaving a trip you own; the privacy wording and the phone-number switch | Section 6.3, R9, R19, R36, R37 |

## 1. Direction: Night flight

The app is the view from a window seat after dark: near-black, bone type, sea fog as the one hint of colour, a real Earth
with its cities lit, and photographs carrying all the colour. The place is always louder than the interface.

- Locked: the joined **æ** mark and the **stræ** wordmark, both Newsreader Italic, weight 500.
- Colour scheme: **Black**, with the Flat finish (chosen December 24, 2026, from the five in the mock).
- Phase 1 is dark only. Light mode will be redesigned later; the Light column in section 2 is the earlier design, kept for
  reference and not to be built yet.
- Rejected: "Paper atlas" (cream and serif everywhere; the commonest generated look, and photographs lose their glow on it).
  "Departure board" (black, monospace, amber; reads as a flight tracker, and amber was already turned down).
- Never: pink, candy accent colours, gradient blobs, glows as decoration, emoji as icons, glass on content,
  Spotify-Wrapped-style reveals, anything that reads as a booking site, a TikTok clone or a kids' game.

## 2. Colour

| Token | Dark (Black) | Light (to be redesigned) | Use |
|---|---|---|---|
| bg | #0b0c0e | #f6f5f2 | Every screen |
| bg2 | #070809 | #eceae5 | Onboarding, under sheets |
| bg3 | #000000 | #e0ddd6 | Map water, deepest |
| s1 | #15171a | #ffffff | Grouped lists, cards |
| s2 | #1e2125 | #e9e7e1 | Fields, secondary buttons |
| s3 | #2a2e33 | #d9d6ce | Selected segment |
| ink | #ece6d8 | #161b22 | Text, primary buttons (Bone / Ink) |
| ink2 | #bcc3cc | #4a5563 | Secondary text |
| ink3 | #959fac | #566170 | Labels, hints |
| line | ink at 11% | ink at 11% | Hairlines (0.5 pt) |
| tide | #8fb4c8 | #2a6684 | Here, on, focus. The one hint colour |
| tide2 | #5f8fa9 | #3d7f9f | Switch on, key action in system alerts |
| red | #ff6b62 | #c02519 | Delete and error text |
| badge | #d7352b | #c02519 | Behind the white count on a badge |
| heart | #ff453a | #e0352b | A liked clip |
| fill | black at 26% | ink at 6% | Inset rows on a sheet |

Rules: colour is never decoration. Tide marks where you are and what is switched on. Red means a like, a waiting vote, or
something being deleted. Colour on the logo is only ever a hint. All text pairs meet WCAG 2.1 AA (4.5 to 1). Measured for Black on
every surface from bg to s3: ink 11.0 to 16.9, ink2 7.7 to 11.8, ink3 5.1 to 7.8, tide 6.2 to 9.5, red 4.9 to 7.5, and white
on the badge 4.7. The heart and tide2 are never text; both stay above 3 to 1. The PDFs still show the Sea fog values.

## 3. Type

Three faces, each with one job.

- **Newsreader** (variable, optical size on): the brand voice. Italic 500 for the mark and wordmark only. Roman 400 to 450
  for screen titles, place names and every large number.
- **The system typeface** (SF Pro on iPhone; the PDFs show Inter because SF cannot be embedded): everything you read or press.
- **B612 Mono** (designed for Airbus cockpit displays): times, flight data, the boarding pass and the receipt.

| Style | Face | Size / line (pt) | Use |
|---|---|---|---|
| Large title | Newsreader 400 | 34 / 40 | Screen titles |
| Title 1 | Newsreader 400 | 28 / 33 | Questions, sheet headings |
| Title 2 | Newsreader 450 | 22 / 27 | Section openers |
| Title 3 | Newsreader 450 | 19 / 24 | Captions under the globe |
| Headline | System 600 | 17 / 22 | Row titles that matter, buttons |
| Body | System 400 | 17 / 22 | Running text, list rows |
| Callout | System 400 | 16 / 21 | Chat |
| Subhead | System 400 | 15 / 20 | Second lines |
| Footnote | System 400 | 13 / 18 | Hints, footers, clip username and caption |
| Caption | System 400 | 12 / 16 | Stat labels, clip location |
| Caption 2 | System 500 | 11 / 13 | Map labels |
| Data | B612 Mono 400 | 12 / 16 | Times, pass, receipt |

Sizes are the iOS text styles, so Dynamic Type scales everything. Sentence case everywhere. No all-caps labels in the
interface. Lining figures. Clip text follows Instagram's proportions: username 13 semibold, caption 13, location 12,
with 8 and 6 pt between them.

## 4. Space, shape, surface

- Spacing on a 4 pt grid: 4, 8, 12, 16, 20, 24, 32, 40, 56. Screen margin 20.
- Rows at least 60 pt tall (52 inside a group). Every touch area at least 44 by 44, even where the drawn shape is smaller (map pins at 26, close buttons at 32, chips at 34): the area extends past the drawing.
- Radii: 10 thumbnails, 16 fields and tiles, 22 cards and groups, 28 hero photos, 47 floating sheets, 55 the screen.
  Buttons and the dock are capsules.
- Two levels only. Content is flat, separated by hairlines. Glass floats above with one shadow (0 10 30, 34% black) and a
  half-point light edge.
- **Glass is allowed on:** the dock, round navigation buttons, sheets, alerts, menus, toasts, the keyboard. Nowhere else.
  Blur 26, saturation 170%. Glass fill is rgba(30, 33, 38) at 74%, and rgba(40, 44, 50) at 82% for the raised kind.
- Icons: Phosphor, regular weight. 24 pt in the dock, 20 to 22 elsewhere. Filled only for the selected tab, a like and a
  saved bookmark. No other app's logo is drawn; sign-in buttons carry the provider's glyph as the platform requires.

## 5. The four pictures

**Photographs.** Real, credited photographs of the place named. No stock people; avatars are initials. One large photograph
per section, not a grid of equals. No tint, no filter. Text on a photograph only over a bottom shade.

**Maps.** OpenStreetMap geometry redrawn in the scheme's greys: water deepest, land a step up, buildings above that. In Black
the mock takes the fog drawing down to 35% saturation and 62% brightness; match that in the Mapbox style. Routes are bone,
3 pt, and follow the real path (walking routes from the OSM foot network). Stops are numbered bone discs. Water names in
Newsreader italic. "You are here" is the tide dot. Attribution "© OpenStreetMap" on every map.

**The globe.** NASA night lights over shaded terrain; lit from behind so a crescent of dawn sits on the edge; a thin
atmosphere. Places been are bone lights, places wanted are rings, each current home is a tide ring only the owner sees. A past
home is a smaller, open tide ring with "Lived in" and the city beside it, also only for the owner. Routes are true
great circles lifted off the surface. It moves 1 to 1 with the finger and coasts when released (friction 0.955 per frame).

**Vehicles. Paused on 30 December 2026: not in the app, and nobody is building them (PRD section 6.3).** The rules below
are kept for when the films come back. The plan was for the reveal to play a film of each way of travelling in a plan: a
train, a boat, a plane, someone walking. They are made in Blender and played as video (`art/reveal/`). They are hyperrealistic: every shot should pass for footage from a cinema
camera on a real night, in one dark world shared by every shot. If it looks like a render, a game or a product mock-up, it
is not finished.

- Built from the real thing: real dimensions and proportions, and what a close camera sees modelled as real geometry
  (panel joints, rounded edges, door seals, bolts, wipers, couplings, glass with thickness, a lit interior with seats)
- Real surfaces: scanned materials, paint under a clear coat with a faint ripple, metal worn where hands and weather reach
  it, and dirt, water and scratches where they would really gather. Perfectly clean is what gives 3D away
- A real place: lit and reflected by a captured night sky as well as our own lamps, on true ground (wet stone, ballast,
  moving water), with thin mist or fine rain where it fits
- Real light: lamps with real sizes and falloff, in the Black scheme's own colours. The night is the app's black, the
  edge light and the air are sea fog (tide), and every lit window and lamp is bone. A navigation lamp keeps its real red
  or green, small and quiet. No fake glows, gradients, neon or added lens flares
- A real camera: full-frame lens, shallow focus pulled with the subject, natural motion blur, slight movement, fine grain.
  Low and close, slow and heavy. The vehicle fills half to two thirds of the screen
- Colour: bone, graphite, steel and glass, with tide as the only hint. No real company's logo, livery or name, and no
  recognisable copy of a branded design. Any lettering is invented numbers and plain figures
- People only from the waist down, so never a face
- Every clip opens and closes on the same picture, the pass: near-black with one soft streak of bone light. Everything
  travels left to right
- Clips are opaque, silent, 10-bit, and carry fine grain so the dark has no bands. One grade (`scheme` in
  `art/reveal/finish.py`) settles every clip's dark on bg and holds its colours to tide and bone, so the film melts into
  the screen round it

On the film's screen, when it returns, the film has the middle, a small dark map has the top fifth and melts into black,
and the plan's words sit at the bottom on plain dark ground. Its moves from place to place must be much quicker than the
drafts were. The words are set as a timetable: the time in B612 Mono, the place in
Newsreader, the service in the system face. Only the map's moving dot is tide.

## 6. Motion

Springs are given as duration and bounce (Apple's convention). Stiffness = (2π / duration)², damping = (1 − bounce) × 4π / duration, mass 1.

| Token | Duration | Bounce | Use |
|---|---|---|---|
| snappy | 0.30 s | 0 | Taps, toggles, the dock plate |
| smooth | 0.45 s | 0 | Pushes, a card growing into a page, toasts |
| sheet | 0.50 s | 0.12 | Sheets settling at a height |
| lively | 0.40 s | 0.25 | A like, a tick, a vote landing. The only bounce |
| globe | 0.90 s | 0 | The globe turning to a place, map zooms |
| rise | 1.40 s | 0 | First launch only |

Not springs: fade 0.15 s linear; slow fade 0.3 s ease out; routes drawn at constant speed (0.7 to 2.4 s); counts roll up
in 0.4 s ease out.

The reveal's traveller is the one line that is not drawn at constant speed. It pulls away, runs, and takes longer to
settle into a place than it took to leave (a cubic Bézier through 0.4, 0 and 0.2, 1). A journey takes 0.9 s at most and a
walk between two stops 0.6 s at most; the map goes from one leg to the next in about half a second, eased. One name leaves
before the next arrives.

Rules: movement shows travel or shows where something came from. Anything dragged follows the finger and can be reversed.
A reveal can always be skipped with a tap. With Reduce Motion the globe does not turn by itself and reveals and zooms become
0.2 s cross-fades.

Haptics: selection tick (date wheel, tab change, each trip found); light impact (like, tick, vote button); medium impact
(sheet landing, a stop dropped into a day, the pass landing); success (vote passed, plan built, score given); warning
(a vote that did not send); none for anything the app does by itself.

## 7. Components

Every component and its states are drawn on the three component pages of the PDF.

- **Buttons:** primary (bone fill), secondary (s2 fill), text, destructive (red text); sizes 50, 36 and 30 pt. Pressed:
  scale 0.97, 85% opacity. Disabled: 38%. Working: a spinner replaces the label and the width does not change.
- **Navigation:** round glass buttons 44 pt; large titles in Newsreader that collapse to a 17 pt inline title on scroll;
  the profile button (initials, 36 pt) at the top right of Home and Search. On Trips the two top corners are Been and
  Want to go, and Reels has no top buttons but For You and Following.
- **Dock:** floating glass capsule, five places: Home, Search, plus, Trips, Reels. Selected tab is filled and sits on a
  plate. Plus is an action, not a place: it opens a sheet (post a clip, make a story card) and is never selected. The badge
  is red and only ever counts open votes. Darker glass over a clip.
- **Rows:** on hairlines; leading rank, avatar or 44/56 pt thumbnail; trailing score in Newsreader, value, switch or chevron.
- **Numbers:** set as type (Newsreader 34) with a 12 pt label. Never in boxes.
- **Fields:** a label, a 22 pt value and a hairline. Caret in tide. Search is a capsule on s2.
- **Controls:** system switch (tide2 when on), round tick, segmented control, chips (only for things you press).
- **Budget slider:** follows the switch. A 4 pt track (ink at 40%), filled in tide2 up to a 28 pt white knob, in a row 44 pt
  tall. Every step is the same width, with a notch and a label where the step size changes. "Not set" has no knob at all;
  $0 has the knob at the start. While dragging, the knob grows to 32 pt and the number turns tide. Tapping the number opens
  the number pad. Someone who can see a budget but not change it gets no knob and an ink3 fill. Drawn on 11.1 to 11.9.
- **"This place is 18+":** what someone under 18 sees of a casino or adult venue, on a stop, an idea and a vote: a moon on
  an s3 tile where the photo would be, the stop number on s3, and the line in ink2. No name, photo or pin, and it does not
  open. Calm, never red. Drawn on 11.10 to 11.13, beside the bar or club.
- **A bar or club, under 18:** inside their own group's trip it keeps its name. The same moon tile stands where the photo
  would be, and the age label follows the name. The stop has a bone number, a pin like any other and the walking leg to it.
  It opens as a sheet with no photo and no "Watch the clip": the name and age label, the day and time, and one ink2 line
  saying its photos and clips aren't shown under 18. An idea has no plus. Drawn on 11.10 to 11.13.
- **Age label:** a small tag after a bar's or club's name, such as 18+ or 21+. It takes the age from the rules where the
  place is. Fill s3, text ink2 in Caption 2, 17 pt tall, corners 5. Never red, and not a button. A 21+ label tells and
  does not block: anyone 18 or over sees the place in full, with its label, and gets every answer. Drawn on 11.10 and
  11.13.
- **Sheets:** float 8 pt inside the screen, grabber on top, follow the finger; the trip plan sheet has three heights.
- **Alerts and menus:** system alerts are drawn exactly as iOS draws them. Buttons say what they do.
- **Vote card:** one bar per person, the count in words, Yes and No; when it closes it states the result and where the
  place went. A vote on a bar or club has three answers: "Yes, I'm in" (primary) beside "Yes, go without me", with "No"
  on its own row under them. Under 18, "Yes, I'm in" is not offered, so the card has two buttons like any other vote.
  Drawn on 11.13.
- **Story cards:** three, at 1080 by 1920. The boarding pass is paper with B612 Mono data and sits slightly crooked; its
  barcode holds only the route, never a booking or ticket number. The receipt is thermal paper with a torn edge. The route
  is the one card that moves: six seconds, the line drawn along the great circle. No airline or shop logos on any of them.
- **States:** empty (a Newsreader title, one sentence, one or two buttons, left-aligned), loading (shapes in the exact
  layout, only after 300 ms), failed (what happened, whether anything is lost, the retry), offline (the saved copy, and how
  fresh it is).

## 8. Words

Short, calm, specific. Second person. No exclamation marks, no "we". A button says what it does. The same thing has the
same name everywhere: a trip, a stop, a clip, a vote, a story card, your globe. Counts are real and unrounded until they
pass ten thousand. Names are cut with an ellipsis after one line.

## 9. Privacy rules that are part of the design

These came out of the privacy research for the redesign. `docs/prd.md` section 3 holds the same rules as product promises; if the two ever differ, that file wins.

1. Home is never a place on the record. Trips start and end at "Home", a word with no coordinates. Nothing within 50
   miles of home is counted or shown. That covers a second home too. Past homes show only on the person's own globe.
2. The photo import reads the date and place of each photo, on the phone. Photos are never opened or uploaded. Places are
   named from a city list stored in the app.
3. Nothing is visible to anyone by default. Friends see cities, counts and scores only when the owner turns that on. Under 18,
   "Everyone" is not offered.
4. Nobody's current location is shown. Friends see a trip after it ends, unless they are in its group.
5. Clips have their location data stripped before upload; the place is whatever the creator types.
6. Engineering rules to carry forward: invite links last seven days; no screen or endpoint lets anyone page through
   strangers; the server stores cities, never coordinates or routes. A past trip keeps its month and number of days, and a
   trip planned in Strae keeps its dates.
7. Permissions are asked where the feature starts: photos in onboarding, notifications at the first vote in a trip chat,
   location at the first tap on miles, contacts in Find friends, planning data at the first plan. Each priming screen has
   one button. Nobody is asked twice.

## 10. Accessibility

Contrast 4.5 to 1 or better for all text in both modes. iOS text styles throughout; at the largest sizes rows grow, stat
rows wrap and side-by-side buttons stack. Targets 44 pt. The globe is one VoiceOver element that reads the counts, with
the places behind a rotor action. Colour is never the only signal. Reduce Motion is honoured everywhere.

## 11. Schemes in the mock, and the one we chose

The interactive mock has two switches outside the phone. **We chose Black with the Flat finish,** and section 2 now holds its values. The other schemes and the Realistic finish are kept here for the record only. The screen PDFs were drawn in Sea fog, so read layout from them and colour from section 2. Read every colour from tokens, never from a hex value in a screen, so the light mode can be added later as values.

| Scheme | Dark bg | Raised | Hint | Light bg | Light hint |
|---|---|---|---|---|---|
| Sea fog (the PDFs) | #1a2029 | #212833 | #8fb4c8 | #f3efe6 | #2a6684 |
| Graphite | #1b1c1e | #232427 | #cdb98a | #f2f0eb | #6f5a25 |
| Moss | #18201c | #1f2924 | #a3c49c | #eef0e6 | #3a6640 |
| Harbour | #121a2a | #192336 | #93b2e6 | #eef1f6 | #2c5697 |
| **Black (chosen)** | #0b0c0e | #15171a | #8fb4c8 | #f6f5f2 | #2a6684 |

Finish: Flat (chosen) or Realistic. Realistic treats surfaces as materials: a fine grain on the page, cards raised with a top highlight and a soft cast shadow, fields and segmented controls pressed in, buttons and switch knobs convex, the dock a thick slab of glass, map pins enamel. The hint colour stays sea fog under every scheme. Ink, type, spacing, icons and motion do not change.

The contrast figures in section 2 were re-run for Black on December 24, 2026. Run them again when the light mode is redesigned.

## 12. Credits

Map data © OpenStreetMap contributors (ODbL), drawn from the OpenStreetMap vector tiles. Walking routes from the OSM foot
network via the FOSSGIS routing server. Earth imagery: NASA Earth Observatory (Blue Marble, Black Marble). Icons: Phosphor
(MIT). Fonts: Newsreader (OFL), Inter (OFL), B612 Mono (OFL).

The reveal's films are lit and surfaced with free CC0 assets from Poly Haven (polyhaven.com). Night skies: Kloppenheim 04
(Greg Zaal), Kloppenheim 02 Pure Sky (Greg Zaal, Jarod Guest), Shark Rock Pier (Jenelle van Heerden). Materials: Gravel Stones and Rusty Metal 04 (Amal Kumar), Concrete Floor
Worn 001 (Dimitrios Savva, Rico Cilliers), Asphalt 02 (Rob Tuytel), Forest Ground 04 (Rob Tuytel, Rico Cilliers), Denim
Fabric 05 (colormass, Rico Cilliers). The train, ferry, airliner, track and overhead line are our own models. Lettering on the train
is set in B612 Mono.

Photographs are from Wikimedia Commons. Each was cropped and resized.

| Slot | File | Author | Licence | Source |
|---|---|---|---|---|
| amalfi | Atrani (Costiera Amalfitana, 23-8-2011).jpg | Paolo Costa Baldi | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Atrani_(Costiera_Amalfitana,_23-8-2011).jpg |
| bali | Tanah-Lot Bali Indonesia Pura-Tanah-Lot-01.jpg | CEphoto, Uwe Aranas | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Tanah-Lot_Bali_Indonesia_Pura-Tanah-Lot-01.jpg |
| banff | Moraine Lake 17092005.jpg | Gorgo | Public domain | https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg |
| barcelona | Casa Milà - Barcelona, Spain - Jan 2007.jpg | Diliff | CC BY 2.5 | https://commons.wikimedia.org/wiki/File:Casa_Mil%C3%A0_-_Barcelona,_Spain_-_Jan_2007.jpg |
| bled | Bled-Island-Castle-2021-Luka-Peternel.jpg | Luka Peternel | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bled-Island-Castle-2021-Luka-Peternel.jpg |
| capetown | Bahía de Smitswinkel, Sudáfrica, 2018-07-23, DD 49.jpg | Diego Delso | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bah%C3%ADa_de_Smitswinkel,_Sud%C3%A1frica,_2018-07-23,_DD_49.jpg |
| capetown2 | Bo-Kaap Primary colours.jpg | Witstinkhout | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Bo-Kaap_Primary_colours.jpg |
| cascais | Coasts of Cabo da Roca 13.jpg | Kent Wang | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Coasts_of_Cabo_da_Roca_13.jpg |
| chefchaouen | Blue Alley at Chefchaouen - panoramio.jpg | Adrian Farwell | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Blue_Alley_at_Chefchaouen_-_panoramio.jpg |
| chicago | Chicago Riverwalk (51556708640).jpg | ajay_suresh | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Chicago_Riverwalk_(51556708640).jpg |
| dolomites | Sonnenuntergang mit Blick auf die Drei Zinnen (cropped).jpg | Andrea Schieber | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Sonnenuntergang_mit_Blick_auf_die_Drei_Zinnen_(cropped).jpg |
| florence | Firenze - Piazzale Michelangelo, Firenze, Italy - April 6, 2015 02.jpg | Giorgio Galeotti | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Firenze_-_Piazzale_Michelangelo,_Firenze,_Italy_-_April_6,_2015_02.jpg |
| frecciarossa | Frecciarossa 1000 No' 08.jpg | The Nikon User | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Frecciarossa_1000_No%27_08.jpg |
| hanoi | Hanoi Train Street (20231225b) (53489076293).jpg | Takeshi Aida | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Hanoi_Train_Street_(20231225b)_(53489076293).jpg |
| hokkaido | Toyohira River running through Jōzankei, Sapporo, Hokkaido, Japan (Jan | Ch1pabeck | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Toyohira_River_running_through_J%C5%8Dzankei,_Sapporo,_Hokkaido,_Japan_(January_2024).jpg |
| istanbul | Istanbul panorama (16293921746).jpg | Juraj Patekar | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Istanbul_panorama_(16293921746).jpg |
| kotor | 20090719 Crkva Gospa od Zdravlja Kotor Bay Montenegro.jpg | User:Ggia | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg |
| kyoto | Torii path with lantern at Fushimi Inari Taisha Shrine, Kyoto, Japan.j | Basile Morin | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine,_Kyoto,_Japan.jpg |
| kyoto2 | Wooden and bamboo facades of dwellings with sudare in a cobbled street | Unknown | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Wooden_and_bamboo_facades_of_dwellings_with_sudare_in_a_cobbled_street_of_Gion,_perspective_effect_with_vanishing_point,_Kyoto,_Japan.jpg |
| kyoto3 | Nobu3withfoxy IMG 0155 (14564801685).jpg | nobu3withfoxy | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Nobu3withfoxy_IMG_0155_(14564801685).jpg |
| kyoto4 | Toris inari 3.jpg | Dariusz Jemielniak ("Pundit") | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Toris_inari_3.jpg |
| lisbon | Lisbon 3.jpg | Travelinho | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Lisbon_3.jpg |
| lisbon2 | Santo Estêvão e o rio Tejo (6197363529) (cropped).jpg | Leandro Neumann Ciuffo | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Santo_Est%C3%AAv%C3%A3o_e_o_rio_Tejo_(6197363529)_(cropped).jpg |
| lofoten | Hamnøya, Toppøya, Olenilsøya and other islands of Reinefjorden in Mosk | Ximonic (Simo Räsänen) | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Hamn%C3%B8ya,_Topp%C3%B8ya,_Olenils%C3%B8ya_and_other_islands_of_Reinefjorden_in_Moskenes,_Nordland,_Norway,_2022_June.jpg |
| madrid | Puerta de Alcalá, Madrid, España, 2017-05-18, DD 14.jpg | Diego Delso | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Puerta_de_Alcal%C3%A1,_Madrid,_Espa%C3%B1a,_2017-05-18,_DD_14.jpg |
| marrakech | Jardins de la Ménara.jpg | Bernard Gagnon | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Jardins_de_la_M%C3%A9nara.jpg |
| mexico | Palacio de Bellas Artes de Noche.jpg | Jptellezgiron | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Palacio_de_Bellas_Artes_de_Noche.jpg |
| milan_centrale | Milan CentralStation 016 4294.jpg | Ludvig14 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Milan_CentralStation_016_4294.jpg |
| nyc | USA-NYC-Brooklyn Bridge3.jpg | Ingfbruno | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:USA-NYC-Brooklyn_Bridge3.jpg |
| oaxaca | Florecer en Oaxaca.jpg | Juan Porter | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Florecer_en_Oaxaca.jpg |
| osaka | Dotonbori view from Tazaemonbashi (towards east) 2023-07-04.jpg | LMP 2001 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Dotonbori_view_from_Tazaemonbashi_(towards_east)_2023-07-04.jpg |
| osaka2 | Dotonburi River Walk Namba Japan by Don Ramey Logan.jpg | Don Ramey Logan | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Dotonburi_River_Walk_Namba_Japan_by_Don_Ramey_Logan.jpg |
| osaka3 | Osaka - Osaka194.jpg | lumoplank | CC0 | https://commons.wikimedia.org/wiki/File:Osaka_-_Osaka194.jpg |
| patagonia | Patagonia-62 (26027075260).jpg | Ajay Suresh | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Patagonia-62_(26027075260).jpg |
| porto | Rabelos en el río Duero, Vila Nova de Gaia, Portugal, 2012-05-09, DD 1 | Diego Delso | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Rabelos_en_el_r%C3%ADo_Duero,_Vila_Nova_de_Gaia,_Portugal,_2012-05-09,_DD_14.JPG |
| rome | Pantheon (Rome) - Right side and front.jpg | NikonZ7II | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Pantheon_(Rome)_-_Right_side_and_front.jpg |
| rome2 | AlleyInTrastevereRome.jpg | Tino Warinowski (Chino at en.wikipedia) | Public domain | https://commons.wikimedia.org/wiki/File:AlleyInTrastevereRome.jpg |
| seoul | Bukchon Hanok Village 01.jpg | Bgag | CC0 | https://commons.wikimedia.org/wiki/File:Bukchon_Hanok_Village_01.jpg |
| seville | 9. Mai 1929, an diesem Tag wurde die Iberoamerikanische Ausstellung in | Holger Uwe Schmitt | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:9._Mai_1929,_an_diesem_Tag_wurde_die_Iberoamerikanische_Ausstellung_in_Sevilla_er%C3%B6ffnet._02.jpg |
| sintra | Palacio Nacional da Pena, Sintra, Portugal, 2019-05-25, DD 153-155 HDR | Diego Delso | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Palacio_Nacional_da_Pena,_Sintra,_Portugal,_2019-05-25,_DD_153-155_HDR.jpg |
| tbilisi | Vista de Tiflis, Georgia, 2016-09-29, DD 46.jpg | Diego Delso | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Vista_de_Tiflis,_Georgia,_2016-09-29,_DD_46.jpg |
| tokyo | Tokyo Shibuya Scramble Crossing 2018-10-09.jpg | Benh LIEU SONG (Flickr) | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Tokyo_Shibuya_Scramble_Crossing_2018-10-09.jpg |
| tokyo2 | Tokyo 東京 (51335433586).jpg | Melvin Loi | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Tokyo_%E6%9D%B1%E4%BA%AC_(51335433586).jpg |
| tokyo3 | Shibuya scramble square sky view of crossing wide (48994670573).jpg | Real Estate Japan | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Shibuya_scramble_square_sky_view_of_crossing_wide_(48994670573).jpg |
| ven_accademia | Accademia (Venice).jpg | Didier Descouens | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Accademia_(Venice).jpg |
| ven_acquaalta | Libreria Acqua Alta (50444145956).jpg | Kent Wang | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Libreria_Acqua_Alta_(50444145956).jpg |
| ven_bovolo | Scala Contarini del Bovolo (Venice).jpg | Didier Descouens | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Scala_Contarini_del_Bovolo_(Venice).jpg |
| ven_burano | Rio Pontinello in Burano.jpg | Marco Ober | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Rio_Pontinello_in_Burano.jpg |
| ven_canal | Shady canal in Venice.jpg | Trish Hartmann | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Shady_canal_in_Venice.jpg |
| ven_cicchetti | Cicchetti Venezia (3).jpg | Benreis | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Cicchetti_Venezia_(3).jpg |
| ven_dogana | Dogana da mar, Venice 006.jpg | Moonik | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Dogana_da_mar,_Venice_006.jpg |
| ven_grandcanal | Canal Grande Chiesa della Salute e Dogana dal ponte dell Accademia.jpg | Wolfgang Moroder | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Canal_Grande_Chiesa_della_Salute_e_Dogana_dal_ponte_dell_Accademia.jpg |
| ven_market | Ponte di Rialto Venice 1.jpg | kallerna | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Ponte_di_Rialto_Venice_1.jpg |
| ven_rialto_night | Ponte di Rialto facciata ovest di sera.jpg | Wolfgang Moroder | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Ponte_di_Rialto_facciata_ovest_di_sera.jpg |
| ven_sangiorgio | Basilica di San Giorgio Maggiore a Venezia.jpg | Wolfgang Moroder | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Basilica_di_San_Giorgio_Maggiore_a_Venezia.jpg |
| ven_squero | Venice Gondola Grand Canal.jpg | Saffron Blaze | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Venice_Gondola_Grand_Canal.jpg |
| ven_station | Venezia Santa Lucia railway station seen across the Grand Canal at nig | Paul Colin Hennig | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Venezia_Santa_Lucia_railway_station_seen_across_the_Grand_Canal_at_night_(2023).jpg |
| ven_vaporetto | ACTV 31 at Fondaco dei Tedeschi.jpg | Abxbay | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:ACTV_31_at_Fondaco_dei_Tedeschi.jpg |
| ven_yard | Squero di San Trovaso (Venice)-2025-msu-6341-.jpg | Matthias Süßen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Squero_di_San_Trovaso_(Venice)-2025-msu-6341-.jpg |
| ven_zattere | Palazzo Cosulich Zattere Venezia notte.jpg | Wolfgang Moroder | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Palazzo_Cosulich_Zattere_Venezia_notte.jpg |
