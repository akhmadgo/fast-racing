# Realism: physics and accuracy

All physics uses SI units and a fixed step of 1/120 s, whatever the frame rate. Frames longer than 100 ms slow the game down.

## What is simulated

- **Single-seater** (`js/formula.js`): four slick tyres that lose grip per newton as the load grows, temperature and wear, downforce and drag that grow with the square of speed, eight gears, and a 120 kW electric boost. Reached in tests: 0 to 100 km/h in 2.6 s (published about 2.6 s), 333 km/h (about 330), 5.7 g of braking (5.2 to 5.8 g), 1.9 g of cornering at 54 km/h and 5.0 g at 302 km/h (4 to 6.5 g). Downforce and drag areas are estimates chosen to match those figures. Tyres wear 2.5 times as fast as in a real race. The driving help moves only the controls and never adds grip.
- **Quad and buggy** (`js/ground.js`): a rigid body with suspension, four tyres, motor torque and power limits, a leaning rider, and soft ground that adds drag and takes away grip.
- **Snow and ice** (`js/alps.js`): grip on packed snow and on ice comes from published tests with studded tyres. Deep snow is an estimate.
- **Crashes** (`js/crash.js`): damage depends on the speed of the hit and on the part that was hit.

## How it was checked

`verify/` holds a separate set of checks written without reusing the game's own tests. It covers the quad and the buggy on desert ground, the desert heights and the game clock. All of its 172 rows pass. A pass means the result is inside a tolerance, and some tolerances are wide. `npm run verify` prints every row with its expected value and its error.

The single-seater is compared with published figures in `tests/formula.test.cjs`.

## Where it is weak

- **Soft sand:** drag is 31 to 35% lower and quad grip 23% higher than a reference soil model. That model is uncertain by 25 to 50%.
- **Buggy, 0 to 50 mph:** 4.7 s, against 5.3 s in one published road test.
- **Tyre grip, drag and softness** are estimates on every track.
- **Not simulated:** the gyroscopic effect of spinning wheels.

## What is invented

Fallowmere, Port Velane and Castelmira do not exist and copy no real track. The drivers, the companies on the boards and all event names are invented. The desert and the mountain use measured heights, and the courses on them are ours.
