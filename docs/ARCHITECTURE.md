# Architecture

Plain JavaScript with no bundler and no framework. `index.html` is the front page and does not load the game. `play.html` is the game and loads the scripts in order. `play.html#room=CODE` joins a friend's room and `play.html#friends` opens a new one. `index.html#room=CODE` leads to the first of them. Each file adds what it makes to one global object, `G`. `js/main.js` loads three.js from a CDN and sets `G.THREE`.

Game logic does not touch the page or three.js, so it also runs in Node. That is how most tests work. Drawing code is kept in separate functions or files.

## Conventions

- SI units: metres, seconds, kilograms, radians.
- `x` is east, `y` is up, `z` is south. Yaw 0 faces north (`-z`), and positive yaw turns left.
- The map is a square of 1536 x 1536 height samples, 2 m apart, centred on `0, 0`. You can drive where `|x|` and `|z|` are under 1480.
- Randomness in game logic comes from `G.rng(seed)`, so runs repeat.
- The game may run in a sandboxed frame: no `alert`, and `localStorage` only inside `try`.

## Files in `js/`

| File | What it does |
|---|---|
| `main.js` | Owns the loop: loads a world, steps physics, draws, passes results to the menus |
| `pace.js` | Keeps the picture smooth: how many dots are drawn, less work on a busy computer, everything made ready behind the loading screen |
| `util.js` | Seeded random numbers and small helpers |
| `worlds.js` | Settings and sources for each world. Reads heights and returns ground, slope, surface and rocks |
| `alps.js` | The snow mountain: world numbers, events, houses and nets (runs in Node), then its drawing: snow and ice shader, trees, lift, snowfall. A place brings its own parts as properties of its world object: `look`, `plant`, `finish`, `shade`, `draw`, `words`, `badge`, `picture`, `races` |
| `circuit.js` | The asphalt circuit: layout, road height, surfaces and walls from formulas (no files, runs in Node), then the drawing of road, stands, pits, boards and trees, and the corner guidance |
| `weather.js` | Which weather a race gets, how it changes and what water does to grip. Pure, runs in Node. `G.forceWeather('rain')` or `play.html?weather=rain` forces one |
| `weatherview.js` | How the weather looks: numbers and shader pieces shared by all tracks, rain, splashes and spray. Made while loading, moved on the graphics chip |
| `terrain.js` | Draws the ground, sky, rocks and shrubs |
| `ground.js` | Quad and buggy physics, and the common vehicle interface |
| `formula.js` | Single-seater physics, its driving help, slipstream and computer driver |
| `rivals.js` | How the computer rivals of the single-seater think: character, attack, defence, mistakes, pace. Measure with `node tools/rivals.cjs` |
| `crash.js` | Collisions between vehicles and with walls, damage per part, words for hits. Load after `ground.js` |
| `models.js`, `fx.js` | Vehicle models. Dust, bursts and tyre tracks |
| `events.js`, `race.js` | The list of races. Timing, medals, rivals and saved career |
| `net.js` | Racing friends online. See [ONLINE.md](ONLINE.md) |
| `course.js` | Draws the gates |
| `ui.js` | Menus, on-screen information and input |
| `audio.js`, `soundbank.js`, `soundclips.js` | Sound made in code, and a few recordings |
| `harbour.js` | The night street circuit: layout, walls and events (runs in Node), then its drawing |
| `castelmira.js` | The harbour and hill town in the sun: layout, walls and events (runs in Node), then its drawing. `C.setAir` changes sun, sky, haze and a wet road; `air` on the world holds the fair-weather numbers. During a race the weather calls `W.sky(o)` instead, which mixes towards the grey day in `look.air`, `look.fog` and `look.grey` |
| `racing.js` | What a single-seater race adds: qualifying, start lights, pit stops, tyres, penalties |
| `cameras.js` | Cameras |

## How a frame works

1. `main.js` adds the time since the last frame to a counter.
2. It takes as many 1/120 s physics steps as fit.
3. It draws every car where it is at this exact moment: the newest step plus the part of a step that has passed since (`G.ahead`). Motion is smooth on any screen and nothing is shown late.

Races step every vehicle, then `race.js`.

## Keeping it smooth

A picture has 16 ms. Aim for 10 ms on the graphics chip and 5 ms of script on a new laptop, so that a busy or older one still keeps up.

- **Nothing new while driving.** Build every mesh, texture and material when the world loads and leave it in the scene, hidden if need be. `G.warm` draws all hidden things once behind the loading screen. Anything made later stops the picture for 20 to 200 ms. A light, a shadow or a `define` that is switched during a race makes three.js build all shaders again; change a uniform instead.
- **Budget for a world:** under 1.2 million triangles and 350 draw calls a picture, mirror pictures included, with six cars. Merge things that stand still by material, in blocks of 200 to 400 m.
- **Draw order:** what hides others first (`renderOrder` 0), costly ground and road at 6 to 8, the sky at 9. A world with its own sky sets `userData.sky` on it. Rain, snow and dust are one `Points` or one instanced mesh, never layers over the whole screen.
- **Size:** `pace.js` alone decides it. Read `G.dots`, not the size of the canvas, and never call `setPixelRatio`.
- **In code that runs every picture:** no new arrays, vectors or closures, no `getComputedStyle` (use `G.inks()`), no canvas drawing that could be done once. Work over 1 ms is cut into slices, as the grass in `fine.js` is.
- `G.thrift` is 1 or 2 when the script is too slow. Drawing may then do less. Game logic must never read it.

## Saved progress

Kept in the browser's `localStorage` under names that start with `fastracing.`: `fastracing.v1` holds the results, `fastracing.settings` the settings and `fastracing.ghost.` plus the event the best laps. Keep old saves working if you change a format.

## Adding things

**A race.** Add an entry to `js/events.js`. The top of that file explains the fields. Then run `node tests/race.test.cjs`. By default it reads the last commit, so commit first or use `RACE_LIVE=1 node tests/race.test.cjs`. `tests/race.search.cjs` helps to find routes and `tests/race.medals.cjs` helps to set medal times.

**A track.** The smallest example is `js/alps.js`: one file with the settings, the events and the drawing. Add its id to `IDS` in `js/ui.js`, a picture `data/<id>/menu.jpg`, and a script line in `play.html`. A track can bring its own weathers: `weathers` in its world object, with the fields described at `LIST` in `js/weather.js`; one entry must have `standard: true`. `roof(s)` gives 1 where no rain reaches the road `s` metres after the line. Ground shaders of a track call `wetRoad()` and `wOver()` from `js/weatherview.js` and take `G.WeatherView.U` into their uniforms. Measured ground needs `height.png` and `height-far.png` in `data/<id>/`. Heights are stored in the PNG's colour channels; see the reader in `js/worlds.js`. Then run `node tests/worlds.test.cjs`.

## Tests

| Command | What it covers |
|---|---|
| `npm test` | Game logic in Node: tracks, cars, races, rivals, crashes, online play, sound |
| `node tests/net.browser.cjs shots/net` | Three browsers race each other through the real connection service |
| `npm run verify` | Independent physics checks. It reads files from the last commit |
| `node tests/hands.cjs` | Real key presses and touch in Chrome |
| `node tests/play.cjs shots/p earth-buggy` | Plays races in Chrome with the autopilot |
| `node tests/ui.test.cjs` | Menus and on-screen information |

Browser tests start Chrome with Mac graphics settings (`--use-angle=metal`). On Windows or Linux, remove that flag.
