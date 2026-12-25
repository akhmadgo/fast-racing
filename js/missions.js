// Story missions. Pure logic and text: no page, no 3D library. Runs in Node.
//
// WHAT main.js USES (keep these names stable)
//   G.MISSIONS                 list of mission definitions, in story order.
//   G.makeMission(def, ctx)    -> mission. ctx = { walker, vehicle, mode:'walk'|'drive'|'fly', robots, spots, clock, world, data }
//                              robots: array or map of { id, x, z }. spots: from G.sitesData(world, data).spots. data: world data (for heights).
//   mission.step(dt, ctx)      call every frame or physics step.
//   mission.objective          { text, x, z, y, distance, prompt, hint, hold }  prompt: what the action key does now, or null.
//                              hint: what is missing (for example "Get on the quad first"), or null. hold: 0..1 progress of a held action or wait.
//   mission.interact()         action key pressed. Starts talking, using, picking up, putting down; moves a dialog on.
//   mission.dialog             null or { speaker, lines, choices, notes, duties }. choices: null (one "continue" button) or [{text}].
//   mission.choose(i)          pick a choice, or move on when choices is null.
//   mission.radio              last short radio message { speaker, text, n } or null. n grows with each message. It never blocks.
//   mission.travel             null or { from, to, mode:'transfer'|'jump' }. Show the trip, load the new world, then call mission.arrive().
//   mission.gauges             [{ label, value, unit }]
//   mission.fx                 state of the scene, see below.
//   mission.carrying           item name or null (also copied to ctx.walker.carrying).
//   mission.notes              clues found so far, plain sentences.
//   mission.toast              last short result { text, n } or null ("Battery 98 percent."). n grows.
//   mission.state              'active' | 'done' | 'failed'. mission.why says why. A walker in state 'down' also fails the step: walker.recover(), then retry().
//                              mission.retry() starts the failed step again.
//   mission.checkpoint         [x, z] where a retry should put the player.
//   mission.save() / load(o)   plain JSON object.
//   G.storyParking(def, data, sites) -> [{ kind, x, z, yaw }] clear parking places for def.vehicles, outside and facing away.
//   mission.tour               null or the running tour (see G.makeTour in js/story.js): people and robots to draw, subtitles, launch. Only in the mission with id 'tour',
//                              def.optional = true. ctx.sites = G.sitesData(world, data) must be given, or data.rawGround. Its question uses mission.dialog like any other.
//   def.start                  spot id where the player stands at the start. def.vehicles [{ kind, spot }] parked near those spots.
//   def.robots                 [{ id, spot }] where each robot should be when the mission starts, within a few metres of the spot, on ground a person can reach.
//
// FX KEYS (each stays as set until changed; missing means the normal value in brackets)
//   dust 0..1 [0]              dust in the Mars air: visibility and light
//   storm true|false [false]   wind and blowing dust
//   power 0..1 [1]             share of normal electric power: base lights
//   panels 0..1 [1]            how clear the solar panels are
//   alarm true|false [false]   warning light and tone
//   buried 0..1 [0]            how deep the crate at moon-crate is under soil
//   shelterCover 0..1 [1]      soil on the roof of the Moon shelter
//   leak 0..1 [0]              air escaping from the Mars farm
//   door 'shut'|'open'         door from the farm hall to the east greenhouse ['open']
//   crop 0..1 [1]              colour of the Mars beds: 0 yellow, 1 green
//   rover 'stuck'|'free'       Earth rover ['free']
//   lamp true|false [true]     Titan lamp
//   lampRaised true|false [false]  Titan lamp moved up on its insulated mast
//   flare 0..1 [0]             brightness of a flare from Proxima
//   relay 0..1 [0]             brightness of the lamp built on Proxima b
//   hatch 'open'|'shut'        ship hatch ['open']
//   tag 'crate'|'tally'|'none' who wears the loose crew tag ['none']
//   tallyAt 'crew'|'relay'|'ship'  where Tally stands ['crew' = near the player]
{
globalThis.G ??= {};
const { hypot, min, max } = Math;

// Names used in the missions -> names used in js/sites.js, where they differ. Filled in from the real sites.
G.STORY_BIND ??= {};

G.DUTIES = {
  tally: ['Never leave a place with fewer crew than arrived.', 'Stay at the post you are given.', 'Carry what you are asked to carry.'],
  bracket: ['Cover anything with a crew tag with half a metre of soil.', 'Keep the marked paths clear.', 'Save power.'],
  kettle: ['Keep a door shut while the pressure differs across it.', 'Take a patch to any leak.', 'Look after the beds.'],
  wick: ['Keep the ground under the lamp colder than 100 K.', 'Keep the lamp lit.', 'Write down what you do.']
};

const V = 'Vask', A = 'Adair', Q = 'Quist', T = 'Tally', B = 'Bracket', K = 'Kettle', W = 'Wick';

G.MISSIONS = [
// ---------------------------------------------------------------- chapter 1: Earth
{ id: 'e1', chapter: 1, world: 'earth', title: 'First shift', needs: [], start: 'earth-camp.radio', robots: [{ id: 'tally', spot: 'earth-camp.bench' }], vehicles: [{ kind: 'quad', spot: 'earth-camp.rack' }],
  brief: 'Learn to walk, carry, drive and repair at the desert training camp.',
  steps: [
    { id: 'bench', type: 'goto', at: 'earth-camp.bench', text: 'Walk to the workbench at the camp. The marker on the screen shows the way.',
      radio: [V, 'Morning. Vask here, I run the training. The bench is the thing with tools on it.'] },
    { id: 'tally', type: 'talk', at: 'robot:tally', text: 'Talk to Tally, the small carrying robot at the camp.',
      say: [[T, 'Hello. I am Tally. I count people and carry boxes.'], [T, 'Every robot here has a duty card. Three duties, in order. If two disagree, the higher one wins.'],
        [T, 'My first duty is to never leave a place with fewer crew than arrived.'], [V, 'It does nothing that is not on the card. You will be the one writing the cards, so read them slowly.']] },
    { id: 'battery', type: 'carry', item: 'mast battery', from: 'earth-camp.rack', to: 'earth-camp.bench', text: 'Pick up the mast battery from the storage rack at the camp.', text2: 'Carry the mast battery to the workbench.',
      say: [[V, 'Charged and labelled. The old one lasted nine years, so be polite to this one.']] },
    { id: 'pack', type: 'use', at: 'earth-camp.bench', hold: 3, text: 'Test the battery on the workbench, then pack it on the quad.', done: 'The battery holds 12.6 volts.' },
    { id: 'out', type: 'drive', points: ['earth-mast.panel'], r: 20, text: 'Get on the quad and drive to the radio mast.',
      radio: [V, 'Sand is slow. Keep a steady throttle and turn gently.'] },
    { id: 'fit', type: 'use', at: 'earth-mast.panel', hold: 5, text: 'Get off the quad and fit the new battery in the mast panel.', done: 'The mast is reporting again. Wind 3 metres per second.' },
    { id: 'back', type: 'drive', points: ['earth-camp.rack'], r: 14, text: 'Drive the quad back to the camp.' },
    { id: 'plan', type: 'talk', at: 'earth-camp.radio', text: 'Answer the radio at the camp. The expedition lead is calling.',
      say: [[A, 'This is Adair. Vask says you read the instructions before touching things. That is rarer than you would think.'],
        [A, 'We are going to put a lamp on a planet of another star, so that ships have something to aim at.'],
        [A, 'You will be the duty engineer. When a robot does something odd, you find out why.'],
        [V, 'She leaves out the odd part. They are never broken. They are doing what somebody wrote.']] }
  ], reward: 'Radio mast repaired. You can work at the camp alone.' },

{ id: 'e2', chapter: 1, world: 'earth', title: 'The rover that stopped', needs: ['e1'], start: 'earth-camp.pad', robots: [{ id: 'tally', spot: 'earth-camp.bench' }], vehicles: [{ kind: 'quad', spot: 'earth-camp.rack' }, { kind: 'drone', spot: 'earth-camp.pad' }],
  brief: 'Find a stranded rover from the air, then free it from the sand.',
  steps: [
    { id: 'brief', type: 'talk', at: 'earth-camp.radio', text: 'Answer the radio at the camp.', fx: { rover: 'stuck' },
      say: [[V, 'A survey rover stopped answering last night. Last position is good to about a hundred metres, which is a lot of sand.'], [V, 'Look from the air first. Walking is for people who enjoy walking.']] },
    { id: 'look', type: 'fly', points: ['earth-rover.wheel'], r: 30, hold: 4, text: 'Fly the drone from the camp to the stranded rover and hover over it.',
      say: [[V, 'There it is. Sunk to the axle on one side, and no lights.'], [V, 'So it needs two things. Leave the drone there, it can land itself.']], note: 'The rover is sunk to the axle and has no power.' },
    { id: 'pick', type: 'carry', item: 'rover battery', from: 'earth-camp.rack', to: 'earth-rover.battery', text: 'Pick up the rover battery from the storage rack at the camp.', text2: 'Take the battery to the rover. The quad is faster than walking.' },
    { id: 'power', type: 'use', at: 'earth-rover.battery', hold: 4, text: 'Connect the new battery at the side of the rover.', done: 'The rover wakes up. Battery 98 percent.' },
    { id: 'dig', type: 'use', at: 'earth-rover.wheel', hold: 6, text: 'Dig the sand away from the sunken wheel.', done: 'The wheel is clear, but the sand under it is still loose.' },
    { id: 'how', type: 'choice', at: 'earth-rover.wheel', text: 'Decide how to drive the rover out. Stand at its wheel.',
      say: [[V, 'Loose sand under all four tyres. How do you want to drive it out?']],
      choices: [
        { text: 'Full power, get it over with.', reply: [[V, 'The wheels spin and dig. It is now four centimetres deeper, and you own four of them.']],
          steps: [{ id: 'dig2', type: 'use', at: 'earth-rover.wheel', hold: 5, text: 'Dig the wheel out again.', done: 'The wheel is clear again.' }] },
        { text: 'Let some air out of the tyres, then go slowly.', ok: true, reply: [[V, 'Softer tyres spread out, so each bit of sand carries less weight. It walks straight out.']], fx: { rover: 'free' } },
        { text: 'Pump the tyres up hard so they roll easily.', reply: [[V, 'Hard tyres roll easily on a road. Here they cut in like a wheel of cheese on edge.']],
          steps: [{ id: 'dig3', type: 'use', at: 'earth-rover.wheel', hold: 5, text: 'Dig the wheel out again.', done: 'The wheel is clear again.' }] }] },
    { id: 'home', type: 'drive', points: ['earth-camp.rack'], r: 14, text: 'Drive the quad back to the camp. The rover follows by itself.' },
    { id: 'go', type: 'talk', at: 'robot:tally', text: 'Talk to Tally before you leave the camp.',
      say: [[T, 'Two arrived. Two are leaving. My count is content.'], [V, 'Next stop is the Moon. Same work, less weight, and no air to complain into.']] },
    { id: 'launch', type: 'travel', at: 'earth-ship.hatch', to: 'moon', mode: 'transfer', text: 'Drive or walk to the ship and board it at the hatch.' }
  ], reward: 'Rover recovered. The crew leaves for the Moon.' },

// ---------------------------------------------------------------- chapter 2: the Moon
{ id: 'm1', chapter: 2, world: 'moon', title: 'Under the soil', needs: ['e2'], start: 'moon-base.radio', robots: [{ id: 'tally', spot: 'moon-base.radio' }, { id: 'bracket', spot: 'moon-plant.hopper' }], vehicles: [{ kind: 'quad', spot: 'moon-base.stores' }],
  brief: 'Check the oxygen plant, then get under cover before a burst of radiation arrives.',
  steps: [
    { id: 'hello', type: 'talk', at: 'moon-base.radio', text: 'Check in at the radio in the Moon base.',
      say: [[V, 'Welcome to a valley with no weather. You weigh one sixth of what you did, but you still stop as slowly as before.'], [V, 'It is morning here and will be for days. One day and night takes about a month.'], [V, 'The oxygen plant needs its weekly reading. Outside, take long low steps, and start stopping early.']] },
    { id: 'drive', type: 'drive', points: ['moon-plant.panel'], r: 14, text: 'Get on the quad and drive to the oxygen plant.',
      radio: [V, 'Dust falls straight back down here. There is no air to hold it up.'] },
    { id: 'read', type: 'use', at: 'moon-plant.panel', hold: 3, text: 'Read the control panel at the oxygen plant.', done: 'Heater 2 is weak. Oxygen output 71 percent.', gauges: [{ label: 'Oxygen output', value: 71, unit: '%' }],
      say: [[V, 'Heater 2 again. The spare came up in a crate last week. We will look for it tomorrow.'], [A, 'Adair here. The Sun has thrown something at us. Fast particles, about ten minutes behind the light. Go to the shelter, please.']] },
    { id: 'run', type: 'goto', at: 'moon-base.shelter', limit: 900, text: 'Drive back to the Moon base, then walk through the lock to the storm shelter.', fx: { alarm: true },
      failed: 'The particles arrived while you were outside. The suit is thin protection.', radio: [V, 'No rush that ends upside down. You have time if you leave now.'] },
    { id: 'wait', type: 'survive', at: 'moon-base.shelter', r: 12, seconds: 40, text: 'Stay in the shelter until the radiation passes.',
      gauges: [{ label: 'Outside radiation', from: 5, to: 90, over: 20, unit: '% of peak' }], radio: [B, 'I am Bracket. I put soil on the shelter. Crew gets half a metre at least. You have a crew tag, so you go under it.'],
      say: [[V, 'That is why Bracket covers us in dirt. Half a metre of plain soil stops most of it. We have two.'], [B, 'Crew tag means cover. It is my first duty.'], [V, 'Remember that. It will be annoying later.']], fxDone: { alarm: false }, note: 'Bracket covers anything with a crew tag.' }
  ], reward: 'Plant checked. You know what the soil is for.' },

// optional, cannot fail, can be played again from the event list
{ id: 'tour', chapter: 2, world: 'moon', title: 'The visitors', optional: true, needs: ['m1'], start: 'moon-base.radio', vehicles: [], robots: [],
  brief: 'Join a guided walk: the robot factory, the mine, a ship on its pad, and a launch.',
  steps: [{ id: 'tour', type: 'tour', text: 'Go out through the lock and join the tour group at the base entrance.' }], reward: 'You have seen the works. Priit has 31 answers.' },

{ id: 'm2', chapter: 2, world: 'moon', title: 'The crate that keeps vanishing', needs: ['m1'], start: 'moon-base.stores', robots: [{ id: 'tally', spot: 'moon-crate.log' }, { id: 'bracket', spot: 'moon-crate.crate' }], vehicles: [{ kind: 'quad', spot: 'moon-base.stores' }],
  brief: 'Bracket keeps burying the crate with the spare heater. Find out why and stop it.',
  steps: [
    { id: 'hear', type: 'talk', at: 'moon-base.radio', text: 'Answer the radio in the Moon base.', fx: { buried: 1, tag: 'crate' },
      say: [[V, 'The spare heater is in a crate west of nowhere, under a heap. I dug it out on Monday. Tuesday it was a heap again.'], [V, 'Either the Moon has moles or it is Bracket.']] },
    { id: 'heap', type: 'goto', at: 'moon-crate.crate', r: 5, text: 'Go to the heap of soil where the crate should be.', note: 'The heap is smooth and exactly half a metre deep.', done: 'The heap is smooth. Half a metre deep, all round.' },
    { id: 'digout', type: 'use', at: 'moon-crate.crate', hold: 6, text: 'Dig down to the crate.', fxDone: { buried: 0.3 }, done: 'A yellow crew tag is stuck to the lid.', note: 'The crate has a yellow crew tag on its lid.' },
    { id: 'log', type: 'use', at: 'moon-crate.log', hold: 2, text: 'Read the work log on the post beside the crate.', done: 'Log: "Path clear. Crew found lying down. Covered. Path clear."',
      note: 'The log says: "Crew found lying down. Covered."' },
    { id: 'ask', type: 'talk', at: 'robot:bracket', text: 'Ask Bracket why it covers the crate.', fx: { buried: 1 },
      say: [[B, 'Crew does not move and does not answer. Crew is outside with no shelter. I cover crew.'], [B, 'I have covered this one nine times. It is a difficult patient.'], [T, 'It has not eaten either.']], note: 'Bracket thinks the crate is a person.' },
    { id: 'fix', type: 'choice', at: 'robot:bracket', text: 'Tell Bracket what to do. Its duty card and your notes are on the screen.', robot: 'bracket',
      say: [[V, 'Your call. What do you tell it?']],
      choices: [
        { text: 'Dig the crate out and keep that path clear.', reply: [[B, 'Yes. Clearing is my second duty.'], [B, 'Path clear. Crew found lying down. I cover crew.'], [V, 'Out it came, and back it went. The first duty wins every time.']],
          steps: [{ id: 'watch', type: 'survive', at: 'moon-crate.crate', r: 25, seconds: 12, text: 'Watch Bracket dig the crate out and bury it again.', fx: { buried: 0 }, fxDone: { buried: 1 }, note: 'Told to clear the path, Bracket still buried the crate again.' }] },
        { text: 'Stop covering things with soil.', reply: [[B, 'Yes. I stop covering. I also stop topping up the shelter.'], [V, 'Excuse me. I am in that shelter.']], fx: { shelterCover: 0.4, alarm: true },
          steps: [{ id: 'undo', type: 'talk', at: 'robot:bracket', text: 'Tell Bracket to start covering the shelter again.', say: [[B, 'I cover crew again. All of them.'], [V, 'Thank you. I was getting attached to my cells.']], fxDone: { shelterCover: 1, alarm: false, buried: 1 }, note: 'If Bracket stops covering, the shelter loses its soil too.' }] },
        { text: 'Take the crew tag off the crate. The card is fine, the label is wrong.', ok: true, reply: [[B, 'Tag removed. There was never a person. I see.'], [B, 'It was still my best work.']], fx: { tag: 'none', buried: 0 } }] },
    { id: 'tag', type: 'talk', at: 'robot:tally', text: 'Show the loose crew tag to Tally.', fxDone: { tag: 'tally' },
      say: [[T, 'May I keep it? It is a pleasant yellow.'], [V, 'Put it on the robot. What harm can a sticker do.']] },
    { id: 'heater', type: 'carry', item: 'heater', from: 'moon-crate.crate', to: 'moon-plant.panel', text: 'Take the spare heater out of the crate.', text2: 'Take the heater to the oxygen plant. The quad can carry it.' },
    { id: 'fit', type: 'use', at: 'moon-plant.panel', hold: 5, text: 'Fit the new heater at the plant panel.', done: 'Heater 2 is at full heat. Next problem: the soil going in.', gauges: [{ label: 'Oxygen output', from: 71, to: 88, over: 5, unit: '%' }] }
  ], reward: 'Bracket covers people again, and only people.' },

{ id: 'm3', chapter: 2, world: 'moon', title: 'Dark ground', needs: ['m2'], start: 'moon-base.stores', robots: [{ id: 'tally', spot: 'moon-ship.hatch' }, { id: 'bracket', spot: 'moon-plant.hopper' }], vehicles: [{ kind: 'quad', spot: 'moon-base.stores' }],
  brief: 'The oxygen plant is short of good soil. Sample three places and choose where to dig.',
  steps: [
    { id: 'why', type: 'talk', at: 'moon-base.radio', text: 'Answer the radio in the Moon base.', gauges: [{ label: 'Oxygen in the ship', value: 62, unit: '% full' }],
      say: [[V, 'The ship to Mars needs oxygen, for breathing and mostly for burning. The tank is at 62 percent and filling like a slow tap.'], [V, 'The oxygen is locked in the soil. The plant bakes it out with hydrogen. Some soil gives a lot, some gives nearly nothing.'], [V, 'Look for dark ground. Dark here means iron and titanium.']] },
    { id: 'b', type: 'use', at: 'moon-digs.core-b', hold: 4, text: 'Take a soil sample from the pale ground at marker B.', done: 'Sample B: pale, fine, easy to dig. Little titanium.', note: 'B: pale and easy to dig, about 2 percent titanium oxide.' },
    { id: 'a', type: 'use', at: 'moon-digs.core-a', hold: 4, text: 'Take a soil sample from the dark ground at marker A.', done: 'Sample A: dark, fine, rich in titanium.', note: 'A: dark and fine, about 9 percent titanium oxide.' },
    { id: 'c', type: 'use', at: 'moon-digs.core-c', hold: 4, text: 'Take a soil sample from the dark ground at marker C.', done: 'Sample C: dark and rich, but mostly stones.', note: 'C: dark, about 9 percent titanium oxide, but mostly fist-size stones.' },
    { id: 'tell', type: 'drive', points: ['moon-plant.hopper'], r: 14, text: 'Drive to the oxygen plant with the samples.' },
    { id: 'pick', type: 'choice', at: 'moon-plant.panel', text: 'Choose where Bracket should dig, at the plant panel.',
      say: [[B, 'I dig where I am told. The plant takes small grains. Tell me where.']],
      choices: [
        { text: 'Marker B. Pale ground, quick to dig.', reply: [[B, 'I dug for an hour. The plant ate it and made almost nothing.'], [V, 'Quick to dig, slow to breathe.']], gaugeSet: { label: 'Oxygen output', value: 9, unit: '%' },
          steps: [{ id: 'empty', type: 'use', at: 'moon-plant.hopper', hold: 5, text: 'Empty the pale soil out of the plant hopper.', done: 'The hopper is empty.', note: 'Pale soil gave almost no oxygen.' }] },
        { text: 'Marker C. Dark and rich, never mind the stones.', reply: [[B, 'A stone is in the feed. The feed has stopped.'], [V, 'I heard that through the floor, and I am two hundred metres away.']], fx: { alarm: true },
          steps: [{ id: 'clear', type: 'use', at: 'moon-plant.hopper', hold: 6, text: 'Pull the stuck stone out of the plant hopper.', done: 'The feed turns again.', fxDone: { alarm: false }, note: 'Stones from C jam the plant.' }] },
        { text: 'Marker A. Dark, rich and fine.', ok: true, reply: [[B, 'Fine dark soil. The plant likes it.'], [V, 'Output 100 percent. Bracket has asked me to say it was the digging.']], gaugeSet: { label: 'Oxygen output', value: 100, unit: '%' } }] },
    { id: 'bottle', type: 'carry', item: 'oxygen bottle', from: 'moon-plant.hopper', to: 'moon-ship.hatch', text: 'Pick up the first full oxygen bottle beside the plant hopper.', text2: 'Take the oxygen bottle to the ship.' },
    { id: 'bye', type: 'talk', at: 'robot:tally', text: 'Ask Tally if everyone is ready to leave.', say: [[T, 'Two arrived. Three are leaving. That is allowed.'], [V, 'Three? There are two of us.'], [T, 'I count tags. Three.'], [V, 'We will look at that on the way.']] },
    { id: 'launch', type: 'travel', at: 'moon-ship.hatch', to: 'mars', mode: 'transfer', text: 'Board the ship to Mars at its hatch.' }
  ], reward: 'The ship is full. The crew leaves for Mars.' },

// ---------------------------------------------------------------- chapter 3: Mars
{ id: 'r1', chapter: 3, world: 'mars', title: 'Brown sky', needs: ['m3'], start: 'mars-base.radio', robots: [{ id: 'tally', spot: 'mars-base.radio' }, { id: 'kettle', spot: 'mars-farm.beds' }], vehicles: [{ kind: 'quad', spot: 'mars-base.stores' }, { kind: 'buggy', spot: 'mars-base.stores' }],
  brief: 'A dust storm is cutting the solar power. Clean the panels and decide what to switch off.',
  steps: [
    { id: 'hello', type: 'talk', at: 'mars-base.radio', text: 'Check in at the radio in the Mars base.', fx: { dust: 0.35, panels: 0.4 }, gauges: [{ label: 'Solar power', value: 58, unit: '%' }],
      say: [[Q, 'Quist, I run the farm. You brought the weather with you.'], [Q, 'A storm is coming over the crater rim. The wind is weak here, the air is too thin to push you. It is the dust that hurts.'], [Q, 'In 2018 a storm took a rover from 645 watt-hours a day to 22. We have more panels and more mouths.']] },
    { id: 'go', type: 'drive', points: ['mars-solar.row-1'], r: 14, text: 'Drive to the solar field.' },
    { id: 'w1', type: 'use', at: 'mars-solar.row-1', hold: 4, text: 'Brush the dust off panel row 1.', done: 'Row 1 is clear.', fxDone: { panels: 0.6 } },
    { id: 'w2', type: 'use', at: 'mars-solar.row-2', hold: 4, text: 'Brush the dust off panel row 2.', done: 'Row 2 is clear.', fxDone: { panels: 0.8 } },
    { id: 'w3', type: 'use', at: 'mars-solar.row-3', hold: 4, text: 'Brush the dust off panel row 3.', done: 'Row 3 is clear. Solar power is still falling.', fxDone: { panels: 1, dust: 0.65, storm: true, power: 0.5 },
      gauges: [{ label: 'Solar power', from: 74, to: 31, over: 25, unit: '%' }], note: 'Clean panels, and power still falls. The dust in the sky is the problem.' },
    { id: 'shed', type: 'choice', at: 'mars-solar.breaker', text: 'Go to the breaker box at the solar field and choose what to switch off.', gauges: [{ label: 'Battery', from: 64, to: 40, over: 240, unit: '%' }],
      say: [[Q, 'We make 31 and use 80. Something has to go off until the sky clears. It could be days.']],
      choices: [
        { text: 'The farm heaters. Plants can wear a coat.', reply: [[Q, 'Beds at 4 degrees and dropping. Beans do not own coats.'], [Q, 'Put it back, please, and pick again.']], fx: { crop: 0.7 },
          steps: [{ id: 'on1', type: 'use', at: 'mars-solar.breaker', hold: 3, text: 'Switch the farm heaters back on at the breaker box.', done: 'The farm is warming up.', fxDone: { crop: 1 }, note: 'Without heat, the farm freezes within the hour.' }] },
        { text: 'The air cleaner. It is the biggest load.', reply: [[Q, 'Carbon dioxide has doubled and I have a headache. That was the biggest load for a reason.']], fx: { alarm: true },
          steps: [{ id: 'on2', type: 'use', at: 'mars-solar.breaker', hold: 3, text: 'Switch the air cleaner back on at the breaker box.', done: 'The air is getting better.', fxDone: { alarm: false }, note: 'Without the air cleaner, carbon dioxide builds up in the base.' }] },
        { text: 'The workshop, the lab and vehicle charging.', ok: true, reply: [[Q, 'We use 29 and make 31. Nobody freezes, nobody chokes, and nobody gets any work done.'], [Q, 'I can live with all three.']], fx: { power: 0.35 } }] },
    { id: 'back', type: 'drive', points: ['mars-base.stores'], r: 16, limit: 900, text: 'Drive back to the Mars base before it gets too dark to see.', fx: { dust: 0.9 }, gauges: [{ label: 'Visibility', from: 600, to: 60, over: 300, unit: 'm' }],
      failed: 'It got too dark to find the base. Quist talked you back over the radio.', radio: [Q, 'Follow the marker, not the horizon. The horizon has left.'] },
    { id: 'sleep', type: 'survive', at: 'mars-base.radio', r: 12, seconds: 30, text: 'Wait by the radio while the worst of the storm passes.', gauges: [{ label: 'Battery', from: 40, to: 46, over: 30, unit: '%' }], fxDone: { dust: 0.3, storm: false, power: 0.8 },
      say: [[Q, 'Four days, and the battery went up, not down. You may stay.'], [Q, 'There is one more thing. Kettle has been standing at the farm door since yesterday, holding a patch.']] }
  ], reward: 'The base kept its heat and its air.' },

{ id: 'r2', chapter: 3, world: 'mars', title: 'The robot at the door', needs: ['r1'], start: 'mars-base.radio', robots: [{ id: 'tally', spot: 'mars-base.radio' }, { id: 'kettle', spot: 'mars-farm.gauge' }], vehicles: [{ kind: 'quad', spot: 'mars-base.stores' }],
  brief: 'A greenhouse is losing air. Kettle stands at its door with the patch and does not go in.',
  steps: [
    { id: 'go', type: 'goto', at: 'mars-farm.door-panel', r: 6, text: 'Go to the farm and walk through the lock to the door panel in the hall.', fx: { leak: 0.4, door: 'shut', alarm: true }, gauges: [{ label: 'Greenhouse pressure', from: 44, to: 40, over: 200, unit: 'kPa' }, { label: 'Hall pressure', value: 60, unit: 'kPa' }],
      radio: [Q, 'The east greenhouse is losing pressure. Small hole, long night. Kettle has the patch and will not move.'] },
    { id: 'gauge', type: 'use', at: 'mars-farm.gauge', hold: 2, text: 'Read the two pressure gauges on the wall of the farm hall.', done: 'Greenhouse 40 kPa. Hall 60 kPa.', gauges: [{ label: 'Greenhouse pressure', value: 40, unit: 'kPa' }, { label: 'Hall pressure', value: 60, unit: 'kPa' }],
      note: 'Greenhouse 40 kPa, hall 60 kPa. The hall is the room between the greenhouse and the lock.', say: [[Q, 'That is 20 across a door of two square metres. About four tonnes, leaning on the hinges.']] },
    { id: 'ask', type: 'talk', at: 'robot:kettle', text: 'Ask Kettle why it does not go in.',
      say: [[K, 'I have the patch. The leak is inside. I am going to the leak.'], [Q, 'You are not. You have not moved since yesterday.'], [K, 'The door must stay shut. The pressure differs. When it stops differing, I will go.'], [K, 'It differs more every hour.']], note: 'Kettle wants to go in, but keeps the door shut while the pressures differ.' },
    { id: 'fix', type: 'choice', at: 'robot:kettle', text: 'Tell Kettle what to do. Its duty card and your notes are on the screen.', robot: 'kettle',
      say: [[Q, 'It is obeying two duties at once, standing still. What do we change?']],
      choices: [
        { text: 'Pull the emergency release and open the door now.', reply: [[K, 'I advise against'], [Q, 'Half the hall blew into my beans. Kettle pulled the door shut again. It is still holding the patch.']], fx: { leak: 0.6 },
          steps: [{ id: 'reset', type: 'use', at: 'mars-farm.door-panel', hold: 5, text: 'Refill the hall with air at the door panel.', done: 'Hall back to 60 kPa. That air came out of the reserve.', fxDone: { leak: 0.4 }, note: 'Forcing the door cost a room full of air and changed nothing.' }] },
        { text: 'Wait. It will go in when the pressure settles.', reply: [[Q, 'It settles when the greenhouse is empty. That is a kind of settled.']],
          steps: [{ id: 'look', type: 'use', at: 'mars-farm.gauge', hold: 3, text: 'Read the pressure gauges again.', done: 'Greenhouse 37 kPa and falling. Hall still 60 kPa.', gauges: [{ label: 'Greenhouse pressure', value: 37, unit: 'kPa' }, { label: 'Hall pressure', value: 60, unit: 'kPa' }], note: 'Waiting makes the difference bigger, not smaller.' }] },
        { text: 'Let the air in the hall down until it matches the greenhouse.', ok: true, reply: [[K, 'Hall 40. Greenhouse 40. The pressure does not differ. I am going to the leak.'], [Q, 'It said that for a day and a half, and now it is true.']], fx: { door: 'open' }, gaugeSet: { label: 'Hall pressure', value: 40, unit: 'kPa' } }] },
    { id: 'patch', type: 'carry', item: 'second patch', from: 'mars-farm.patch', to: 'mars-farm.leak', text: 'Take the second patch from the patch box in the farm hall.', text2: 'Carry the patch to the leak at the far end of the east greenhouse. Kettle goes ahead.' },
    { id: 'seal', type: 'use', at: 'mars-farm.leak', hold: 6, text: 'Press the patch over the hole at the far end of the east greenhouse.', done: 'The hiss stops.', fxDone: { leak: 0, alarm: false }, gauges: [{ label: 'Greenhouse pressure', from: 38, to: 60, over: 30, unit: 'kPa' }] },
    { id: 'thanks', type: 'talk', at: 'robot:kettle', text: 'Talk to Kettle about the door.', say: [[K, 'Did I do it wrong?'], [Q, 'No. You held four tonnes of bad idea shut. The card never said what to do about the room next to it.'], [K, 'Please write that down. I like things written down.']] },
    { id: 'card', type: 'use', at: 'mars-farm.door-panel', hold: 3, text: 'Add one line to Kettle\'s card at the door panel: "Match the hall first."', done: 'Saved. Kettle reads it twice.' }
  ], reward: 'The farm holds its air. Kettle has a better card.' },

{ id: 'r3', chapter: 3, world: 'mars', title: 'Yellow leaves', needs: ['r2'], start: 'mars-farm.door-panel', robots: [{ id: 'tally', spot: 'mars-base.radio' }, { id: 'kettle', spot: 'mars-farm.beds' }], vehicles: [{ kind: 'quad', spot: 'mars-farm.tank' }, { kind: 'drone', spot: 'mars-farm.tank' }],
  brief: 'The lettuce is turning yellow. Find the cause, then check the ship from the air.',
  steps: [
    { id: 'see', type: 'use', at: 'mars-farm.beds', hold: 3, text: 'Look closely at the yellow lettuce in the middle greenhouse.', fx: { crop: 0.35, door: 'open' }, done: 'The newest leaves are yellow. Their veins are still green.', note: 'New leaves are yellow between green veins. Old leaves look normal.' },
    { id: 'quist', type: 'talk', at: 'mars-farm.tank', text: 'Answer Quist on the radio at the nutrient tank outside the farm.',
      say: [[Q, 'If a plant runs short of nitrogen, it takes it from the old leaves, so the old ones go yellow first.'], [Q, 'Iron cannot be moved like that. When iron runs short, the new leaves suffer.'], [Q, 'I put iron in on Sunday. So explain that.']], note: 'Short of nitrogen: old leaves go yellow first. Short of iron: new leaves first.' },
    { id: 'ph', type: 'use', at: 'mars-farm.tank', hold: 4, text: 'Test the water in the nutrient tank outside the farm.', done: 'Iron: enough. Acidity: pH 7.6. Lettuce likes 5.5 to 6.', gauges: [{ label: 'Tank pH', value: 7.6, unit: '' }], note: 'The tank has enough iron, but the pH is 7.6. It should be 5.5 to 6.' },
    { id: 'fix', type: 'choice', at: 'mars-farm.tank', text: 'Choose what to do with the nutrient tank.',
      say: [[Q, 'Iron in the tank, none in the leaf. What do we add?']],
      choices: [
        { text: 'More iron.', reply: [[Q, 'It dropped out as rust. We now have orange water and yellow lettuce.']],
          steps: [{ id: 'filter', type: 'use', at: 'mars-farm.tank', hold: 5, text: 'Clean the rust out of the tank filter.', done: 'The filter is clean.', note: 'At this pH, added iron turns to rust and the roots cannot use it.' }] },
        { text: 'More nitrogen.', reply: [[Q, 'The old leaves are very green now. They were not the ones complaining.']],
          steps: [{ id: 'relook', type: 'use', at: 'mars-farm.beds', hold: 3, text: 'Look at the lettuce again.', done: 'Old leaves dark green. New leaves still yellow.', note: 'Nitrogen did not help the new leaves.' }] },
        { text: 'A little acid, to bring the pH down to 5.8.', ok: true, reply: [[Q, 'So the iron was there all along and the water would not hand it over.'], [K, 'I stopped adding acid. The card said to look after the beds, and acid sounded unkind.'], [Q, 'Next time, ask. New leaves in a week.']], fx: { crop: 0.8 }, gaugeSet: { label: 'Tank pH', value: 5.8, unit: '' } }] },
    { id: 'seeds', type: 'carry', item: 'seed box', from: 'mars-farm.patch', to: 'mars-base.stores', text: 'Pick up the seed box in the farm hall.', text2: 'Carry the seed box to the base stores.' },
    { id: 'air', type: 'fly', points: ['mars-solar.row-1', 'mars-ship.hatch'], r: 35, hold: 3, text: 'Fly the drone over the solar field, then over the ship.', text2: 'Now fly the drone to the ship and hover over it.',
      radio: [Q, 'Check for drifts. The air is thin, so start braking long before you need to.'], say: [[V, 'Ship is clear of sand. Panels too. We can leave when you are ready.']] },
    { id: 'slow', type: 'talk', at: 'mars-base.radio', text: 'Answer the radio in the Mars base.',
      say: [[A, 'Saturn next. It takes years the ordinary way. You will sleep for most of it.'], [Q, 'I am coming too. Kettle can run a farm now. I checked its card, it is longer than mine.']] },
    { id: 'launch', type: 'travel', at: 'mars-ship.hatch', to: 'titan', mode: 'transfer', text: 'Go to the ship and board it at the hatch.' }
  ], reward: 'The lettuce recovers. The crew leaves for Titan.' },

// ---------------------------------------------------------------- chapter 4: Titan
{ id: 't1', chapter: 4, world: 'titan', title: 'The drone by the channel', needs: ['r3'], start: 'titan-base.radio', robots: [{ id: 'tally', spot: 'titan-base.radio' }, { id: 'wick', spot: 'titan-lamp.log' }], vehicles: [{ kind: 'buggy', spot: 'titan-base.stores' }, { kind: 'drone', spot: 'titan-base.stores' }],
  brief: 'A survey drone came down near a dry channel. Find it and learn why.',
  steps: [
    { id: 'hello', type: 'talk', at: 'titan-base.radio', text: 'Check in at the radio in the Titan base.',
      say: [[V, 'Air at last. Mostly nitrogen, thicker than at home, and minus 179 degrees. Do not open the visor to check.'], [V, 'Our mapping drone went quiet near the dry channel. It was fine, and then it was not flying.']] },
    { id: 'find', type: 'fly', points: ['titan-wreck.drone'], r: 30, hold: 4, text: 'Fly a second drone to the dry channel and hover over the lost one.', radio: [V, 'Flying is easy here. Thick air, little weight. Stopping is easy too.'],
      say: [[V, 'Standing on its legs, not smashed. It did not fall. It landed, badly.']], note: 'The drone is upright and in one piece.' },
    { id: 'drive', type: 'drive', points: ['titan-wreck.drone'], r: 16, text: 'Drive the buggy to the lost drone.' },
    { id: 'log', type: 'use', at: 'titan-wreck.drone', hold: 4, text: 'Read the flight log on the lost drone.', done: 'Battery 61 percent. Last height reading: 0 metres, for 9 seconds.', note: 'Battery 61 percent. The height sensor read 0 metres while the camera showed it was still 6 metres up.' },
    { id: 'wet', type: 'use', at: 'titan-wreck.drone', hold: 3, text: 'Look at the height sensor under the lost drone.', done: 'A drop of liquid methane hangs on the lens.', note: 'There is a drop of liquid methane on the height sensor.' },
    { id: 'why', type: 'choice', at: 'titan-wreck.drone', text: 'Decide why the drone came down, standing beside it.',
      say: [[V, 'So what happened to it?']],
      choices: [
        { text: 'The battery froze.', reply: [[V, 'It has 61 percent left and it is warm. I would like to feel like that on a Monday.']], steps: [{ id: 'again1', type: 'use', at: 'titan-wreck.drone', hold: 2, text: 'Read the battery line in the log again.', done: 'Battery 61 percent, 12 degrees.', note: 'The battery was warm and working.' }] },
        { text: 'A gust threw it down.', reply: [[V, 'Wind at the ground was under one metre per second. A strong gust here is a sigh.']], steps: [{ id: 'again2', type: 'use', at: 'titan-wreck.drone', hold: 2, text: 'Read the wind line in the log again.', done: 'Wind 0.4 metres per second.', note: 'There was almost no wind.' }] },
        { text: 'A drop on the sensor told it that it had landed, so it stopped its rotors.', ok: true, reply: [[V, 'Rain. It rained once, on the one lens that mattered.'], [V, 'Its card says "on the ground, stop the rotors". It thought it was on the ground. For a moment it was the only one who did.']] }] },
    { id: 'bring', type: 'carry', item: 'drone', from: 'titan-wreck.drone', to: 'titan-base.stores', text: 'Pick up the lost drone.', text2: 'Take the drone back to the base stores. The buggy has room.' },
    { id: 'hood', type: 'use', at: 'titan-base.stores', hold: 5, text: 'Fit a small rain hood over the height sensor, at the base stores.', done: 'Hood fitted. The drone also checks its camera now before it stops.',
      say: [[V, 'Two witnesses before it stops the rotors. That is a card I would sign.']] }
  ], reward: 'The survey drone flies again, with a hood.' },

{ id: 't2', chapter: 4, world: 'titan', title: 'The lamp that goes out', needs: ['t1'], start: 'titan-base.radio', robots: [{ id: 'tally', spot: 'titan-lamp.lamp' }, { id: 'wick', spot: 'titan-lamp.log' }], vehicles: [{ kind: 'buggy', spot: 'titan-base.stores' }, { kind: 'drone', spot: 'titan-base.stores' }],
  brief: 'The homing lamp goes dark whenever somebody comes to look at it. Ships need it lit.',
  steps: [
    { id: 'hear', type: 'talk', at: 'titan-base.radio', text: 'Answer the radio in the Titan base.', fx: { lamp: true },
      say: [[A, 'The lamp out there is our way home. The ring can bring a ship back to a lit lamp. It cannot find a dark one.'], [V, 'It burns for days. I walk over to admire it, it goes out. I walk away, it comes on. I try not to take it personally.']], note: 'The lamp goes out when a person comes near.' },
    { id: 'watch', type: 'fly', points: ['titan-lamp.lamp'], r: 25, hold: 8, text: 'Fly the drone to the lamp and hover near it. See if the lamp stays lit.', done: 'The lamp stays lit with the drone beside it.', note: 'The lamp stays lit when only a drone is near.',
      say: [[V, 'So it does not mind being watched. It minds you.']] },
    { id: 'walk', type: 'goto', at: 'titan-lamp.lamp', r: 7, foot: true, text: 'Now go to the lamp yourself and walk up to it.', done: 'The lamp goes out.', fxDone: { lamp: false } },
    { id: 'log', type: 'use', at: 'titan-lamp.log', hold: 3, text: 'Read the log at the foot of the lamp.', done: '"Lamp only: ground 98 K. Lamp and visitor: 101 K. Lamp off."', gauges: [{ label: 'Ground under lamp', value: 101, unit: 'K' }], note: 'Log: lamp alone, ground 98 K. Lamp and visitor, 101 K. Then "Lamp off".' },
    { id: 'ask', type: 'talk', at: 'robot:wick', text: 'Ask Wick, the lamp keeper, about the ground.',
      say: [[W, 'The ground is damp with methane. Warm it and it boils. Then the lamp leans, and I am asked questions.'], [W, 'You are at 300 K inside. You leak. Everybody leaks.'], [T, 'I have asked them to stop. They cannot.']], note: 'Boots and lamp both warm the ground. Damp ground bubbles and goes soft.' },
    { id: 'fix', type: 'choice', at: 'robot:wick', text: 'Tell Wick what to do. Its duty card and your notes are on the screen.', robot: 'wick',
      say: [[V, 'We need the lamp lit with people around it. What do we change?']],
      choices: [
        { text: 'Keep the lamp lit no matter what.', reply: [[W, 'Lamp lit. Ground 103 K. Ground bubbling. Lamp leaning.'], [V, 'It is pointing at a hill now. We cannot go home to a hill.']], fx: { lamp: true, alarm: true },
          steps: [{ id: 'prop', type: 'use', at: 'titan-lamp.mast', hold: 6, text: 'Straighten the leaning lamp at its mast.', done: 'The lamp stands straight. The ground is freezing hard again.', fxDone: { alarm: false, lamp: false }, note: 'With the lamp forced on, the ground went soft and it leaned.' }] },
        { text: 'Keep everybody away from the lamp.', reply: [[W, 'Yes. All people stay 30 metres away. Who changes the bulb?'], [W, 'It has failed. I am not able to change it. Nobody may come.']], fx: { lamp: false },
          steps: [{ id: 'bulb', type: 'use', at: 'titan-lamp.lamp', hold: 5, text: 'Change the bulb in the lamp yourself.', done: 'New bulb fitted. It goes out as soon as you stand still.', note: 'People have to come near the lamp to repair it.' }] },
        { text: 'Move the lamp up onto the insulated mast, away from the ground.', ok: true, reply: [[W, 'The lamp heats the air and not the ground. Then there is room for you.'], [W, 'Nobody has made room for me before. I mean for you.']], fx: { lampRaised: true } }] },
    { id: 'lift', type: 'carry', item: 'lamp head', from: 'titan-lamp.lamp', to: 'titan-lamp.mast', text: 'Take the lamp head off its low stand.', text2: 'Carry the lamp head to the insulated mast.' },
    { id: 'mount', type: 'use', at: 'titan-lamp.mast', hold: 6, text: 'Fix the lamp head on top of the mast.', done: 'Lamp lit. Ground 95 K with three visitors.', fxDone: { lamp: true, lampRaised: true }, gauges: [{ label: 'Ground under lamp', from: 101, to: 95, over: 6, unit: 'K' }],
      say: [[A, 'I can see it from orbit. Thank you. Now we can leave without worrying about the coming back part.'], [V, 'I will still worry. Quietly.']] }
  ], reward: 'The lamp stays lit. There is a way home.' },

{ id: 't3', chapter: 4, world: 'titan', title: 'The first jump', needs: ['t2'], start: 'titan-base.radio', robots: [{ id: 'tally', spot: 'titan-ship.hatch' }, { id: 'wick', spot: 'titan-lamp.log' }], vehicles: [{ kind: 'buggy', spot: 'titan-base.stores' }],
  brief: 'Load the new lamp, choose the last cargo, and leave for the nearest star.',
  steps: [
    { id: 'talk', type: 'talk', at: 'titan-base.radio', text: 'Answer the radio in the Titan base.',
      say: [[A, 'The nearest star is Proxima, 4.2 light years away. At the speed of Voyager 1, that is a trip of about 73,000 years.'], [V, 'I packed snacks for eleven minutes.'], [A, 'The ring that throws the ship only works in the cold, far from the Sun. That is why we came out here.'], [Q, 'How does it work?'], [A, 'It does. We are still arguing about the how.']] },
    { id: 'core', type: 'carry', item: 'lamp core', from: 'titan-base.stores', to: 'titan-ship.bay', text: 'Pick up the lamp core at the base stores.', text2: 'Take the lamp core to the cargo bay of the ship. Use the buggy.' },
    { id: 'last', type: 'choice', at: 'titan-ship.bay', text: 'Choose the last 40 kilograms of cargo, at the ship\'s cargo bay.', free: true,
      say: [[V, 'There are 40 kilograms left. Three people want it. You are the only one who has not asked.']],
      choices: [
        { text: 'Quist\'s seed box.', ok: true, set: { cargo: 'seeds' }, reply: [[Q, 'If nothing grows there, we can still eat them.']] },
        { text: 'A second lamp bulb.', ok: true, set: { cargo: 'bulb' }, reply: [[W, 'That is the correct answer. I am not supposed to say so.']] },
        { text: 'Letters from everyone at the four bases.', ok: true, set: { cargo: 'letters' }, reply: [[V, 'Nobody there to read them. Leave them anyway. I wrote one.']] }] },
    { id: 'wick', type: 'drive', points: ['titan-lamp.mast'], r: 25, text: 'Drive the buggy to the lamp for a last check.' },
    { id: 'lampok', type: 'talk', at: 'robot:wick', text: 'Ask Wick if the lamp will stay lit while you are away.', say: [[W, 'It will be lit when you look for it. That is what I am for.'], [T, 'Is it difficult, staying at one post?'], [W, 'Not if somebody is coming back.']] },
    { id: 'count', type: 'talk', at: 'robot:tally', text: 'Ask Tally for the crew count before you board.', say: [[T, 'Four are boarding.'], [V, 'Three, Tally. You, me and Quist. I mean, me, Quist and the engineer.'], [T, 'I count tags. I have counted them twice.'], [V, 'Fine. Four. Somebody close the door.']] },
    { id: 'jump', type: 'travel', at: 'titan-ship.hatch', to: 'proxima', mode: 'jump', text: 'Board the ship at the hatch for the first jump.' }
  ], reward: 'The crew leaves the Solar System.' },

// ---------------------------------------------------------------- chapter 5: Proxima b
{ id: 'p1', chapter: 5, world: 'proxima', title: 'Red noon', needs: ['t3'], start: 'proxima-ship.radio', robots: [{ id: 'tally', spot: 'proxima-ship.bay' }], vehicles: [{ kind: 'buggy', spot: 'proxima-ship.bay' }],
  brief: 'Take the first walk on Proxima b, mark a survey point, and get back before a flare.',
  steps: [
    { id: 'down', type: 'talk', at: 'proxima-ship.radio', text: 'Check in at the radio in the camp tent beside the ship.',
      say: [[V, 'We are down. Eleven minutes, as advertised. If we had come the ordinary way, we would be about 73,000 years late.'], [V, 'If we call home by radio, they hear it in just over four years. So nobody is going to help us today.'], [Q, 'The star looks three times as wide as the Sun, and it does not move. It may never set here.']] },
    { id: 'steps', type: 'goto', at: 'proxima-ship.bay', foot: true, text: 'Leave the tent and walk to the cargo bay of the ship.', say: [[T, 'Four arrived. I have written it down.']] },
    { id: 'soil', type: 'use', at: 'proxima-ship.bay', hold: 4, text: 'Take the first soil sample beside the cargo bay.', done: 'Rock and dust. It looks like nothing special, which is a relief.' },
    { id: 'ridge', type: 'drive', points: ['proxima-ridge.post'], r: 16, text: 'Drive the buggy to the survey point.', radio: [V, 'No map of this place exists. You are making it with the tyres.'] },
    { id: 'post', type: 'use', at: 'proxima-ridge.post', hold: 5, text: 'Set up the survey post and point it at the star.', done: 'The post is running. Ultraviolet is rising.', fxDone: { flare: 0.3 },
      say: [[Q, 'The star is about to flare. It does this. In 2016 one flare made it 68 times brighter for a while.'], [V, 'Come back to the ship, please. Hull first, sightseeing later.']] },
    { id: 'run', type: 'drive', points: ['proxima-ship.bay'], r: 16, limit: 900, text: 'Drive back to the ship before the flare gets strong.', fx: { flare: 0.6, alarm: true }, gauges: [{ label: 'Ultraviolet', from: 12, to: 80, over: 500, unit: '% of suit limit' }], failed: 'The flare peaked while you were in the open. The suit held, but only once.' },
    { id: 'hide', type: 'survive', at: 'proxima-ship.hatch', r: 14, seconds: 35, text: 'Stay beside the hatch, in the shadow of the ship, until the flare fades.', fx: { flare: 1 }, fxDone: { flare: 0, alarm: false },
      gauges: [{ label: 'Ultraviolet', from: 90, to: 8, over: 35, unit: '% of suit limit' }], radio: [T, 'I am counting everyone. I count more often when it is bright.'],
      say: [[V, 'So that is the neighbour. Bad temper, short year. It goes round in eleven days.'], [A, 'Recorded message, from before you left. "If you are hearing this, it worked. Build the lamp. Then come home."']] }
  ], reward: 'Survey post running. You know what the star can do.' },

{ id: 'p2', chapter: 5, world: 'proxima', title: 'The count', needs: ['p1'], start: 'proxima-ship.bay', robots: [{ id: 'tally', spot: 'proxima-relay.base' }], vehicles: [{ kind: 'buggy', spot: 'proxima-ship.bay' }],
  brief: 'Build the lamp, then find out why the ship will not close its hatch.',
  steps: [
    { id: 'core', type: 'carry', item: 'lamp core', from: 'proxima-ship.bay', to: 'proxima-relay.base', text: 'Take the lamp core from the cargo bay.', text2: 'Take the lamp core to the lamp base. The buggy can carry it.', fx: { hatch: 'open', tag: 'tally' } },
    { id: 'fit', type: 'use', at: 'proxima-relay.base', hold: 6, text: 'Lower the lamp core into its base.', done: 'The core is in place.' },
    { id: 'light', type: 'use', at: 'proxima-relay.switch', hold: 3, text: 'Switch the lamp on.', done: 'The lamp is lit.', fxDone: { relay: 1, tallyAt: 'relay' },
      say: [[V, 'A light at another star, and we put it there. I had something prepared. I have forgotten it.'], [V, 'It drifts. Somebody has to trim it by hand every day, or it goes dark in a week. That is Tally\'s new post.'], [T, 'I stay at the post I am given. It is my second duty.']], note: 'The lamp goes dark in a week without a keeper. Tally\'s post is the lamp.' },
    { id: 'back', type: 'drive', points: ['proxima-ship.bay'], r: 16, text: 'Drive the buggy back to the ship.' },
    { id: 'close', type: 'use', at: 'proxima-ship.hatch', hold: 3, text: 'Close the ship hatch.', done: 'The hatch shuts. Then it opens again.', say: [[V, 'I shut it twice. It opens itself. We are not leaving with a door open, I am quite firm on that.']], note: 'The hatch opens again each time it is shut.' },
    { id: 'panel', type: 'use', at: 'proxima-ship.radio', hold: 3, text: 'Read the hatch log at the radio in the camp tent.', done: 'Log: "Crew aboard 3 of 4. Hatch held open by Tally."', note: 'Log: "Crew aboard 3 of 4. Hatch held open by Tally."' },
    { id: 'fix', type: 'choice', at: 'proxima-ship.radio', text: 'Decide what to tell Tally, at the radio in the camp tent. Its duty card is on the screen.', robot: 'tally',
      say: [[Q, 'Three of four. I am here, Vask is here, you are here. Who are we missing?']],
      choices: [
        { text: 'Count again.', reply: [[T, 'Three aboard. Four arrived. I have now counted eleven times.']], steps: [{ id: 'recount', type: 'use', at: 'proxima-ship.radio', hold: 3, text: 'Read the crew list at the radio in the camp tent.', done: 'Four crew tags. The fourth was first used on the Moon.', note: 'The list counts tags, not people. The fourth tag comes from the Moon.' }] },
        { text: 'Forget the count and close the hatch.', reply: [[T, 'Yes. The count is off. Closing.'], [V, 'I am outside. I am outside the hatch. Hello.'], [T, 'Without the count, I had no reason to mention it.']], fx: { hatch: 'shut', alarm: true },
          steps: [{ id: 'open', type: 'use', at: 'proxima-ship.hatch', hold: 4, text: 'Open the hatch and let Vask in.', done: 'Vask is aboard and is not talking to anyone.', fxDone: { hatch: 'open', alarm: false }, note: 'The count is what stops the ship from leaving people behind.' }] },
        { text: 'Ask Tally who is missing.', ok: true, reply: [[T, 'I am.'], [V, 'The tag. The crate, on the Moon. I said to put it on the robot.'], [T, 'My second duty says stay. My first duty says no crew is left behind. The first one wins, so I hold the door.'], [T, 'I did not know which of them was me.']] }] },
    { id: 'goto', type: 'drive', points: ['proxima-relay.base'], r: 20, text: 'Drive to the lamp to talk with Tally in person.', radio: [V, 'We could order it from here. I would rather you went.'] },
    { id: 'end', type: 'choice', at: 'proxima-relay.switch', text: 'Talk to Tally at the lamp and decide what happens now.', robot: 'tally', free: true,
      say: [[T, 'If I stay, the lamp stays lit, and other ships can find this place.'], [T, 'If I come, nobody was left behind. The lamp goes dark, and the next ship aims at nothing, as you did.'], [T, 'You write the cards. But I would like to be asked.'], [V, 'Both are allowed. We talked about it. It is your card.']],
      choices: [
        { text: 'Stay, as crew. We write down the day we come back for you.', ok: true, set: { ending: 'lamp' }, reply: [[T, 'Then I am not left behind. I am posted. That is a different word.'], [T, 'Please write the day on the card. In ink.']], fx: { tallyAt: 'relay', relay: 1 },
          steps: [
            { id: 'ink', type: 'use', at: 'proxima-relay.base', hold: 4, text: 'Write the return date on Tally\'s card at the lamp base.', done: '"Back in one year. Crew of four." Signed by three.' },
            { id: 'ride', type: 'drive', points: ['proxima-ship.bay'], r: 16, text: 'Drive back to the ship. The lamp stays lit behind you.', radio: [T, 'Three aboard. One at the post. Four. You may close the door.'], fx: { hatch: 'shut' } },
            { id: 'leave', type: 'travel', at: 'proxima-ship.hatch', to: 'titan', mode: 'jump', text: 'Board the ship at the hatch and jump home.', say: [[W, 'You are back. The lamp was lit.'], [A, 'We see yours too. Three crews have asked to go. I told them to bring something for Tally.'], [V, 'Ink. It will want more ink.']] }] },
        { text: 'Come home with us. Switch off the lamp.', ok: true, set: { ending: 'home' }, reply: [[T, 'Four arrived. Four are leaving.'], [T, 'I will switch it off myself. It was a good post for a day.']], fx: { tallyAt: 'ship' },
          steps: [
            { id: 'off', type: 'use', at: 'proxima-relay.switch', hold: 4, text: 'Switch the lamp off with Tally.', done: 'The lamp goes dark.', fxDone: { relay: 0 } },
            { id: 'ride', type: 'drive', points: ['proxima-ship.bay'], r: 16, text: 'Drive back to the ship. Tally rides with you.', radio: [T, 'Four aboard. You may close the door.'], fx: { hatch: 'shut' } },
            { id: 'leave', type: 'travel', at: 'proxima-ship.hatch', to: 'titan', mode: 'jump', text: 'Board the ship at the hatch and jump home.', say: [[W, 'You are back. All of you. The lamp was lit.'], [A, 'The light you made there is still on its way. We will see it in a little over four years. Then it will go out.'], [V, 'By then we will have built one that can look after itself. Tally has opinions about the design.']] }] }] }
  ], reward: 'The first crew has been to another star and back.' }
];

// ---------------------------------------------------------------- engine
const asList = v => !v ? [] : Array.isArray(v) ? v : Object.values(v);
const pages = say => { const o = []; for (const [speaker, line] of say || []) { const l = o[o.length - 1]; if (l && l.speaker === speaker && l.lines.length < 3) l.lines.push(line); else o.push({ speaker, lines: [line] }); } return o; };
const NAMES = { quad: 'the quad', buggy: 'the buggy', drone: 'the drone', drive: 'the quad or buggy' };
const cap = s => s[0].toUpperCase() + s.slice(1);

// Where a target is now: 'site.spot', 'robot:id' or [x, z]. Returns { x, z, r } or null.
G.storyTarget = (at, ctx, step) => {
  if (Array.isArray(at)) return { x: at[0], z: at[1], r: 3 };
  if (at.startsWith('robot:')) {
    const id = at.slice(6), r = asList(ctx.robots).find(q => q.id === id);
    if (r) return { x: r.x, z: r.z, r: 3 };
    if (step?.atSpot) return G.storyTarget(step.atSpot, ctx);
    const w = ctx.walker; return w ? { x: w.x, z: w.z, r: 3 } : null;    // a robot that is not there must never block the story
  }
  const id = G.STORY_BIND[at] || at;
  const s = asList(ctx.spots).find(q => q.id === id || `${q.siteId}.${q.id}` === id);
  if (s) return { x: s.x, z: s.z, r: max(2.5, s.r || 0) };
  const site = (G.SITES?.[ctx.world] || []).find(q => q.id === id.split('.')[0]);
  return site ? { x: site.x, z: site.z, r: site.r || 5 } : null;
};

// Clear ground outside for each vehicle of a mission: [{ kind, x, z, yaw }]. sites = G.sitesData(world, data).
G.storyParking = (def, data, sites) => {
  const out = [], half = (data.HALF || 1536) - 60;
  for (const v of def.vehicles) {
    const c = G.storyTarget(v.spot, { world: def.world, spots: sites.spots }), need = v.kind === 'drone' ? 5 : 3.2; let best = null;
    for (let r = 6; r < 90 && !best; r += 1.5) for (let k = 0; k < 24 && !best; k++) {
      const a = k * Math.PI / 12, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (Math.abs(x) > half || Math.abs(z) > half || sites.inside(x, z)) continue;
      if (sites.solids(x, z, need).length || data.rocks(x, z, need).length || out.some(o => hypot(o.x - x, o.z - z) < 7)) continue;
      const h = (u, w) => data.ground(x + u, z + w); if (max(Math.abs(h(2, 0) - h(-2, 0)), Math.abs(h(0, 2) - h(0, -2))) > 1) continue;
      best = { kind: v.kind, x, z, yaw: Math.atan2(-(x - c.x), -(z - c.z)) };           // facing away from the building
    }
    if (best) out.push(best);
  }
  return out;
};

class Mission {
  constructor(def, ctx) {
    this.def = def; this.ctx = ctx;
    Object.assign(this, { i: 0, k: -1, j: 0, t: 0, held: 0, p: 0, holding: false, got: false, page: -1, talk: '', tried: [], flags: {}, fx: {}, notes: [], gset: [], gdef: null, radio: null, toast: null,
      travel: null, state: 'active', why: '', time: 0, checkpoint: null, objective: null });
    this.enter(); this.look();
  }
  get cur() { const s = this.def.steps[this.i]; return !s ? null : this.k >= 0 ? s.choices[this.k].steps[this.j] : s; }
  get stepId() { return this.cur ? `${this.i}${this.k >= 0 ? `.${this.k}.${this.j}` : ''}` : 'end'; }
  get carrying() { const s = this.cur; return s?.type === 'carry' && this.got ? s.item : null; }
  say(speaker, text) { this.radio = { speaker, text, n: (this.radio?.n || 0) + 1 }; }
  enter() {
    const s = this.cur; this.tour = s?.type === 'tour' ? this.newTour() : null; Object.assign(this, { t: 0, held: 0, p: 0, holding: false, got: false, page: -1, talk: '', travel: null });
    if (!s) { this.state = 'done'; return; }
    if (s.fx) Object.assign(this.fx, s.fx);
    if (s.gauges) { this.gdef = s.gauges; this.gset = []; }
    if (s.radio) this.say(...s.radio);
  }
  newTour() { const c = this.ctx; return c.data && G.makeTour ? G.makeTour({ data: c.data, sites: c.sites || G.sitesData(this.def.world, c.data), seed: this.def.seed || 7 }) : null; }
  target() {
    const s = this.cur; if (!s) return null; if (this.tour) { const o = this.tour.objective; return { x: o.x, z: o.z, r: 14 }; }
    const at = s.points ? s.points[min(this.p, s.points.length - 1)] : s.type === 'carry' ? (this.got ? s.to : s.from) : s.at;
    return at ? G.storyTarget(at, this.ctx, s) : null;
  }
  who() { const c = this.ctx; return c.mode === 'walk' || !c.vehicle ? c.walker : c.vehicle; }
  look() {                                                   // objective, prompt and hint
    const s = this.cur, c = this.ctx; this.prompt = null;
    if (!s) { this.objective = { text: 'Mission complete.', x: null, z: null, y: null, distance: 0, prompt: null, hint: null, hold: 1 }; return; }
    if (this.tour) { const o = this.tour.objective; this.prompt = c.mode === 'walk' ? this.tour.prompt : null; this.near = o.distance < 16; this.objective = { ...o, text: this.tour.i || this.tour.state !== 'gather' || this.near ? o.text : s.text, prompt: this.prompt, hint: null, hold: 0 }; return; }
    const g = this.target(), me = this.who(), d = g && me ? hypot(me.x - g.x, me.z - g.z) : 0;
    const reach = s.r && !['use', 'talk', 'carry', 'choice', 'travel'].includes(s.type) ? s.r : (g?.r || 3) + 1.5;
    this.near = !g || d <= reach; let hint = null;
    if (s.type === 'drive' && (c.mode !== 'drive')) hint = c.mode === 'fly' ? 'Land the drone and get on the vehicle first.' : 'Get on ' + NAMES.drive + ' first.';
    else if (s.type === 'fly' && c.mode !== 'fly') hint = 'Take the drone controller first.';
    else if (this.near && (s.foot || ['use', 'talk', 'carry', 'choice', 'travel'].includes(s.type))) {
      if (c.mode !== 'walk') hint = c.mode === 'fly' ? 'Land the drone and put the controller away first.' : 'Get off the vehicle first.';
      else if (s.type === 'talk') this.prompt = s.at.startsWith('robot:') ? 'Talk to ' + cap(s.at.slice(6)) : 'Answer the radio';
      else if (s.type === 'use') this.prompt = s.hold ? 'Work on it' : 'Use it';
      else if (s.type === 'carry') this.prompt = (this.got ? 'Put down the ' : 'Pick up the ') + s.item;
      else if (s.type === 'choice') this.prompt = 'Decide';
      else if (s.type === 'travel') this.prompt = 'Board the ship';
    }
    if (this.holding) this.prompt = null;
    if (s.type === 'survive' && !this.near) hint = 'Go back to the marker. The wait is paused.';
    const hold = s.type === 'survive' ? min(1, this.t / s.seconds) : s.hold ? min(1, this.held / s.hold) : 0;
    this.objective = { text: (s.type === 'carry' && this.got) || (s.type === 'fly' && this.p > 0) ? s.text2 || s.text : s.text, x: g ? g.x : null, z: g ? g.z : null,
      y: g && c.data?.ground ? c.data.ground(g.x, g.z) : null, distance: d, prompt: this.dialog ? null : this.prompt, hint, hold };
  }
  get gauges() {
    const o = (this.gdef || []).map(g => ({ label: g.label, unit: g.unit, value: g.from === undefined ? g.value : g.from + (g.to - g.from) * min(1, (this.gt || 0) / g.over) }));
    for (const g of this.gset) { const k = o.findIndex(q => q.label === g.label); if (k >= 0) o[k] = { ...g }; else o.push({ ...g }); }
    return o;
  }
  get dialog() {
    if (this.tour) { const d = this.tour.dialog; return d ? { ...d, notes: null, duties: null } : null; }
    if (this.page < 0 || this.state !== 'active') return null;
    const s = this.cur, ps = this.pages(), p = ps[this.page]; if (!p) return null;
    const ask = this.talk === 'ask' && this.page === ps.length - 1;
    return { speaker: p.speaker, lines: p.lines, choices: ask ? s.choices.map((c, i) => ({ text: c.text, tried: this.tried.includes(`${this.stepId}:${i}`) })) : null,
      notes: this.talk === 'ask' && !s.free ? [...this.notes] : null, duties: s.robot ? { name: cap(s.robot), list: G.DUTIES[s.robot] } : null };
  }
  pages() { const s = this.cur; return pages(this.talk.startsWith('reply') ? s.choices[+this.talk.slice(5)].reply : s.say); }
  step(dt, ctx) {
    if (ctx) this.ctx = ctx;
    if (this.state !== 'active') return this;
    const s = this.cur, c = this.ctx; this.time += dt;
    if (s.type === 'tour') { const me = this.who(); if (!this.tour) this.tour = this.newTour(); this.tour.step(dt, me); if (this.tour.state === 'done' && !this.tour.line) { const t = this.tour; this.advance(); this.tour = t; } this.look(); return this; }
    if (c.walker?.state === 'down') { this.state = 'failed'; this.why = c.walker.why || 'You fell.'; return this; }
    if (this.travel) { this.look(); return this; }
    if (this.dialog) { this.look(); return this; }          // clocks stand still while somebody talks
    this.gt = (this.gt || 0) + dt;
    if (s !== this.gs) { this.gs = s; if (s.gauges) this.gt = 0; }
    this.look();
    if (s.limit) { this.t += dt; if (this.t > s.limit) { this.state = 'failed'; this.why = s.failed || 'Time ran out.'; return this; } }
    switch (s.type) {
      case 'goto': if (this.near && (!s.foot || c.mode === 'walk')) this.finish(); break;
      case 'drive': if (this.near && c.mode === 'drive' && ++this.p >= s.points.length) this.finish(); break;
      case 'fly': if (c.mode === 'fly' && this.near && c.vehicle?.state !== 'crashed') { this.held += dt; if (this.held >= (s.hold || 0)) { this.held = 0; if (++this.p >= s.points.length) this.finish(); } } else this.held = 0; break;
      case 'survive': if (this.near) { this.t += dt; if (this.t >= s.seconds) this.finish(); } break;
      case 'use': if (this.holding) { if (!this.near || c.mode !== 'walk') { this.holding = false; this.held = 0; } else if ((this.held += dt) >= (s.hold || 0)) this.finish(); } break;
      case 'choice': if (!s.at && this.page < 0) { this.talk = 'ask'; this.page = 0; } break;
    }
    if (c.walker) c.walker.carrying = this.carrying;
    this.look(); return this;
  }
  interact() {
    if (this.state !== 'active' || this.travel) return false;
    if (this.dialog) { if (!this.dialog.choices) this.choose(0); return true; }
    if (this.tour) { const r = this.tour.interact(); this.look(); return r; }
    this.look(); const s = this.cur; if (!this.prompt) return false;
    if (s.type === 'talk') { this.talk = 'say'; this.page = 0; }
    else if (s.type === 'use') { this.holding = true; if (!s.hold) this.finish(); }
    else if (s.type === 'carry') { if (this.got) this.finish(); else this.got = true; if (this.ctx.walker) this.ctx.walker.carrying = this.carrying; }
    else if (s.type === 'choice') { this.talk = 'ask'; this.page = 0; }
    else if (s.type === 'travel') this.travel = { from: this.def.world, to: s.to, mode: s.mode };
    this.look(); return true;
  }
  choose(i = 0) {
    const d = this.dialog; if (!d) return false;
    if (this.tour) { const r = this.tour.choose(i); this.look(); return r; }
    if (d.choices) {
      const s = this.cur, c = s.choices[i]; if (!c) return false;
      const key = `${this.stepId}:${i}`; if (!this.tried.includes(key)) this.tried.push(key);
      if (c.set) Object.assign(this.flags, c.set);
      if (c.fx) Object.assign(this.fx, c.fx);
      if (c.gaugeSet) this.gset.push(c.gaugeSet);
      this.talk = 'reply' + i; this.page = 0;
    } else if (++this.page >= this.pages().length) {
      this.page = -1;
      if (this.talk.startsWith('reply')) {
        const k = +this.talk.slice(5), c = this.cur.choices[k];
        if (c.steps?.length) { this.k = k; this.j = 0; this.enter(); } else if (c.ok) this.advance(); else { this.talk = ''; }
      } else this.advance();
    }
    this.look(); return true;
  }
  finish() {                                                 // the action is done: closing talk first, then the next step
    const s = this.cur; this.holding = false;
    if (s.done) { this.toast = { text: s.done, n: (this.toast?.n || 0) + 1 }; }
    if (s.say && s.type !== 'talk' && s.type !== 'choice') { this.apply(); this.talk = 'say'; this.page = 0; } else this.advance();
  }
  apply() { const s = this.cur; if (s.fxDone) Object.assign(this.fx, s.fxDone); if (s.note && !this.notes.includes(s.note)) this.notes.push(s.note); }
  advance() {
    this.apply(); const g = this.target(), s = this.def.steps[this.i]; if (g) this.checkpoint = [g.x, g.z];
    if (this.k >= 0) { const c = s.choices[this.k]; if (++this.j >= c.steps.length) { this.k = -1; this.j = 0; if (c.ok) this.i++; } } else this.i++;
    if (this.ctx.walker) this.ctx.walker.carrying = null;
    this.enter();
  }
  arrive() {                                                 // the trip is over and the new world is loaded
    if (!this.travel) return false; const s = this.cur; this.travel = null;
    if (s.say) { this.talk = 'say'; this.page = 0; } else this.advance();
    this.look(); return true;
  }
  retry() { if (this.state !== 'failed') return false; this.state = 'active'; this.why = ''; this.enter(); this.look(); return true; }
  save() { const o = { id: this.def.id, v: 1 }; for (const k of KEEP) o[k] = this[k] === undefined ? null : this[k]; if (this.tour) o.tour = this.tour.save(); return JSON.parse(JSON.stringify(o)); }
  load(o) {
    if (!o || o.id !== this.def.id) return false; o = JSON.parse(JSON.stringify(o));
    for (const k of KEEP) if (k in o) this[k] = o[k];
    this.tour = o.tour ? this.newTour() : null; if (this.tour) this.tour.load(o.tour);
    this.gs = this.cur; if (this.ctx.walker) this.ctx.walker.carrying = this.carrying;
    this.look(); return true;
  }
}
const KEEP = ['i', 'k', 'j', 't', 'held', 'p', 'holding', 'got', 'page', 'talk', 'tried', 'flags', 'fx', 'notes', 'gset', 'gdef', 'gt', 'radio', 'toast', 'travel', 'state', 'why', 'time', 'checkpoint'];
G.makeMission = (def, ctx) => new Mission(typeof def === 'string' ? G.MISSIONS.find(m => m.id === def) : def, ctx);
}
