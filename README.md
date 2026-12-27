<h1 align="center"><a href="https://akhmadgo.github.io/fast-racing/"><img src="docs/banner.jpg" width="1280" alt="Fast Racing. An orange single-seater at speed on an asphalt circuit"></a></h1>

[![Watch the trailer, 59 seconds](docs/trailer.jpg)](https://akhmadgo.github.io/fast-racing/data/site/trailer.mp4)

A free car racing game that runs in the browser. Drive a single-seater against five rivals who each race in their own way, or race your friends with a link.

**[Play now](https://akhmadgo.github.io/fast-racing/)**. Nothing to install. Best in Chrome on a computer.

## The tracks

Every picture is taken in the game.

| Fallowmere | Port Velane |
|---|---|
| ![An orange single-seater in a bend at Fallowmere](data/site/circuit.webp) | ![A red and a blue single-seater side by side at night in Port Velane](data/site/harbour.webp) |
| A 5 km circuit in green hills. Two-lap race, one-lap time trial, and a buggy race. | 3 km of harbour streets at night, between walls and through a tunnel. Two-lap race and time trial. |

| Castelmira | |
|---|---|
| ![Single-seaters beside moored yachts in Castelmira](data/site/castelmira.webp) | |
| 3.4 km in the sun: along a harbour full of yachts, up through narrow streets to a palace, and a fast fall back to the sea. Two-lap race and time trial. | |

| Snow mountain | Glamis dunes |
|---|---|
| ![A blue buggy on a packed snow track below the Matterhorn](data/site/alps.webp) | ![Two buggies between sand dunes](data/site/earth.webp) |
| Packed snow and ice above Zermatt, on measured heights. A buggy race down the mountain, a quad bike race over a frozen lake, and a timed run with jumps. | Real desert dunes in California, on measured heights. A buggy race and a time trial. |

The single-seater races have start lights, qualifying, slipstream, boost, tyre wear, pit stops, penalties and damage. The snow and the desert also have free driving without a clock.

## The weather

The game picks the weather, and it is seldom the same twice. The start card tells you what to expect.

| | |
|---|---|
| Fallowmere | Sun, clouds, rain, rain that starts during the race, or a wet road that dries |
| Port Velane | A damp night, heavy rain, a clear dry night, or mist |
| Castelmira | Evening sun, clouds, rain, or rain that starts during the race |
| Snow mountain | Clear and cold, snowfall, or low cloud |
| Glamis dunes | Sun, late sun with long shadows, or blowing sand |

Rain changes the race: longer braking, spray behind every car, puddles, and a racing line that dries first. Wet tyres are the third choice at a pit stop, and your rivals change tyres too. A first race is always dry, and time trials always have the same weather, so times stay comparable. With friends, everybody has the same weather.

## The rivals

| | |
|---|---|
| **Mira** | Late on the brakes, and dives to the inside when you brake early |
| **Kesi** | Smooth and patient. Waits for a mistake and leaves the corner faster |
| **Nadia** | The fastest in quick bends. Makes mistakes with somebody right behind her |
| **Rafa** | Covers the inside every time. The way past is round the outside |
| **Ilya** | Careful. Leaves room and passes only when it is easy |

They drive the same car as you, with the same physics. With help on Normal they suit their pace to yours: they measure how fast you drive and brake earlier or later. With None they are at their fastest.

## Controls

| Key | |
|---|---|
| `W` `S` | Go, brake |
| `A` `D` | Steer |
| `Shift` | Boost, for the straights (single-seater) |
| `B` / `T` | Ask for a pit stop / choose tyres (single-seater) |
| `Space` | Handbrake (buggy and quad bike) |
| `Q` `E` | Lean (buggy and quad bike) |
| `R` | Get going again after a crash |
| `C` | Change the camera |
| `N` / `H` | Sound / key hints |
| `Esc` | Pause |

The arrow keys also drive, and the gears change by themselves. A coloured line on the road shows the way and where to brake. **Settings** has less help, or none. There are touch buttons on phones.

## Race your friends

1. Choose **Race friends**, type your name and press **Make a room**.
2. Press **Copy link** and send it. Up to five friends can open it and join. Nobody needs an account.
3. Pick the race, the laps and the number of computer drivers, then press **Start**.

The computers in a room connect directly to each other, so the people in it can see your internet address. Only race with people you know. Some work and school networks block these connections. [docs/ONLINE.md](docs/ONLINE.md) explains how it works.

## Play it on your computer

You need [Node.js](https://nodejs.org) 20 or newer and a browser with WebGL 2. The first load needs the internet, because three.js and the font come from a CDN.

```sh
git clone https://github.com/akhmadgo/fast-racing.git
cd fast-racing
npm start
```

Open http://127.0.0.1:8080. There is no build step. Opening `index.html` as a file does not work, because browsers block the terrain files.

## Working on the code

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the parts fit together, and how to add a race or a track.
- [docs/REALISM.md](docs/REALISM.md): the physics, how it was checked and where it is weak.
- [CREDITS.md](CREDITS.md): terrain data, recordings, photographs and libraries.

```sh
npm install           # only needed for tests
npm test              # game logic, no browser
npm run verify        # physics against published numbers (needs the git checkout)
npm run test:browser  # menus, controls and two races in Chrome
npm run shots         # retake the pictures from the game
```

## Known problems

- Tested in Chrome on a Mac. Safari, Firefox and real phones are untested.
- Racing friends has been tested with several browsers on one computer, not yet between two homes.
- Race difficulty was set with computer drivers, not people.
- Holding the brake while sliding sideways may put the buggy or the quad bike in reverse. This was found by reading the code.

## Licence

The code is under the [MIT licence](LICENSE). Terrain data and other material are listed in [CREDITS.md](CREDITS.md). The game was built with Claude Code.

Drones and planets? Play [Planet Explorers](https://akhmadgo.github.io/planet-explorers/).
