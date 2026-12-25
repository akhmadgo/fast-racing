// Places: farms, habitats, ships and lonely posts. First half is pure (runs in Node): where walls, floors, doors and spots are.
// Second half builds the pictures from the same parts list, so what you see is what you bump into.
{ globalThis.G ??= {};
const { abs, min, max, hypot, cos, sin, PI, round, floor: fl, sqrt } = Math;
const M = (text, url) => ({ text, label: 'measured', url }), P = text => ({ text, label: 'plausible' }), F = text => ({ text, label: 'fiction' });
const U = {
  mars: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html', moon: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html',
  rad: 'https://www.scientificamerican.com/article/radiation-on-mars-managea/', crops: 'https://www.frontiersin.org/articles/10.3389/fspas.2021.734343/full',
  sab: 'https://ntrs.nasa.gov/api/citations/20190025283/downloads/20190025283.pdf', fuel: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9118664',
  fsp: 'https://www.nasa.gov/centers-and-facilities/glenn/nasas-fission-surface-power-project-energizes-lunar-exploration', soil: 'https://www.esa.int/ESA_Multimedia/Images/2019/10/Oxygen_and_metal_from_lunar_regolith',
  huy: 'https://sci.esa.int/web/cassini-huygens/-/55210-fulchignoni-et-al-2005', titan: 'https://science.nasa.gov/saturn/moons/titan/facts/',
  prox: 'https://arxiv.org/abs/2005.12114', star: 'https://arxiv.org/abs/1609.03449',
};

// ---------- where things are: x, z, yaw found by tests/places.find.cjs on the height data ----------
const S = (id, name, kind, x, z, yaw, r, blurb, facts) => ({ id, name, x, z, r, yaw, kind, blurb, facts });
G.SITES = {
  earth: [
    S('earth-camp', 'Dry Creek camp', 'habitat', 196, 420, 4.712, 42, 'A training camp between desert dunes. Crews practise here in a copy of the habitat they will live in.', [
      M('Gravity here is 9.8 m/s². On Mars it is 3.73 m/s², so a crate that weighs 100 N here weighs 38 N there.', U.mars),
      M('Air pressure on Mars is about 6.4 millibars. Here at the camp it is close to 1,000.', U.mars),
      P('Practising in a sealed habitat finds broken seals and bad habits while help is still an hour away.'),
      F('The camp and its crew are invented. No such camp stands at this spot.')]),
    S('earth-mast', 'Camp radio mast', 'relay', 220, 822, 2.618, 16, 'A steel mast that carries the camp radio over the hills.', [
      P('From the top of a 30 m mast the horizon is about 20 km away. From eye level it is about 5 km.'),
      P('Three sets of steel cables hold the mast up. The mast itself only carries weight.'), F('The mast is invented.')]),
    S('earth-rover', 'Stranded rover', 'wreck', -214, -74, 2.618, 14, 'A practice rover sunk to one axle in soft sand, on the way back to camp.', [
      P('A spinning wheel digs itself in. Letting air out, or clearing sand by hand, spreads the load again.'),
      P('A cold battery gives less energy, so rovers warm the pack before they drive.'), F('The rover and its breakdown are invented.')]),
    S('earth-ship', 'Hardpan launch site', 'lander', 374, 794, 0, 70, 'A launch pad, a fuel store and a 50 m ship. Every journey starts here.', [
      P('Methane and oxygen are kept as liquids. Oxygen boils at about -183 °C and methane at about -161 °C, so the tanks are insulated.'),
      P('Water is sprayed under the engines at launch. It soaks up sound that would shake the ship.'),
      M('Sunlight above the air is 1,361 W per square metre here and 586 on Mars.', U.mars), F('The ship and the launch site are our own design.')]),
  ],
  moon: [
    S('moon-base', 'Quiet Valley base', 'habitat', 294, -280, 0, 42, 'Rooms under two metres of soil, in the valley of Taurus-Littrow.', [
      M('At the equator the ground swings between about 95 K and 390 K. Soil over the roof smooths that out.', U.moon),
      M('One day here, from noon to noon, lasts 29.5 Earth days.', U.moon),
      P('Two metres of soil also stops most of the radiation from the Sun and small meteorites.'), F('The base is invented.')]),
    S('moon-crate', 'Buried cargo', 'dig', 220, -200, 4.189, 22, 'A cargo drop that a digging robot has been covering with soil.', [
      P('With no air there is no wind, so tracks and piles stay as they are until something hits them.'),
      M('Gravity is 1.62 m/s². A 60 kg crate weighs as much as 10 kg does on Earth.', U.moon), F('The robot and the cargo are invented.')]),
    S('moon-plant', 'Soil oxygen plant', 'plant', 248, 276, 5.76, 30, 'Soil goes in at the hopper. Oxygen and metal come out.', [
      M('Moon soil is 40 to 45 percent oxygen by weight, locked in minerals.', U.soil),
      M('A 2019 test freed almost all of the oxygen from artificial moon soil in molten salt at 950 °C.', U.soil),
      P('The plant works through the two-week day, when there is sunlight for power, and rests at night.'), F('This plant is our own design. None has been built on the Moon.')]),
    S('moon-digs', 'Sampling ground', 'dig', 430, 304, 1.047, 70, 'Three flagged places where crews push core tubes into the soil.', [
      P('Dark ground here is old lava and small glass beads. Pale ground came down from the hills.'),
      P('A core tube keeps the layers in order, so the oldest soil stays at the bottom.'), F('The flags and the sample plan are invented. No ice is known in this valley.')]),
    S('moon-track', 'Mass driver test track', 'track', -382, -130, 3, 100, 'A short track that throws cargo with magnets instead of fuel.', [
      M('A load must leave at 2.38 km/s to escape the Moon.', U.moon),
      P('At 100 times Earth gravity, a full track would need about 2.9 km. This test track is 160 m and reaches about 560 m/s at that rate.'),
      P('It works because there is no air to slow the load. On Earth it would burn up near the ground.'), F('The track is invented.')]),
    S('moon-ship', 'Valley landing pad', 'lander', 360, -424, 1.571, 60, 'A pad of baked soil that stops the engines from blasting stones at the base.', [
      M('The Moon has almost no air: about 3 × 10⁻¹⁵ bar at night. Nothing slows dust thrown by an engine.', U.moon),
      P('A pad and a safe distance matter more here than on Earth, because grains fly straight and far.'), F('The ship and the pad are our own design.')]),
  ],
  mars: [
    S('mars-base', 'Lee Wall base', 'habitat', -280, 364, 3.665, 42, 'Living rooms and stores under a bank of packed soil.', [
      M('A rover measured about 0.64 millisieverts of radiation a day on the surface.', U.rad),
      M('The average temperature is about -59 °C.', U.mars),
      P('A metre or two of soil over the roof cuts the radiation inside by a large part, and costs nothing to bring.'), F('The base is invented.')]),
    S('mars-solar', 'Power field', 'power', -242, 542, 5.76, 125, 'Rows of solar panels, and a small reactor behind a soil bank.', [
      M('Sunlight here is 586 W per square metre, 43 percent of what reaches Earth.', U.mars),
      M('NASA asked for a reactor that gives 40 kW, weighs under six tonnes and lasts ten years.', U.fsp),
      P('The reactor stands more than 100 m from any place where people stay long. Distance and a soil bank do the shielding.'),
      P('Dust settles on the panels and cuts their output, so a robot wipes them.'), F('This power field is invented.')]),
    S('mars-farm', 'Long Furrow farm', 'farm', -60, 584, 1.571, 48, 'Three pressurised greenhouses that feed the base.', [
      M('It takes about 40 to 50 m² of crops to feed one person, and that much also makes all the oxygen they breathe.', U.crops),
      P('The beds here cover about 300 m², enough to feed six people if nothing fails.'),
      P('Plants use red and blue light best. The lamps mix both with some white, so leaves still look green to a person checking them.'),
      M('The air outside is 95 percent carbon dioxide at about 6.4 millibars. Plants can use the gas, but not at that pressure.', U.mars),
      P('Soil banks hold the walls down. Air at half of Earth pressure pushes out with about five tonnes on each square metre.'), F('The farm is invented.')]),
    S('mars-ship', 'Kiln landing', 'lander', 528, -18, 3.665, 75, 'A 50 m methane ship, and the plant that makes its fuel from air and ice.', [
      M('The Sabatier reaction turns carbon dioxide and hydrogen into methane and water: CO₂ + 4H₂ → CH₄ + 2H₂O.', U.sab),
      M('One NASA goal is 7 tonnes of methane and 22 tonnes of oxygen made in 16 months, enough to leave Mars in a small ship.', U.fuel),
      P('Splitting water with electricity gives the hydrogen, and the oxygen to burn the methane with.'), P('A ship this size needs far more fuel than that goal, so its plant would run for years or need many more reactors.'),
      F('The ship and the plant are our own design.')]),
    S('mars-probe', 'Silent probe', 'wreck', 164, 234, 1.571, 10, 'A small lander from an earlier age. It has not answered in decades.', [
      P('Dust on the panels ends most solar landers. Less light means a colder battery, and one night it does not wake.'),
      M('Sunlight at Mars is 586 W per square metre before the dust takes its share.', U.mars), F('This probe is invented. It is not a copy of a real one.')]),
  ],
  titan: [
    S('titan-base', 'Ember station', 'habitat', -98, 28, 5.236, 44, 'A warm station on legs, so that it does not melt the ice it stands on.', [
      M('The surface was measured at 93.65 K, about -179 °C, and 1,467 hPa. That is about 1.45 times the pressure at sea level on Earth.', U.huy),
      P('The air presses harder than on Earth, so people outside need warmth and oxygen, not a pressure suit.'),
      P('Water ice is the bedrock. If heat leaked down, the legs would sink.'), M('Sunlight is about 100 times fainter than at Earth.', U.titan), F('The station is invented.')]),
    S('titan-lamp', 'Dune lamp', 'relay', 206, 332, 1.571, 24, 'A tall lamp and a small hut where the dunes are measured.', [
      M('Sunlight here is about 100 times fainter than at Earth, and haze hides the sky.', U.titan),
      P('The dunes are grains of carbon compounds that fell out of the haze. The lamp guides walkers home over them.'), F('The lamp and its keeper are invented.')]),
    S('titan-wreck', 'Lost drone', 'wreck', 346, 276, 0.524, 12, 'A cargo drone that came down beside a dry channel.', [
      P('Thick air and weak gravity make flight easy here. Cold is the harder problem: grease sets hard and batteries stop.'),
      P('Channels like this were cut by liquid methane.'), F('The drone and this piece of ground are invented.')]),
    S('titan-ship', 'Haze landing', 'lander', -74, 192, 1.571, 60, 'The ship stands on wide feet over cold ground.', [
      M('The air is mostly nitrogen, and there are lakes of liquid methane near the poles.', U.titan),
      P('Methane does not burn here, because there is no free oxygen. The ship must bring or make its own.'), F('The ship is our own design.')]),
  ],
  proxima: [
    S('proxima-ship', 'First camp', 'lander', 0, 0, 0, 60, 'One ship, one shelter and one radio. The nearest other people are four light years away.', [
      M('The planet goes round its star every 11.2 days and has at least about 1.2 times the mass of Earth.', U.prox),
      M('The star is a red dwarf at about 3,050 K, with about a thousandth of the light of the Sun.', U.star),
      F('Nobody has seen the surface. The ground, the sky and the camp are invented.')]),
    S('proxima-relay', 'Far relay', 'relay', 240, -180, 0, 16, 'A mast that listens towards home.', [
      P('A radio message takes more than four years to reach the Sun, and as long for the answer.'), F('The relay is invented.')]),
    S('proxima-ridge', 'Survey post', 'survey', -480, -420, 0, 10, 'A marker left at the farthest point the crew has reached.', [
      P('If the planet always turns one face to its star, the star would never move in the sky from here.'), F('The ground is made by our terrain program. It is not a real place.')]),
  ],
};

// ---------- layouts, in metres from the site centre. ax: the long axis ----------
const vault = (id, x, z, ax, L, W, H, o = {}) => ({ k: 'vault', id, x, z, ax, L, W, H, wall: 1.1, skin: 'hab', ends: [0, 0], side: [], ...o });
const lock = (id, x, z, ax, out, o = {}) => ({ k: 'lock', id, x, z, ax, out, L: 4.4, W: 2.4, H: 2.5, ...o });
const tube = (id, x, z, ax, L, o = {}) => ({ k: 'tube', id, x, z, ax, L, W: 2.4, H: 2.5, ...o });
const pad = (x, z, hw, hl, b = 9) => ({ k: 'pad', x, z, hw, hl, b }), disc = (x, z, R, b = 8, o = {}) => ({ k: 'pad', x, z, R, b, ...o });
const it = (k, x, z, o = {}) => ({ k, x, z, ...o }), spot = (id, x, z, label, action, r = 1.6) => ({ k: 'spot', id, x, z, label, action, r });
const ship = (o = {}) => [disc(0, 0, 13, 9, { hard: 1 }), it('ship', 0, 0, o), spot('hatch', 0, 8.4, 'Cargo lift and hatch', 'Board the ship', 2)];
const L = {
  'earth-camp': [pad(0, -2, 22, 15), vault('hab', -4, -4, 'x', 16, 7, 3.7, { skin: 'tent', ends: [0, 1] }), lock('lock', 6.5, -4, 'x', 1),
    it('radio', -10.4, -4, { yaw: PI / 2 }), it('table', -4, -6.4, { w: 3 }), it('bunks', -8, -1.5, { n: 2, yaw: PI }), it('lockers', 0, -1.2, { yaw: PI, n: 4 }), it('screens', 1.4, -6.9),
    it('canopy', 8, 6, { w: 9, d: 6 }), it('bench', 8, 6, { w: 3 }), it('rack', 13.6, -9, { yaw: -PI / 2 }), disc(-16, 22, 4.5, 6, { hard: 1 }), it('dronepad', -16, 22, { R: 4 }),
    it('tank', -16, 7, { R: 1.5, H: 3 }), it('mastlet', -14.5, -11, { H: 9 }), it('crates', 1, 9, { n: 6 }), it('crates', 18, 9, { n: 4, seed: 4 }), it('solar', -24, -20, { n: 3 }), it('solar', -24, -26, { n: 3 }), it('sign', 13, 1.5, { text: 'DRY CREEK CAMP', yaw: 0 }),
    spot('radio', -8.9, -4, 'Radio desk', 'Use the radio'), spot('bench', 8, 7.6, 'Work bench', 'Use the bench'), spot('rack', 12, -9, 'Suit and tool rack', 'Open the rack'), spot('pad', -16, 27.2, 'Drone pad', 'Prepare the drone', 2)],
  'earth-mast': [disc(0, 0, 5, 5), it('mast', 0, 0, { H: 30 }), it('cabinet', 2.6, 1.8), it('sign', -3.6, 3.4, { text: 'CAMP MAST' }), spot('panel', 2.6, 3.4, 'Mast panel', 'Open the panel')],
  'earth-rover': [it('rover', 0, 0, { yaw: .5, broken: 1 }), it('crates', -4.4, 2.6, { n: 2 }), spot('wheel', 2.9, 1.7, 'Sunken wheel', 'Dig out the wheel'), spot('battery', -.8, -3.6, 'Battery box', 'Change the battery')],
  'earth-ship': [...ship({ tower: 1 }), pad(-44, 8, 13, 9), it('ball', -50, 5, { R: 3.2 }), it('ball', -40, 5, { R: 2.7, c: 0xb9c4c9 }), it('pumps', -45, 13), it('pipe', -30, 8, { L: 20, ax: 'x' }), it('lightmast', 22, 18), it('lightmast', -20, -20), it('lightmast', 22, -20),
    pad(38, 26, 9, 6), it('shed', 38, 26, { w: 12, d: 7, h: 4 }), it('crates', 30, 16, { n: 6, seed: 2 }), it('sign', 9, 20, { text: 'HARDPAN PAD 1' })],
  'moon-base': [pad(0, -4, 22, 16), vault('hab', 0, 0, 'x', 16, 7, 3.7, { skin: 'buried', wall: 2.3, ends: [0, 1], side: [{ t: -3, s: -1 }] }), lock('lock', 10.5, 0, 'x', 1),
    tube('link', -3, -6.5, 'z', 5.4), vault('store', 0, -13, 'x', 16, 7, 3.7, { skin: 'buried', wall: 2.3, side: [{ t: -3, s: 1 }] }),
    it('radio', -6.4, 0, { yaw: PI / 2 }), it('table', 2, 2.4, { w: 3, yaw: PI }), it('bunks', -3.8, 2.5, { n: 2, yaw: PI }), it('screens', 4.6, -2.9), it('lockers', 1.4, -2.9, { n: 3 }),
    it('shelves', 3, -15.6, { n: 5 }), it('crates', 6, -11.6, { n: 4, seed: 3, r: 1.2 }), it('cots', -5.9, -14.6, {}),
    it('mastlet', 16, -12, { H: 9 }), it('sunmast', 27, -22), it('sunmast', 33, -14), it('sunmast', 27, -6), it('rover', 20, 10, { yaw: -.6 }), it('crates', 10, 10, { n: 5 }), it('tank', -14.5, 7, { R: 1.3, H: 3.2 }), it('sign', 14.4, 3.4, { text: 'QUIET VALLEY' }),
    spot('radio', -4.9, 0, 'Radio desk', 'Use the radio'), spot('stores', 3, -13.9, 'Store shelves', 'Open the stores'), spot('shelter', -5.9, -12.4, 'Storm shelter', 'Check the shelter')],
  'moon-crate': [it('cargo', 0, 0), it('heap', -6, -5, { R: 2.4 }), it('heap', 6.5, -6, { R: 1.9 }), it('heap', -8, 4, { R: 1.6 }), it('poles', 0, 14, { n: 6, step: 3.6 }), it('board', 5.5, 5), spot('crate', 0, 3.4, 'Buried crate', 'Open the crate', 1.8), spot('log', 5.5, 6.3, 'Digger log post', 'Read the log')],
  'moon-plant': [pad(0, 0, 15, 10), it('hopper', -10, 0), it('belt', -5.4, 0, { L: 7, ax: 'x' }), it('furnace', .6, 0), it('column', 5.2, -3, { H: 6 }), it('column', 7.6, -3, { H: 5 }), it('pipe', 5, 0, { L: 5, ax: 'x' }), it('ball', 11, 1.5, { R: 1.8 }), it('ball', 11, -5, { R: 1.5, c: 0xb9c4c9 }), it('dishmirror', 0, -16), it('heap', -14, 9, { R: 2.4 }), it('heap', -19, 5, { R: 2 }), it('control', 3.5, 5.6), it('radiator', -3, -7.4), it('sunmast', 18, -14), it('sunmast', -20, -14), it('sign', 9, 8.6, { text: 'OXYGEN PLANT' }),
    spot('hopper', -10, 4, 'Soil hopper', 'Load the hopper', 1.8), spot('panel', 3.5, 7, 'Plant panel', 'Use the panel')],
  'moon-digs': [it('flagpost', 0, -40, { n: 'A' }), it('flagpost', -46, 28, { n: 'B' }), it('flagpost', 42, 34, { n: 'C' }), it('board', 4, 4), it('crates', -3, 3, { n: 2 }), spot('core-a', 0, -38.7, 'Core site A', 'Take a core'), spot('core-b', -46, 29.3, 'Core site B', 'Take a core'), spot('core-c', 42, 35.3, 'Core site C', 'Take a core')],
  'moon-track': [it('driver', 0, 0, { L: 160 }), pad(12, 70, 6, 6, 6), it('control', 12, 70), it('ball', 16, 64, { R: 1.2 }), it('crates', 9, 77, { n: 5 }), it('sunmast', 22, 78), it('sign', 7.5, 60, { text: 'KEEP CLEAR OF TRACK' }), spot('load', 3.2, 79, 'Loading end', 'Look at the loader'), spot('panel', 12, 71.5, 'Track panel', 'Read the last test')],
  'moon-ship': [...ship(), pad(-34, 6, 7, 5), it('ball', -37, 5, { R: 2 }), it('ball', -31, 5, { R: 2, c: 0xb9c4c9 }), it('pumps', -34, 9), it('lightmast', 18, 16), it('lightmast', -18, -16), it('berm', 0, -24, { L: 34, ax: 'x' }), it('crates', 13, 14, { n: 5 })],
  'mars-base': [pad(0, -4, 22, 16), vault('hab', 0, 0, 'x', 16, 7, 3.7, { skin: 'buried', wall: 2.3, ends: [0, 1], side: [{ t: -3, s: -1 }] }), lock('lock', 10.5, 0, 'x', 1),
    tube('link', -3, -6.5, 'z', 5.4), vault('store', 0, -13, 'x', 16, 7, 3.7, { skin: 'buried', wall: 2.3, side: [{ t: -3, s: 1 }] }),
    it('radio', -6.4, 0, { yaw: PI / 2 }), it('table', 2, 2.4, { w: 3, yaw: PI }), it('bunks', -3.8, 2.5, { n: 2, yaw: PI }), it('screens', 4.6, -2.9), it('lockers', 1.4, -2.9, { n: 3 }),
    it('shelves', 3, -15.6, { n: 5 }), it('crates', 6, -11.6, { n: 4, seed: 3, r: 1.2 }), it('lockers', -6, -15.9, { n: 3 }),
    it('mastlet', 16, -13, { H: 10 }), it('tank', -15, 7, { R: 1.6, H: 3.4 }), it('tank', -19, 7, { R: 1.6, H: 3.4 }), it('rover', 19, 11, { yaw: -.5, broken: 1 }), it('crates', 9, 11, { n: 6 }), it('sign', 14.6, 3.4, { text: 'LEE WALL BASE' }), it('poles', 24, 0, { n: 5, step: 4, ax: 'x' }),
    spot('radio', -4.9, 0, 'Radio desk', 'Use the radio'), spot('stores', 3, -13.9, 'Store shelves', 'Open the stores')],
  'mars-solar': [...[-1, 0, 1].map(i => it('solar', 0, i * 11, { n: 6 })), ...[-1, 0, 1].map(i => it('solar', 26, i * 11, { n: 4 })), it('breakerbox', -15.5, 17), it('reactor', 0, -108), it('berm', 0, -98, { L: 22, ax: 'x' }), it('sign', -4, -88, { text: 'REACTOR: KEEP OUT', yaw: 0 }), it('poles', -15.5, 24, { n: 4, step: 4 }),
    ...[1, 0, -1].map((i, n) => spot('row-' + (n + 1), -14.6, i * 11 + .4, 'Solar row ' + (n + 1), 'Inspect the row', 1.8)), spot('breaker', -15.5, 18.6, 'Breaker box', 'Use the breaker')],
  'mars-farm': [pad(0, 3, 24, 24), ...[-1, 0, 1].map(i => vault('green' + 'abc'[i + 1], i * 13, 0, 'z', 26, 7.2, 4.3, { skin: 'green', ends: [0, 1] })), ...[-1, 0, 1].map(i => it('beds', i * 13, 0, { L: 23, crop: i + 1 })),
    vault('hall', 0, 15.2, 'x', 34, 3.6, 3, { skin: 'hab', wall: 2.3, side: [{ t: -13, s: -1 }, { t: 0, s: -1 }, { t: 13, s: -1 }, { t: 0, s: 1 }] }), lock('lock', 0, 19.6, 'z', 1),
    it('gauge', 4.6, 16.75, { yaw: PI }), it('doorpanel', 2.2, 16.75, { yaw: PI }), it('patchkit', -5, 16.75, { yaw: PI }), it('tray', -9, 16.5, { yaw: PI }),
    it('tank', -21.5, 3, { R: 1.7, H: 4 }), it('tank', -21.5, 7.6, { R: 1.7, H: 4 }), it('tank', -21.5, -1.6, { R: 1.7, H: 4 }), it('airplant', 20.6, 16), it('crates', 8, 23.5, { n: 5 }), it('sign', 4, 22.2, { text: 'LONG FURROW FARM' }), it('mastlet', 21.5, 22, { H: 7 }), it('poles', 0, 29, { n: 5, step: 4 }),
    spot('door-panel', 2.2, 15.4, 'Lock door panel', 'Use the door panel', 1.2), spot('gauge', 4.6, 15.4, 'Pressure gauge', 'Read the gauge', 1.2), spot('patch', -5, 15.4, 'Patch kit', 'Take a patch', 1.4), spot('beds', 1.2, 3, 'Crop beds', 'Tend the beds', 2), spot('leak', 14.2, -10.9, 'Hissing seam', 'Patch the seam', 1.4), spot('tank', -19, 5.3, 'Water tanks', 'Check the water', 1.4)],
  'mars-ship': [...ship(), pad(-42, 6, 17, 12), it('column', -52, 0, { H: 9 }), it('column', -49, 0, { H: 9 }), it('column', -46, 0, { H: 7 }), it('compressor', -52, 9), it('electro', -45, 8), it('ball', -36, 1, { R: 2.9 }), it('ball', -29, 1, { R: 2.4, c: 0xb9c4c9 }), it('pipe', -40, 5, { L: 22, ax: 'x' }), it('hopper', -37, 12.5), it('radiator', -49, -5), it('control', -30, 11.5), it('heap', -38, 21, { R: 2.4, ice: 1 }), it('lightmast', 18, 16), it('lightmast', -16, -18), it('berm', -10, -30, { L: 30, ax: 'x' }), it('crates', 12, 15, { n: 7 }), it('sign', 7, 18, { text: 'KILN LANDING' }),
    spot('plant', -30, 13, 'Fuel plant panel', 'Read the plant')],
  'mars-probe': [it('probe', 0, 0, { yaw: .4 }), spot('probe', 0, 2.6, 'Old probe', 'Look at the probe')],
  'titan-base': [pad(0, 0, 14, 9), it('deck', 0, 0, { hw: 11, hl: 5.4, h: 2.2, rl: 10 }), vault('hab', -2.4, 0, 'x', 14, 6.6, 3.6, { skin: 'warm', up: 2.2, wall: 1.3, ends: [0, 1] }), lock('lock', 7.1, 0, 'x', 1, { up: 2.2 }),
    it('radio', -7.9, 0, { yaw: PI / 2, up: 2.2 }), it('shelves', -1, -2.75, { n: 4, up: 2.2 }), it('table', -4, 2.2, { w: 2.6, yaw: PI, up: 2.2 }), it('bunks', 1.4, 2.35, { n: 2, yaw: PI, up: 2.2 }), it('screens', 2.8, -2.8, { up: 2.2 }),
    disc(8, 27, 7, 6, { hard: 1 }), it('dronepad', 8, 27, { R: 6.5 }), it('rotorcraft', 8, 27, { yaw: .5 }), it('mastlet', -18, -9, { H: 9 }), it('tank', -17, 5, { R: 1.4, H: 3 }), it('crates', 17, -8, { n: 5 }), it('lightmast', 19, 9, { h: 7 }), it('sign', 24.5, 3, { text: 'EMBER STATION' }), it('icegauge', -5, 7.6),
    spot('radio', -6.4, 0, 'Radio desk', 'Use the radio'), spot('stores', -1, -1.2, 'Store shelves', 'Open the stores'), spot('ice', -5, 8.8, 'Ice thermometer', 'Read the thermometer')],
  'titan-lamp': [disc(0, 0, 6, 6), it('mast', 0, 0, { H: 26, lamp: 1 }), it('cabinet', 3, 1.6), it('board', -3.6, 2.6), it('hut', -11, -6), it('trap', 9, -10), it('trap', 13, -6), it('crates', -7, 5, { n: 3 }), spot('lamp', 3, 3.1, 'Lamp switch', 'Use the lamp'), spot('log', -3.6, 3.9, 'Keeper log', 'Read the log'), spot('mast', 0, -2.6, 'Mast foot', 'Check the mast')],
  'titan-wreck': [it('rotorcraft', 0, 0, { yaw: .7, broken: 1 }), it('crates', 5, -3, { n: 2 }), spot('drone', 1.2, 3.8, 'Lost drone', 'Look at the drone')],
  'titan-ship': [...ship({ wide: 1 }), it('lightmast', 17, 15), it('lightmast', -17, -15), it('crates', 11, 14, { n: 6 }), spot('bay', 8.4, 0, 'Cargo bay', 'Open the bay', 2)],
  'proxima-ship': [...ship(), pad(-26, 14, 12, 8), vault('tent', -28, 14, 'x', 9, 6, 3.3, { skin: 'tent', ends: [0, 1] }), lock('lock', -21, 14, 'x', 1), it('bunks', -30, 16.1, { n: 2, yaw: PI }), it('table', -27, 11.8, { w: 2.4 }), it('radio', -31.4, 14, { yaw: PI / 2 }), it('mastlet', -36.5, 7, { H: 7 }), it('solar', -30, 28, { n: 3 }), it('lightmast', 16, 15), it('crates', 11, 14, { n: 6 }),
    spot('bay', 8.4, 0, 'Cargo bay', 'Open the bay', 2), spot('radio', -29.9, 14, 'Radio desk', 'Use the radio')],
  'proxima-relay': [disc(0, 0, 5, 5), it('mast', 0, 0, { H: 24, dish: 1 }), it('cabinet', 2.8, 1.6), it('crates', -4.5, 3, { n: 2 }), spot('base', 0, -2.6, 'Mast base', 'Check the base'), spot('switch', 2.8, 3.1, 'Relay switch', 'Use the switch')],
  'proxima-ridge': [it('flagpost', 0, 0, { n: '1' }), it('cairn', 1.8, -1.2), spot('post', 0, 1.4, 'Survey post', 'Read the post')],
};
G.SITE_PARTS = L;

// solid circles of small parts: [dx, dz, r, height]. Local yaw is applied.
const line = (n, step, r, h, along = 0) => Array.from({ length: n }, (_, i) => { const t = (i - (n - 1) / 2) * step; return along ? [0, t, r, h] : [t, 0, r, h]; });
const fill = (w, d, r, h) => { const o = [], nx = w <= 2 * r ? 1 : Math.ceil((w - 2 * r) / (r * 1.3)) + 1, nz = d <= 2 * r ? 1 : Math.ceil((d - 2 * r) / (r * 1.3)) + 1; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (!i || !j || i === nx - 1 || j === nz - 1) o.push([nx > 1 ? -w / 2 + r + (w - 2 * r) * i / (nx - 1) : 0, nz > 1 ? -d / 2 + r + (d - 2 * r) * j / (nz - 1) : 0, r, h]); return o; };
const crateSpots = p => { const rng = G.rng((p.seed || 1) * 97 + p.n), o = [], R = p.r ?? 1.5; for (let i = 0; i < p.n; i++) for (let t = 0; t < 40; t++) { const a = rng() * 6.283, d = R * sqrt(rng()) + (p.n > 4 ? .5 : 0), x = cos(a) * d * 1.5, z = sin(a) * d, s = .72 + rng() * .3; if (o.every(q => hypot(q[0] - x, q[1] - z) > (q[2] + s) * .74)) { o.push([x, z, s, (rng() - .5) * .5, rng()]); break; } } return o; };
G.crateSpots = crateSpots;
const SOLID = {
  radio: () => fill(2.6, .8, .4, 1.2), table: p => fill(p.w, .9, .42, .8), bench: p => fill(p.w, 1, .45, 1), bunks: p => fill(p.n * 2.1, .95, .45, 1.9), cots: () => fill(3, .9, .42, .6), lockers: p => fill(p.n * .7, .55, .28, 2), shelves: p => fill(p.n * 1.1, .6, .3, 2.1), screens: () => fill(1.8, .5, .25, 1.4),
  canopy: p => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(s => [s[0] * p.w / 2, s[1] * p.d / 2, .25, 3]), rack: () => fill(3, .7, .35, 2.1), tank: p => [[0, 0, p.R + .05, p.H]], mastlet: () => [[0, 0, .55, 9]], crates: p => crateSpots(p).map(q => [q[0], q[1], q[2] * .62, q[2]]),
  solar: p => line(round(p.n * 4 / .95), .95, .75, 1.5), sign: () => [[-.8, 0, .2, 1.6], [0, 0, .2, 1.6], [.8, 0, .2, 1.6]], mast: p => [[0, 0, 1, p.H], ...[0, 1, 2].map(i => [sin(i * 2.0944 + 1.0472) * p.H * .42, cos(i * 2.0944 + 1.0472) * p.H * .42, .45, .7])], cabinet: () => fill(1.3, .8, .4, 1.8),
  rover: () => fill(2.5, 4.6, .55, 2.6), ball: p => [[0, 0, p.R, p.R * 2.2]], pumps: () => fill(5, 1.8, .6, 1.6), pipe: p => line(round(p.L / .8) + 1, .8, .35, .9, p.ax === 'z'), lightmast: () => [[0, 0, .6, 12]], shed: p => fill(p.w, p.d, .6, p.h),
  ship: p => [[0, 0, 4.6, 48], ...Array.from({ length: 6 }, (_, i) => { const a = (i + .5) * PI / 3, r = p.wide ? 8.6 : 7.8; return [sin(a) * r, cos(a) * r, p.wide ? 1.35 : 1, 2.4]; }), [0, 5.6, 1.15, 3], ...(p.tower ? [[-9.6, 0, 1.6, 52], [-11.4, 1.7, .8, 52], [-11.4, -1.7, .8, 52]] : [])],
  sunmast: () => [[0, 0, .7, 11]], heap: p => [[0, 0, p.R * .72, p.R * .55]], cargo: () => fill(3.4, 2.5, .6, 1.3), poles: () => [], board: () => fill(1.5, .4, .22, 1.7), hopper: () => fill(4, 4, .7, 3.4), belt: p => line(round(p.L / .8), .8, .5, 2, p.ax === 'z'), furnace: () => [[0, 0, 2.2, 5]], column: () => [[0, 0, .85, 6]],
  dishmirror: () => [[0, 0, 1.4, 6]], control: () => fill(3, 1.6, .5, 2.4), radiator: () => line(9, .8, .4, 2.6), flagpost: () => [[0, 0, .3, 2]], driver: p => line(round(p.L / 1.2), 1.2, 1.15, 2, 1), breakerbox: () => fill(1.8, .9, .45, 1.9), reactor: () => [[0, 0, 3.1, 7]], berm: p => line(round(p.L / 1.3), 1.3, 1.7, 2.2, p.ax === 'z'),
  gauge: () => [], doorpanel: () => [], patchkit: () => [], tray: () => fill(2, .5, .25, 1), airplant: () => fill(4, 2.4, .6, 2.4), compressor: () => fill(4, 2.6, .65, 2.4), electro: () => fill(3.4, 2.4, .6, 2.2), probe: () => [[0, 0, 1.15, 1.3], [1.9, .3, .5, .7], [-1.9, -.2, .5, .7]], dronepad: () => [], icegauge: () => [[0, 0, .25, 1.4]],
  hut: () => fill(5, 3.6, .6, 2.8), trap: () => [[0, 0, .5, 1.6]], rotorcraft: p => p.broken ? fill(2.4, 4.4, .7, 1.2) : fill(1.6, 3.2, .6, 1.7), cairn: () => [[0, 0, .7, .9]],
  beds: p => [-1, 1].flatMap(s => [0, 1].flatMap(k => Array.from({ length: 27 }, (_, i) => [s * (k ? 3 : 1.75), (i / 26 - .5) * (p.L - .9), .48, 1.5]))),
};
const rot = (x, z, a) => [x * cos(a) + z * sin(a), z * cos(a) - x * sin(a)];

// ---------- pure data for one world ----------
const cache = new WeakMap();
G.sitesData = (world, data) => {
  let c = cache.get(data); if (c?.[world]) return c[world]; if (!c) cache.set(data, c = {});
  const raw = data.rawGround || data.ground, sites = G.SITES[world] || [], pads = [], decks = [], rooms = [], solids = [], spots = [], doors = [], roofs = [];
  for (const s of sites) {
    const W = (x, z) => { const q = rot(x, z, s.yaw); return [s.x + q[0], s.z + q[1]]; }, parts = L[s.id] || [];
    for (const p of parts) if (p.k === 'pad') { const [x, z] = W(p.x, p.z), o = { x, z, yaw: s.yaw, hw: p.hw, hl: p.hl, R: p.R, b: p.b, hard: p.hard, site: s.id, y: -1e9 }, e = p.R || p.hw, f = p.R || p.hl; o.reach = (p.R || hypot(p.hw, p.hl)) + p.b;
      for (let a = -e - 1; a <= e + 1; a++) for (let b = -f - 1; b <= f + 1; b++) if (!p.R || hypot(a, b) < p.R + 1) { const q = W(p.x + a, p.z + b); o.y = max(o.y, raw(q[0], q[1])); } o.y += .08; pads.push(o); }
    for (const p of parts) if (p.k === 'deck') { const [x, z] = W(p.x, p.z); decks.push({ x, z, yaw: s.yaw, p, site: s.id }); }
  }
  // level ground under the sites: packed soil, sloped at the edges so wheels and boots get on it
  const local = (o, x, z) => rot(x - o.x, z - o.z, -o.yaw);
  const graded = (x, z) => { let h = null; for (const o of pads) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > o.reach * o.reach) continue; let d; if (o.R) d = hypot(dx, dz) - o.R; else { const q = local(o, x, z); d = hypot(max(0, abs(q[0]) - o.hw), max(0, abs(q[1]) - o.hl)); }
    if (d >= o.b) continue; const g = raw(x, z); let y = o.y; if (d > 0) { const t = 1 - d / o.b; y = g + (o.y - g) * t * t * (3 - 2 * t); } if (h === null || y > h) h = y; } return h; };
  const floor = (x, z) => { for (const d of decks) { if (hypot(x - d.x, z - d.z) > 30) continue; const q = local(d, x, z), p = d.p, up = (q[0] >= -p.hw && q[0] <= p.hw && abs(q[1]) <= p.hl) ? p.h : (q[0] > p.hw && q[0] < p.hw + p.rl && abs(q[1]) <= 1.45) ? p.h * (1 - (q[0] - p.hw) / p.rl) : 0; if (up) return max(graded(d.x, d.z) + up, graded(x, z) ?? -1e9); } return graded(x, z); };
  const ground = (x, z) => floor(x, z) ?? raw(x, z);
  for (const s of sites) {
    const W = (x, z) => { const q = rot(x, z, s.yaw); return [s.x + q[0], s.z + q[1]]; };
    const put = (x, z, r, top, base, part) => { const w = W(x, z), g = ground(w[0], w[1]); solids.push({ x: w[0], z: w[1], r, h: max(.3, base + top - g), site: s.id, part }); };
    for (const p of L[s.id] || []) {
      const [X, Z] = W(p.x, p.z);
      if (p.k === 'spot') { spots.push({ id: s.id + '.' + p.id, siteId: s.id, x: X, z: Z, y: ground(X, Z), r: p.r, label: p.label, action: p.action }); continue; }
      if (p.k === 'pad') continue;
      const lvl = (graded(X, Z) ?? raw(X, Z)) + (p.up || 0);
      const T = p.ax === 'x' ? (u, t) => [p.x + t, p.z + u] : (u, t) => [p.x + u, p.z + t];      // u across, t along
      if (p.k === 'vault') {
        const hw = p.W / 2 + .15, hl = p.L / 2 + .15, bur = p.skin === 'buried', bank = bur || p.skin === 'green';
        const gaps = [...p.side.map(d => [d.s * hw, d.t]), ...(p.ends[0] ? [[0, -hl]] : []), ...(p.ends[1] ? [[0, hl]] : [])];
        for (const [u0, t0, u1, t1] of [[-hw, -hl, -hw, hl], [hw, -hl, hw, hl], [-hw, -hl, hw, -hl], [-hw, hl, hw, hl]]) {
          const len = hypot(u1 - u0, t1 - t0), n = Math.ceil(len / .5), du = (u1 - u0) / len, dt = (t1 - t0) / len, one = (u, t) => { const q = T(u, t); put(q[0], q[1], .35, p.H, lvl, p.id); };
          for (let i = 0; i <= n; i++) { const u = u0 + du * len * i / n, t = t0 + dt * len * i / n; if (!gaps.some(g => hypot(g[0] - u, g[1] - t) < 1.17)) one(u, t); }
          for (const g of gaps) if (abs((g[0] - u0) * dt - (g[1] - t0) * du) < .1) for (const e of [-1.17, 1.17]) one(g[0] + du * e, g[1] + dt * e); }
        if (bank) { const R = bur ? 1.1 : .85, off = bur ? 1.4 : 1.05, h = bur ? 2.6 : 1.5, one = (u, t) => { const q = T(u, t); put(q[0], q[1], R, h, lvl, p.id + '-bank'); };
          for (const u of [-1, 1]) for (let t = -hl + .5; t <= hl - .4; t += 1.1) if (!p.side.some(d => d.s === u && abs(d.t - t) < 2.6)) one(u * (p.W / 2 + off), t);
          for (const e of [0, 1]) if (!p.ends[e]) for (let u = -hw + .4; u <= hw; u += 1.1) one(u, (e ? 1 : -1) * (p.L / 2 + off)); }
        rooms.push({ id: p.id, site: s.id, x: X, z: Z, yaw: s.yaw, hw: p.ax === 'x' ? p.L / 2 + .3 : p.W / 2, hl: p.ax === 'x' ? p.W / 2 : p.L / 2 + .3, y: lvl, H: p.H });
        roofs.push({ x: X, z: Z, yaw: s.yaw, hw: (p.ax === 'x' ? p.L : p.W) / 2 + .3, hl: (p.ax === 'x' ? p.W : p.L) / 2 + .3, y: lvl + p.H });
      } else if (p.k === 'lock' || p.k === 'tube') {
        const n = Math.ceil(p.L / .45), end = p.L / 2 - .1; for (const u of [-1, 1]) for (let i = 0; i <= n; i++) { const q = T(u * 1.35, -end + 2 * end * i / n); put(q[0], q[1], .35, p.H, lvl, p.id); }
        rooms.push({ id: p.id, site: s.id, x: X, z: Z, yaw: s.yaw, hw: p.ax === 'x' ? p.L / 2 : 1.2, hl: p.ax === 'x' ? 1.2 : p.L / 2, y: lvl, H: p.H, lock: p.k === 'lock' });
        roofs.push({ x: X, z: Z, yaw: s.yaw, hw: p.ax === 'x' ? p.L / 2 : 1.4, hl: p.ax === 'x' ? 1.4 : p.L / 2, y: lvl + p.H });
        if (p.k === 'lock') for (const e of [1, -1]) { const q = T(0, e * p.out * p.L / 2), w = W(q[0], q[1]); doors.push({ id: s.id + '.' + p.id + (e > 0 ? '.outer' : '.inner'), site: s.id, kind: e > 0 ? 'outer' : 'inner', x: w[0], z: w[1], y: lvl, yaw: s.yaw + (p.ax === 'x' ? PI / 2 : 0) }); }
      } else if (p.k === 'deck') {
        const e = p.hl + .05, a = p.hw + .05, rail = (x, z, up) => put(x, z, .28, up + 1.1, lvl, 'deck'); for (let x = -a; x <= a; x += .46) for (const q of [-1, 1]) rail(x, q * e, p.h); for (let z = -e; z <= e; z += .46) { rail(-a, z, p.h); if (abs(z) > 1.5) rail(a, z, p.h); }
        for (let t = 0; t <= p.rl; t += .46) for (const q of [-1, 1]) rail(p.hw + t, q * 1.6, p.h * (1 - t / p.rl));
      } else for (const q of (SOLID[p.k] || (() => []))(p)) { const a = rot(q[0], q[1], p.yaw || 0); put(p.x + a[0], p.z + a[1], q[2], q[3], p.up || graded(X, Z) !== null ? lvl : raw(...W(p.x + a[0], p.z + a[1])), p.k); }
    }
  }
  const CELL = 8, grid = new Map(), key = (i, j) => i * 4096 + j; let rMax = 0;
  for (const o of solids) { const k = key(fl(o.x / CELL), fl(o.z / CELL)); rMax = max(rMax, o.r); grid.has(k) ? grid.get(k).push(o) : grid.set(k, [o]); }
  const near = (x, z, r) => { const out = [], R = r + rMax; for (let i = fl((x - R) / CELL); i <= fl((x + R) / CELL); i++) for (let j = fl((z - R) / CELL); j <= fl((z + R) / CELL); j++) for (const o of grid.get(key(i, j)) || []) if (hypot(o.x - x, o.z - z) < r + o.r) out.push(o); return out; };
  const inRect = (o, x, z, m = 0) => { const q = local(o, x, z); return abs(q[0]) <= o.hw + m && abs(q[1]) <= o.hl + m; };
  const room = (x, z) => { for (const o of rooms) if (abs(x - o.x) < 20 && abs(z - o.z) < 20 && inRect(o, x, z)) return o; return null; };
  const inside = (x, z) => room(x, z)?.site ?? null;
  // height of the roof over a point, for things that fall on a building from above
  const roof = (x, z) => { let y = null; for (const o of roofs) if (abs(x - o.x) < 20 && abs(z - o.z) < 20 && inRect(o, x, z)) y = max(y ?? -1e9, o.y); return y; };
  // true where natural rocks must be left out: under buildings, pads and other solids
  const clear = (x, z, r = 0) => { for (const o of pads) if (hypot(x - o.x, z - o.z) < o.reach + r && (o.R ? hypot(x - o.x, z - o.z) < o.R + 2 + r : inRect(o, x, z, 2 + r))) return true; for (const p of spots) if (hypot(x - p.x, z - p.z) < 2.5 + r) return true; return near(x, z, r + 1.2).length > 0; };
  return c[world] = { world, sites, solids: near, all: solids, floor, ground, raw, inside, room, roof, clear, spots, doors, rooms, pads, decks, local };
};
G.siteToWorld = (s, x, z) => { const q = rot(x, z, s.yaw); return [s.x + q[0], s.z + q[1]]; };
}
