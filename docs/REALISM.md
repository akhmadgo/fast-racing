# Realism: physics and accuracy

All physics uses SI units and a fixed step of 1/120 s, whatever the frame rate. Frames longer than 100 ms slow the game down.

## What is simulated

- **Single-seater** (`js/formula.js`): four slick tyres that lose grip per newton as the load grows, temperature and wear, downforce and drag that grow with the square of speed, eight gears, and a 120 kW electric boost. Reached in tests: 0 to 100 km/h in 2.6 s (published about 2.6 s), 333 km/h (about 330), 5.7 g of braking (5.2 to 5.8 g), 1.9 g of cornering at 54 km/h and 5.0 g at 302 km/h (4 to 6.5 g). Downforce and drag areas are estimates chosen to match those figures. Tyres wear 2.5 times as fast as in a real race. The driving help moves only the controls and never adds grip.
- **Rain** (`js/weather.js`): water on the road grows and drains second by second, less on the racing line than beside it, and grip follows from the water, the tyre and the speed. See "Rain and grip" below.
- **Quad and buggy** (`js/ground.js`): a rigid body with suspension, four tyres, motor torque and power limits, a leaning rider, and soft ground that adds drag and takes away grip.
- **Snow and ice** (`js/alps.js`): grip on packed snow and on ice comes from published tests with studded tyres. Deep snow is an estimate.
- **Crashes** (`js/crash.js`): damage depends on the speed of the hit and on the part that was hit.

## How it was checked

`verify/` holds a separate set of checks written without reusing the game's own tests. It covers the quad and the buggy on desert ground, the desert heights and the game clock. All of its 172 rows pass. A pass means the result is inside a tolerance, and some tolerances are wide. `npm run verify` prints every row with its expected value and its error.

The single-seater is compared with published figures in `tests/formula.test.cjs`.

## Rain and grip

Published values that set the numbers:

- A race in full rain is about 18% slower: the best qualifying laps at Spa were 1:41.3 in the dry (2020) and 1:59.8 in the rain (2021).
- Slicks give up against a tyre with grooves when laps become 10 to 12% slower. A full wet tyre moves about 85 litres of water a second at 300 km/h ([Pirelli](https://www.pirelli.com/global/en-ww/race/when-it-s-time-to-change-from-slick-to-wet-tyres-in-formula-1), [Autosport](https://www.autosport.com/f1/news/everything-pirelli-wants-to-change-about-f1s-wet-tyre-that-nobody-uses/10735573/)).
- Water depth hardly matters below about 50 km/h and matters a lot at high speed. The speed at which a tyre floats comes from its pressure ([NASA TN D-2056](https://ntrs.nasa.gov/citations/19640000612)).

Measured in the game with the computer driver at Fallowmere: 78 s dry, 93 s in full rain on wet tyres (+19%), 122 s in full rain on slicks. With 20% of the water slicks and wet tyres are about equal; above that the wet tyre wins.

Estimates: one kind of wet tyre stands for the two real ones; a slick floats from about 145 km/h and a wet tyre from about 260 km/h, on purpose with only a mild loss of grip (at most 16% and 10%); a dry road is soaked after about 45 s of full rain, the racing line dries about three times as fast as the rest; puddles lie at fixed places that we chose. Spray hides what is ahead and has no effect on the engine or on the slipstream. Mist, clouds and blowing sand change the view only. Fresh snow takes away 7% of the grip.

Time trials are always driven in the standard weather of the track, so that times can be compared.

## Where it is weak

- **Soft sand:** drag is 31 to 35% lower and quad grip 23% higher than a reference soil model. That model is uncertain by 25 to 50%.
- **Buggy, 0 to 50 mph:** 4.7 s, against 5.3 s in one published road test.
- **Tyre grip, drag and softness** are estimates on every track.
- **Not simulated:** the gyroscopic effect of spinning wheels.

## What is invented

Fallowmere, Port Velane and Castelmira do not exist and copy no real track. The drivers, the companies on the boards and all event names are invented. The desert and the mountain use measured heights, and the courses on them are ours.
