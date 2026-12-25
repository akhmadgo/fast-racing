// Story text and progress. Pure: runs in Node. Progress is kept in localStorage key planetgame.story.v1.
//   G.STORY   { title, opening, chapters, people, robots, endings, finds, sources, estimates, fiction }
//   G.Story   load(), save(), mission(id), available() -> [mission defs you can start; optional ones have def.optional], replay() -> optional ones already unlocked, played or not, done(id), complete(mission) -> { unlocked, chapterEnd, ending },
//             keep(mission) stores a mission in progress, resume(ctx) -> mission or null, near(world, x, z, r = 6) -> find or null,
//             collect(world, x, z) -> find or null (new ones only), found(world) -> { got, of, next }, place(world, data, sites) once per loaded world, ending() -> ending or null, reset()
{
globalThis.G ??= {};
const { hypot } = Math, L = (label, url) => ({ label, url });
const S = {
  blm: L('Bureau of Land Management: Imperial Sand Dunes', 'https://www.blm.gov/visit/imperial-sand-dunes'),
  creosote: L('National Park Service: creosote bush', 'https://www.nps.gov/jotr/learn/nature/creosote.htm'),
  tyres: L('National Park Service: tips for beach driving', 'https://www.nps.gov/calo/planyourvisit/tips-for-beach-driving.htm'),
  fender: L('National Air and Space Museum: duct tape auto repair on the Moon', 'https://airandspace.si.edu/stories/editorial/duct-tape-auto-repair-moon'),
  orange: L('US Geological Survey: Apollo 17 orange soil', 'https://www.usgs.gov/publications/apollo-17-orange-soil-and-meteorite-impact-liquid-lava'),
  slide: L('Lunar Reconnaissance Orbiter Camera: South Massif landslide', 'https://lroc.im-ldi.com/images/1005'),
  lrv: L('NASA NSSDC: the Apollo Lunar Roving Vehicle', 'https://nssdc.gsfc.nasa.gov/planetary/lunar/apollo_lrv.html'),
  moon: L('NASA: Moon facts', 'https://science.nasa.gov/moon/facts/'),
  yield: L('NASA: oxygen yield of the Taurus-Littrow deposit', 'https://ntrs.nasa.gov/citations/20140013302'),
  shield: L('Lunar soil as a shield against solar protons', 'https://www.osti.gov/biblio/21049474'),
  lake: L('NASA JPL: Jezero Crater\'s watery past', 'https://www.jpl.nasa.gov/news/nasas-perseverance-sheds-more-light-on-jezero-craters-watery-past/'),
  sound: L('NASA JPL: sounds of Mars', 'https://www.jpl.nasa.gov/news/what-sounds-captured-by-nasas-perseverance-rover-reveal-about-mars/'),
  sunset: L('NASA JPL: sundown on Mars', 'https://www.jpl.nasa.gov/news/nasas-curiosity-rover-views-serene-sundown-on-mars/'),
  heli: L('Smithsonian Magazine: last flight of the Mars helicopter', 'https://www.smithsonianmag.com/smart-news/nasa-ingenuity-mars-helicopter-taken-final-flight-180983667/'),
  storm: L('National Geographic: the 2018 storm and the rover', 'https://www.nationalgeographic.com/science/article/mars-rover-opportunity-dust-storm-nasa-space-science'),
  storm2: L('Planetary Society: rover power, June 2018', 'https://www.planetary.org/articles/06-mer-update-opportunity-dust-storm-sleep'),
  iron: L('Cornell: iron deficiency in greenhouse leafy greens', 'https://cea.cals.cornell.edu/files/2019/06/Fe-Def-Spr2016.pdf'),
  mobile: L('Michigan State University Extension: which leaves show it first', 'https://www.canr.msu.edu/news/knowing_nutrient_mobility_is_helpful_in_diagnosing_plant_nutrient_deficienc'),
  titan: L('NASA: Titan facts', 'https://science.nasa.gov/saturn/moons/titan/facts/'),
  rain: L('Astronomy magazine: raindrops on Titan', 'https://www.astronomy.com/science/how-big-would-methane-raindrops-be-on-titan/'),
  probe: L('NASA JPL: how the probe landed on Titan', 'https://www.jpl.nasa.gov/news/bounce-skid-wobble-how-huygens-landed-on-titan/'),
  damp: L('Universe Today: Titan ground like soft, damp sand', 'https://www.universetoday.com/articles/titans-surface-the-consistency-of-soft-damp-sand'),
  titanAir: L('ESA: temperature and pressure on the way down to Titan', 'https://sci.esa.int/web/cassini-huygens/-/55222-science-highlights-from-huygens-1-profiling-the-atmosphere-of-titan'),
  prox: L('European Southern Observatory: Proxima b', 'https://www.eso.org/public/news/eso1629/'),
  proxW: L('Wikipedia: Proxima Centauri b', 'https://en.wikipedia.org/wiki/Proxima_Centauri_b'),
  flare: L('Howard and others 2018: a flare from Proxima bright enough to see', 'https://arxiv.org/abs/1804.02001'),
  far: L('NASA Goddard: the nearest star', 'https://imagine.gsfc.nasa.gov/features/cosmic/nearest_star_info.html')
};
const F = (id, world, x, z, title, text, src, label = 'measured') => ({ id, world, x, z, r: 6, title, text, label, url: S[src].url, source: S[src].label });

G.STORY = {
  title: 'A lamp at the far end',
  opening: 'A small crew wants to put a lamp on a planet of another star, so that later ships have something to aim at. You are the duty engineer. The robots do what their cards say. Your job is to read the cards.',
  chapters: [
    { n: 1, world: 'earth', title: 'The desert', text: 'Training at a sand-dune camp in California.' },
    { n: 2, world: 'moon', title: 'The valley', text: 'Oxygen, soil and a robot with a strict idea of who is a person.' },
    { n: 3, world: 'mars', title: 'The farm', text: 'A dust storm, a slow leak and yellow lettuce.' },
    { n: 4, world: 'titan', title: 'The way home', text: 'A lamp in thick orange air, and the last stop before the jump.' },
    { n: 5, world: 'proxima', title: 'The far end', text: 'A world nobody has mapped, and one crew member too many.' }
  ],
  people: [
    { id: 'vask', name: 'Ilse Vask', role: 'Pilot and trainer. Travels with you.' }, { id: 'adair', name: 'Nomvula Adair', role: 'Expedition lead. Usually on the radio.' },
    { id: 'quist', name: 'Oren Quist', role: 'Runs the Mars farm. Joins the crew after Mars.' }
  ],
  robots: [['tally', 'Tally', 'Carries boxes and counts the crew.'], ['bracket', 'Bracket', 'Moves soil on the Moon.'], ['kettle', 'Kettle', 'Looks after the Mars farm.'], ['wick', 'Wick', 'Keeps the lamp on Titan.']].map(([id, name, role]) => ({ id, name, role, get duties() { return G.DUTIES[id]; } })),
  endings: {
    lamp: { title: 'The lamp stays lit', text: 'Tally keeps the lamp at Proxima b, as crew, with a return date on its card. A year later three more ships aim at the light and arrive where they meant to. The first one brings ink.' },
    home: { title: 'Nobody left behind', text: 'The whole crew comes home, all four tags. For four years nothing changes in the sky. Then a very faint light appears beside Proxima, stays for a day, and goes out. Tally watches it and says the count was right.' }
  },
  // one more line for the ending, from the cargo chosen before the jump
  cargo: { seeds: 'Quist left the seed box in the shade of the camp. Nobody expects much. He asks about it every week.', bulb: 'The spare bulb is on a shelf at the far lamp. Wick asked for the shelf number and wrote it down.', letters: 'The letters are in the camp tent, unopened. Vask will not say what hers was about.' },
  finds: [
    F('sand', 'earth', 447, 624, 'Sand from a lake', 'This sand blew here from the shores of an ancient lake. The dunes run for more than 40 miles and often stand 300 feet high.', 'blm'),
    F('bush', 'earth', -297, 14, 'A small old bush', 'A creosote bush only one foot tall may already be ten years old. Old ones spread into rings, all grown from a single seed.', 'creosote'),
    F('tyre', 'earth', 87, 526, 'Half-flat tyre track', 'Somebody let air out of their tyres here. Park rangers tell drivers to do that before going onto sand.', 'tyres'),
    F('fender', 'moon', 109, 246, 'A bent mudguard', 'In this valley in 1972, a crew broke a mudguard and got covered in dust. They made a new one from four maps and tape.', 'fender'),
    F('orange', 'moon', -301, -321, 'Orange soil', 'The last crew to walk here found orange soil in this valley. It is tiny beads of titanium-rich glass from a volcanic eruption.', 'orange'),
    F('slide', 'moon', 403, 482, 'Pale ground', 'A landslide from the mountain to the south left pale ground in this valley. Samples from it had lain in the open for about 110 million years.', 'slide'),
    F('range', 'moon', 531, -457, 'Old distance marker', 'The crew that landed in this valley in 1972 drove an electric car up to 7.6 km from their lander, and got back every time.', 'lrv'),
    F('lake', 'mars', -446, 736, 'Layered stones', 'This crater once held a lake. A river built a delta here, and the water level rose and fell by tens of yards before it dried up.', 'lake'),
    F('sound', 'mars', -100, 737, 'A loose tent peg, tapping', 'Sound is slower here than on Earth: about 240 metres a second for low notes and 250 for high ones. High notes reach you first.', 'sound'),
    F('blue', 'mars', 697, 61, 'A bench facing west', 'Sunsets on Mars are blue near the Sun. The dust in the air is the right size to let blue light through a little better than red.', 'sunset'),
    F('blade', 'mars', 83, 515, 'A broken rotor blade', 'The first helicopter on Mars was built for about five flights and made 72. Rotor damage in a rough landing ended the last one.', 'heli'),
    F('coffee', 'titan', -133, -272, 'Dark sand', 'Titan has dunes of dark grains that may look something like coffee grounds. They are not rock. They are rich in carbon, like soot or tar.', 'titan'),
    F('drop', 'titan', 431, 364, 'A slow raindrop', 'The largest methane raindrops here are bigger than any on Earth but fall at only 1.6 metres a second, about as fast as snowflakes.', 'rain'),
    F('hole', 'titan', -173, 349, 'A shallow dent', 'A probe landed on Titan in 2005. It made a hole 12 cm deep, bounced out and slid 30 to 40 cm. The ground was like soft, damp sand.', 'probe'),
    F('ice', 'titan', 425, 94, 'A stone of ice', 'It is about minus 179 degrees here. Water ice is so hard at that temperature that it does the job of rock.', 'titan'),
    F('year', 'proxima', 109, -159, 'A calendar scratched on a crate', 'A year on Proxima b lasts 11.2 days. It is about 7 million km from its star, much closer than Mercury is to the Sun.', 'prox'),
    F('flash', 'proxima', -565, -505, 'A bleached flag', 'In March 2016 a flare made Proxima about 68 times brighter for a short time. From Earth it was only just possible to see it by eye.', 'flare'),
    F('slow', 'proxima', -174, 8, 'A coin for the slow way', 'At the speed of the Voyager 1 probe, the trip from the Sun to Proxima would take over 73,000 years. Light needs just over four.', 'far')
  ],
  sources: Object.values(S),
  estimates: [
    'Soil values at markers A, B and C are round numbers typical of dark and pale Moon soil. They are not measurements of these spots.',
    'Farm pressures, power shares, battery levels and ground temperatures in the missions are plausible engineering numbers made up for the story.',
    'Half a metre of soil weighs about 75 to 90 grams above each square centimetre. A study found that about 30 reduces the dose from strong solar proton bursts below the monthly crew limit.',
    'Repairs, cleaning and waiting are much shorter than in real life.',
    'Nobody has shown that methane rain would block a drone sensor, or that a lamp would tilt on Titan. A landed probe did warm the ground there enough to release methane.'
  ],
  fiction: ['The ring that throws ships between stars, and the rule that it needs a lamp to aim at.', 'The ground of Proxima b. Nobody has seen it, and nobody knows if it has air.', 'The bases, crews and robots.']
};

const KEY = 'planetgame.story.v1', fresh = () => ({ v: 1, done: {}, flags: {}, finds: {}, current: null });
let st = fresh();
const store = { get() { try { return globalThis.localStorage?.getItem(KEY); } catch { return null; } }, set(v) { try { globalThis.localStorage?.setItem(KEY, v); } catch { /* private mode: progress lasts until the page closes */ } } };
G.Story = {
  get state() { return st; },
  load() { st = fresh(); try { const o = JSON.parse(store.get() || 'null'); if (o && o.v === 1) for (const k of ['done', 'flags', 'finds', 'current']) if (o[k] && typeof o[k] === 'object') st[k] = o[k]; } catch { /* unreadable save: start again */ } return st; },
  save() { store.set(JSON.stringify(st)); },
  mission: id => G.MISSIONS.find(m => m.id === id) || null,
  done: id => !!st.done[id],
  open: m => !!G.ALL_OPEN || m.needs.every(n => st.done[n]),
  available() { return G.MISSIONS.filter(m => !st.done[m.id] && this.open(m)); },
  replay() { return G.MISSIONS.filter(m => m.optional && this.open(m)); },
  complete(mission) {
    if (mission.state !== 'done') return null; const d = mission.def, was = new Set(this.available().map(m => m.id));
    st.done[d.id] = { time: Math.round(mission.time) }; Object.assign(st.flags, mission.flags); st.current = null; this.save();
    return { unlocked: this.available().filter(m => !was.has(m.id)), chapterEnd: G.MISSIONS.filter(m => m.chapter === d.chapter && !m.optional).every(m => st.done[m.id]) ? G.STORY.chapters[d.chapter - 1] : null, ending: mission.flags.ending ? this.ending() : null };
  },
  keep(mission) { if (mission.state === 'done') return; st.current = mission.save(); this.save(); },
  resume(ctx) { const o = st.current, d = o && this.mission(o.id); if (!d) return null; const m = G.makeMission(d, ctx); return m.load(o) ? m : null; },
  near: (world, x, z, r = 6) => G.STORY.finds.find(f => f.world === world && hypot(f.x - x, f.z - z) <= r) || null,
  collect(world, x, z) { const f = this.near(world, x, z); if (!f || st.finds[f.id]) return null; st.finds[f.id] = 1; this.save(); return f; },
  // call once after a world is loaded: moves its finds to the nearest open, walkable ground, away from buildings
  place(world, data, sites) {
    const ok = (x, z) => Math.abs(x) < 1300 && Math.abs(z) < 1300 && !data.rocks(x, z, 1.5).length && sites.spots.every(s => hypot(s.x - x, s.z - z) > 28) && [[2, 0], [0, 2]].every(([a, b]) => Math.abs(data.ground(x + a, z + b) - data.ground(x - a, z - b)) < 1.2);
    for (const f of G.STORY.finds) { if (f.world !== world) continue; f.home ??= [f.x, f.z]; let hit = false; for (let r = 0; r < 200 && !hit; r += 4) for (let k = 0; k < (r ? 16 : 1); k++) { const x = f.home[0] + Math.sin(k * Math.PI / 8) * r, z = f.home[1] + Math.cos(k * Math.PI / 8) * r; if (ok(x, z)) { f.x = x; f.z = z; hit = true; break; } } }
    return G.STORY.finds.filter(f => f.world === world);
  },
  found(world) { const a = G.STORY.finds.filter(f => !world || f.world === world); return { got: a.filter(f => st.finds[f.id]).length, of: a.length, next: a.find(f => !st.finds[f.id]) || null }; },
  ending() { const e = G.STORY.endings[st.flags.ending]; return e ? { ...e, text: e.text + (st.flags.cargo ? ' ' + G.STORY.cargo[st.flags.cargo] : '') } : null; },
  reset() { st = fresh(); this.save(); }
};
}

// ================================================================ the tour
// G.makeTour({ data, sites, seed, ship?, env? }) -> tour. Needs js/walker.js: people are G.makeWalker walkers moved by G.stepCrowd. Pure and seeded. data: world data with buildings merged in. sites: G.sitesData('moon', data).
//   tour.step(dt, player{x,y,z,vx,vz})   any dt, split into physics steps of 1/120 s. The player is only avoided, never moved. people walk, look, talk. The guide waits when the player is far away. Nothing can fail.
//   tour.people                  [{ id, name, job, guide, color, x, y, z, yaw, speed, look:{x,z}|null, talking, act:'stand'|'walk'|'point'|'raise'|'nod' }]  first one is the guide
//     to draw one: fig = G.makePerson({ ...person.figure, suit: person.suited }), then fig.update(person.walker, dt) each frame. person.suited changes in an
//     airlock (indoor clothes inside, pressure suit outside), and person.walker is a new object then: read it each frame and make the figure again.
//     walker.gesture ('talk'|'point'|'nod'|null) and walker.lookAt {x,y,z} are set here.
//   tour.actors                  robots in the show: [{ id, x, y, z, yaw, carrying, task }]
//   tour.line                    { id, speaker, text, n } or null: what is being said now (subtitle). It moves on by itself.
//   tour.dialog                  null or { speaker, lines, choices:[{text,tried}] }: a question for the player. tour.choose(i) answers.
//   tour.interact()              talk to the visitor next to the player. tour.prompt says who, or null.
//   tour.canSkip, tour.skipWalk()  jump to the next stop. Returns { x, z, yaw } for the player.
//   tour.fact                    { text, label, url? } to show on screen, or null.   tour.objective { text, x, y, z, distance }
//   tour.launch                  null or { t, height, speed, thrust 0..1, pad:{x,z} }  t < 0 is the countdown, engines light at t = 0
//   tour.fx                      { crate:'waiting'|'stopped'|'down'|'delivered', stone:'stuck'|'slipping'|'out' }
//   tour.state                   'walk'|'gather'|'show'|'done'.  save(), load(o)
{
const { hypot, sin, cos, atan2, min, max, abs, floor, PI } = Math;
// face: seed of G.makePerson, picked so that the figure fits the person
const PEOPLE = [
  { id: 'guide', name: 'Marisol Bede', job: 'Guide. Ran the factory night shift for six years.', guide: true, color: 0xe0a030, face: 52 },
  { id: 'osei', name: 'Osei Brandt', job: 'Bridge inspector', color: 0x4f7ea8, face: 26, own: ['I inspect bridges. People think it is about finding cracks. It is about writing down that you looked.', 'I would hang a weight on that robot. Then a bigger one. Then I would believe it.', 'The pad worries me less than the stairs did.'] },
  { id: 'halla', name: 'Halla Mizrahi', job: 'Night nurse', color: 0xb8574c, face: 56, own: ['Where I work, if two orders clash, a person gets called. I keep looking for the person here.', 'My feet do not hurt. That has not happened on a tour before.', 'I like that they stop when they are unsure. I know doctors who do not.'] },
  { id: 'tomas', name: 'Tomas Igwe', job: 'Potato farmer', color: 0x5f8a4e, face: 42, own: ['One of those could pick stones out of my north field. It has been four generations of stones.', 'This soil is very fine and completely dead. I have seen fields sold like that.', 'I asked if it can tell a stone from a potato. They said they would get back to me.'] },
  { id: 'june', name: 'June Varga', job: 'Retired rail signaller', color: 0x8a6bb0, face: 67, own: ['A signal has one rule. Red means stop, even if you are late. Late people hated me for forty years.', 'Ordered duties are a rule book with a front page. We had one. It was much thicker.', 'I counted the steps from the base. Old habit.'] },
  { id: 'deniz', name: 'Deniz Alto', job: 'Composer', color: 0x3f9b98, face: 63, own: ['Everything here happens without sound. I came to write a piece about it. It may be a short piece.', 'I can hear my own suit. A fan, a valve, and me.', 'The robots walk in five-four time. Nobody told them to.'] },
  { id: 'wen', name: 'Wen Castellan', job: 'Insurance assessor', color: 0xc07a3a, face: 36, own: ['Everybody asks what it costs to build. I ask what it costs on the day it goes wrong.', 'I once insured a cheese. This is easier. Cheese has more ways to fail.', 'My report will say "low risk, dusty".'] },
  { id: 'priit', name: 'Priit Salo', job: 'Teaches ten-year-olds', color: 0xd0b040, face: 8, own: ['My class sent me with 31 questions. Eleven of them are about toilets.', 'They wanted to know if the robots have names. I said some do. They said that is unfair on the others.', 'I promised to jump for them. I will do it when nobody is looking.'] },
  { id: 'anouk', name: 'Anouk Ferreira', job: 'Workshop mechanic and union officer', color: 0x9a9fa6, face: 12, own: ['I am not against robots. I am against finding out on a Friday.', 'The night shift here is one person. It used to be nine. They did not mention that on the sign.', 'Look at the wrist joints. Somebody who has to repair them helped to design them.'] }
];
const RASSOR = 'https://technology.nasa.gov/patent/KSC-TOPS-7', DUST = 'https://ntrs.nasa.gov/citations/20120008741', MOON = 'https://science.nasa.gov/moon/facts/';
const m = (text, url) => ({ text, label: 'measured', url }), p = text => ({ text, label: 'plausible' }), f = text => ({ text, label: 'fiction' });
// at: spot ids, first one that exists is used ('factory:x' is a stop of G.FACTORY.route). look: a spot or site the group faces. Lines: [who, text, options].
const STOPS = [
  { id: 'meet', name: 'the base entrance', at: ['moon-base.tour', '@door'], look: 'moon-base', lines: [
    ['guide', 'Good, everyone found their boots. I am Marisol. I ran the night shift here for six years, so I know where everything squeaks.'],
    ['guide', 'We will see the factory, the mine, a ship from close up, and then the same ship leaving. If you wander off, I wait.', { act: 'point' }],
    ['priit', 'What if somebody wanders off a lot?'], ['guide', 'Then we all wait, and I tell my stories. People come back quickly.'],
    ['wen', 'Is there anything we should not touch?'], ['guide', 'The robots will move away from you. So touch whatever you can catch.', { fact: f('The tour, the base and the factory are invented.') }] ] },
  { id: 'line', name: 'the factory line', at: ['factory:sort', 'moon-works.line', 'moon-plant.panel'], look: 'moon-works', lines: [
    ['guide', 'Hobnail Works. Metal comes in from the oxygen plant at this end. A robot walks out at the other.', { look: 'thing', act: 'point' }],
    ['guide', 'Ottoline Veck runs the floor. She can see us from the gallery, so stand up straight.'],
    ['tomas', 'The metal is what is left when you take the oxygen out?'], ['guide', 'Yes. Moon soil is two fifths oxygen by weight. The rest is mostly metal and silicon, so we use both halves.', { fact: m('Moon soil is 40 to 45 percent oxygen by weight.', 'https://www.esa.int/ESA_Multimedia/Images/2019/10/Oxygen_and_metal_from_lunar_regolith') }],
    ['osei', 'And the chips? You do not dig up chips.', { act: 'raise' }], ['guide', 'No. Chips, bearings and magnets come from Earth, in one small box. Heavy parts from here, small parts from there.', { fact: p('Making heavy, simple parts on site and shipping small, complex ones saves the most mass.') }],
    ['anouk', 'How many people work here?', { act: 'raise' }], ['guide', 'On this shift, two. When I started, nine.'], ['anouk', 'And where are the seven?'], ['guide', 'Three write duty cards. Two teach. One went home. One is giving you a tour.'],
    { ask: 'anouk', text: 'You work with them every day. Would you go back to doing it without?', free: true, choices: [
      { text: 'No. They take the jobs that hurt people.', reply: [['anouk', 'True. I have the back to prove it. I still want to be asked first.']] },
      { text: 'Sometimes. You lose the feel for the work.', reply: [['anouk', 'Write that down somewhere the management can see it.'], ['june', 'I missed pulling the levers. They gave me one to take home.']] },
      { text: 'Ask me on a day when nothing broke.', reply: [['anouk', 'That is the most honest answer I have had this year.']] }] },
    ['deniz', 'Do they need to look like us?'], ['guide', 'The doors, ladders and tools were built for people. It was cheaper to copy the shape than to change every door.', { fact: p('A two-legged shape is a trade: it fits places built for people, but wheels use less energy on flat ground.') }] ] },
  { id: 'hall', name: 'the test hall', at: ['factory:crate', 'moon-works.hall', 'moon-plant.hopper'], look: 'moon-works', actor: { id: 'seven' }, lines: [
    ['guide', 'New robots spend a day here before anyone trusts them. This one is number seven. It is carrying a crate to the shelf behind you.', { look: 'actor', act: 'point' }],
    ['halla', 'It has stopped.', { fx: { crate: 'stopped' }, look: 'actor' }], ['guide', 'It has. That is not in my notes.'],
    ['Seven', 'I am delivering the crate.', { look: 'actor' }], ['june', 'You are standing still.'], ['Seven', 'Yes. I am delivering the crate.', { look: 'actor' }],
    ['guide', 'Its card has three lines. One: stay two metres from people. Two: deliver what you carry. Three: leave nothing lying on a walkway.', { fact: f('Number seven and its duty card are invented for this game.') }],
    { ask: 'guide', text: 'So, why is it stuck, and what do we do about it?', choices: [
      { text: 'Tell it to squeeze past us.', again: true, reply: [['Seven', 'There is one metre between you. The card says two. I am delivering the crate.', { look: 'actor' }], ['june', 'Red means stop, even if you are late. I like this one.']] },
      { text: 'Tell it to put the crate down here.', again: true, fx: { crate: 'down' }, reply: [['Seven', 'Crate is down. Something is lying on a walkway. I am picking it up.', { look: 'actor' }], ['Seven', 'I am delivering the crate.', { fx: { crate: 'stopped' }, look: 'actor' }], ['priit', 'My class does this with coats.']] },
      { text: 'We are the problem. Everybody step back and open a gap.', fx: { crate: 'delivered', gap: true }, reply: [['Seven', 'Four metres. Thank you. I am delivering the crate.', { look: 'actor' }], ['halla', 'So it was not stuck. It was being polite, and we were being furniture.'], ['guide', 'Nine people stood in its way to see why it did not move. I will put that in the notes.']] }] },
    ['wen', 'And if there had been a fire?'], ['guide', 'Then line one would be different. The card for a fire is written on red paper, and people argued about it for a month.'] ] },
  { id: 'mine', name: 'the mine', at: ['mine:view', 'moon-mine.view', 'moon-digs.core-a'], look: 'moon-mine', actor: { id: 'plumb' }, lines: [
    ['guide', 'They dig here because the ground is dark, and dark ground gives more oxygen. The diggers have a drum at each end.', { look: 'thing', act: 'point' }],
    ['tomas', 'Two drums turning against each other. Why?', { act: 'raise' }], ['guide', 'You weigh a sixth of what you did, and so does a digger. Push on the soil and it pushes you away. Two drums push against each other.', { fact: m('NASA built a small digger with two drums that turn opposite ways, so digging does not push it backward.', RASSOR) }],
    ['guide', 'That one is Plumb. It has a problem, and it is a real one. The stone on its cable is half buried, and Plumb is light.', { look: 'actor', act: 'point' }],
    ['Plumb', 'Stone does not move. Wheels turn. I move, but not forward.', { fx: { stone: 'slipping' }, look: 'actor' }],
    { ask: 'guide', text: 'Plumb takes suggestions. What should it try?', choices: [
      { text: 'Pull harder.', again: true, reply: [['Plumb', 'Pulling harder. Wheels turn faster. I am now lower than before.', { fx: { stone: 'slipping' }, look: 'actor' }], ['osei', 'The motor is not the limit. The grip is.']] },
      { text: 'Fill your own box with soil first, then pull.', fx: { stone: 'out' }, reply: [['Plumb', 'Two tonnes of soil on my back. Wheels hold. Stone is out.', { look: 'actor' }], ['osei', 'Weight on the wheels. We do that with cranes.'], ['tomas', 'We do that with tractors.', { fact: p('Grip on the ground grows with weight, so a light machine can pull more when it carries a load of soil.') }]] },
      { text: 'Dig a little on the far side of the stone, then pull.', fx: { stone: 'out' }, reply: [['Plumb', 'Digging. The stone leans. Pulling. Stone is out.', { look: 'actor' }], ['halla', 'Same with a stuck patient. Do not pull. Find out what is holding.'], ['guide', 'I will not ask.']] }] },
    ['Plumb', 'Thank you. I have written it on my own list. It is a short list.', { look: 'actor' }], ['priit', 'It keeps a list. My class will want one each.'] ] },
  { id: 'ship', name: 'the ship on its pad', at: ['moon-ship.close', '@pad'], look: 'moon-ship', lines: [
    ['guide', '{ship}. {length} metres tall, and nearly all of it is tanks.', { look: 'thing', act: 'point' }],
    ['wen', 'How much of it is fuel?', { act: 'raise' }], ['guide', 'Full, about {share} percent of the weight. Then a bit of ship, then us.', { fact: p('{ship}: {dry} tonnes empty and {prop} tonnes of fuel and oxygen when full. An original design that follows the rocket equation.') }],
    ['osei', 'The feet are wide.'], ['guide', 'So is the pad. It is soil, baked hard. On loose ground the engines would throw stones as far as you can see, and there is no air to slow them.', { fact: m('Sand thrown by the Apollo 12 landing engine scoured an older probe that stood about 160 metres away.', DUST) }],
    ['june', 'And everyone leaves the pad before it lights?'], ['guide', 'Everyone. There is a list, a person with the list, and a person who checks the person.'], ['june', 'Good. That is how you get old.'],
    { ask: 'priit', text: 'Last class question, and I promised. What is it like in there when it leaves?', free: true, choices: [
      { text: 'Quiet, then heavy, then very quiet.', reply: [['priit', 'I will read that out exactly like that.'], ['deniz', 'That is a piece of music. May I have it?']] },
      { text: 'Like a lift that does not stop.', reply: [['priit', 'They will like that. Half of them press all the buttons anyway.']] },
      { text: 'Mostly you worry about whether you locked the stores.', reply: [['priit', 'So it is like every holiday.'], ['guide', 'The stores are locked. I checked.']] }] } ] },
  { id: 'launch', name: 'the viewing place', at: ['moon-ship.view', '@view'], look: 'moon-ship', lines: [
    ['guide', 'Close enough to see, far enough to keep. The bank of soil takes anything the engines throw this way.', { look: 'thing', act: 'point' }], ['guide', 'There is no air, so there will be no sound. People always lean forward to listen. Go ahead, everyone does it.', { fact: m('The Moon has only a trace of gas around it. It is far too thin to carry sound.', MOON) }],
    ['june', 'Clear on the pad. Clear on the road.', { launch: -14 }], ['guide', 'Ten seconds.', { until: -10 }], ['priit', 'I am counting with them. They are all watching this at school.', { until: -8 }],
    ['Pad control', 'Pad is clear. Lighting engines.', { until: -2 }], ['tomas', 'Oh, that is a lot of dust.', { until: 2 }], ['guide', 'See how it goes out flat and falls straight back? No cloud. In a minute it is all down again.', { until: 5, fact: p('Without air, thrown dust follows the same arc as a thrown stone.') }],
    ['deniz', 'It is so quiet that I can hear all of you breathing.', { until: 12 }], ['osei', 'It is more than a kilometre up already.', { until: 20 }], ['halla', 'And there are people in it who will be home for dinner in {days} days.', { until: 26 }],
    ['anouk', 'All right. That was worth the boots.', { until: 33 }], ['guide', 'That is the tour. The way back is the way we came. If you meet number seven, leave it two metres.', { until: 37, look: 'player' }],
    ['wen', 'Low risk. Dusty.', {}] ] }
];
// short exchanges for the walks between stops
const WALK = [
  [['priit', 'If I throw a ball here, how far does it go?'], ['osei', 'Six times as far as at home. And you have to go and get it.']],
  [['deniz', 'Does anyone else hum in the helmet?'], ['halla', 'You have been humming for ten minutes, Deniz. The radio is open.']],
  [['tomas', 'No worms. I keep looking for worms.'], ['anouk', 'If you find one, we all go home.']],
  [['wen', 'What happens if I fall over?'], ['guide', 'You fall slowly, you get dusty, and I pretend I did not see it.']],
  [['june', 'Who has right of way here, us or the robots?'], ['guide', 'Us. They stop at two metres. You do not even need to wave.']],
  [['halla', 'The Earth has not moved since we came out.'], ['guide', 'It hardly does. It hangs in the same part of the sky and turns.'], ['deniz', 'So the most famous thing in the sky has one trick.']],
  [['osei', 'My footprints from this morning are still there.'], ['guide', 'They will be there when your grandchildren are old. There is no wind to tidy up.']],
  [['anouk', 'What does the night shift do when nothing breaks?'], ['guide', 'Worry.']],
  [['priit', 'I jumped. Did anyone see?'], ['june', 'Everybody saw. You were up for ages.']],
  [['wen', 'How deep is this dust?'], ['guide', 'A few centimetres of loose stuff, then packed hard. You leave a print, not a hole.']],
  [['june', 'What is the long shadow over there?'], ['osei', 'Yours.'], ['june', 'It is very tall. I approve.']],
  [['anouk', 'Who mends the robots?'], ['guide', 'Other robots. Who mends those? Ottoline Veck, with a hammer, usually on a Sunday.']],
  [['deniz', 'If I shout, nobody hears it.'], ['halla', 'We hear it, Deniz. It is a radio.']],
  [['priit', 'Next year I am bringing all 26 of them.'], ['guide', 'Next year I am on holiday.']],
  [['tomas', 'The Sun is up and the sky is black. My cows would not accept that.'], ['wen', 'You could not insure the cows either.']]
];
const WAITS = ['No hurry. We wait here for you. Follow the marker to find us.', 'Still here. Wen is estimating the value of the view.', 'Take your time. The Moon is not going anywhere. Well, it is, but slowly.'];

// open, level ground near a point: nobody stands inside a wall or on a stone
const open = (D, x, z, r = 3.2) => { for (let d = 0; d < 60; d += 1.5) for (let k = 0; k < (d ? 16 : 1); k++) { const a = k * PI / 8, u = x + sin(a) * d, v = z + cos(a) * d; if (D.rocks(u, v, r).length) continue; const h = D.ground(u, v); if ([[r, 0], [-r, 0], [0, r], [0, -r]].every(q => abs(D.ground(u + q[0], v + q[1]) - h) < r * 0.3)) return [u, v]; } return [x, z]; };
// way round walls and stones, leaning toward the goal so that long walks stay quick to work out
G.walkRoute = (D, a, b, cell = 1, clear = 0.75, limit = 60000, steep = 0.6) => {
  const slope = (x, z) => { const n = D.normal(x, z); return hypot(n[0], n[2]) / n[1]; }, ss = new Map(), edge = (i, j) => { const k = (i + 4096) * 8192 + j + 4096; let v = ss.get(k); if (v === undefined) { const x = i * cell, z = j * cell; v = steep > 0.5 || !D.normal ? 0 : max(...[[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(q => slope(x + q[0], z + q[1]))) > 0.36 ? 3 : 0; ss.set(k, v); } return v; };   // a group keeps two metres from steep edges
  const K = (i, j) => (i + 4096) * 8192 + j + 4096, si = Math.round(a[0] / cell), sj = Math.round(a[1] / cell), heap = [], best = new Map(), prev = new Map(), ok = new Map(), hs = new Map();
  const free = (i, j) => { const k = K(i, j); let v = ok.get(k); if (v === undefined) ok.set(k, v = !D.rocks(i * cell, j * cell, clear).some(o => (o.h ?? o.r) > 0.3)); return v; }, H = (i, j) => { const k = K(i, j); let v = hs.get(k); if (v === undefined) hs.set(k, v = D.ground(i * cell, j * cell)); return v; };
  const push = n => { let c = heap.push(n) - 1; while (c) { const q = c - 1 >> 1; if (heap[q][0] <= heap[c][0]) break; [heap[q], heap[c]] = [heap[c], heap[q]]; c = q; } }, pop = () => { const o = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let q = 0; for (;;) { let c = 2 * q + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[q][0] <= heap[c][0]) break; [heap[q], heap[c]] = [heap[c], heap[q]]; q = c; } } return o; };
  best.set(K(si, sj), 0); push([0, 0, si, sj]);
  for (let n = 0; heap.length && n < limit; n++) { const [, g, i, j] = pop(), k = K(i, j); if (g > best.get(k)) continue;
    if (hypot(i * cell - b[0], j * cell - b[1]) <= cell) { const o = [[b[0], b[1]]]; for (let c = k; c !== undefined; c = prev.get(c)) o.push([(floor(c / 8192) - 4096) * cell, (c % 8192 - 4096) * cell]); o.push([a[0], a[1]]); return o.reverse(); }
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if (!u && !v || !free(i + u, j + v) || u && v && !(free(i + u, j) && free(i, j + v))) continue; const L = hypot(u, v) * cell, dh = abs(H(i + u, j + v) - H(i, j)); if (dh > L * steep) continue; const q = g + L * (1 + edge(i + u, j + v)) + dh * 3, kk = K(i + u, j + v); if (q < (best.get(kk) ?? 1e9)) { best.set(kk, q); prev.set(kk, k); push([q + 1.4 * hypot((i + u) * cell - b[0], (j + v) * cell - b[1]), q, i + u, j + v]); } } }
  return null;
};

class Tour {
  constructor({ data, sites, seed = 1, ship, env = G.WORLDS.moon }) {
    this.D = data; this.S = sites; this.env = { g: env.g, rho: env.rho, a: env.a, wind: env.wind }; const rng = this.rng = G.rng(seed), V = this.V = ship || G.SHIPS?.stonecurlew || { name: 'Stonecurlew', length: 50, dryMass: 95000, propMass: 700000, thrust: 6300000 };
    this.acc = max(1, V.thrust / (V.dryMass + V.propMass) - 1.62);                 // m/s2 upward with full tanks
    this.words = { ship: V.name, length: Math.round(V.length), share: Math.round(100 * V.propMass / (V.dryMass + V.propMass)), dry: Math.round(V.dryMass / 1000), prop: Math.round(V.propMass / 1000), days: G.ShipMath?.lunar ? Math.round(G.ShipMath.lunar().days) : 5 };
    this.missing = []; this.stops = STOPS.map(s => this.place(s));
    this.walks = WALK.map((w, i) => [rng(), i]).sort((q, r) => q[0] - r[0]).map(q => q[1]);
    this.people = PEOPLE.map((q, i) => ({ ...q, figure: { look: { accent: q.color }, seed: q.face }, suited: true, walker: null, x: 0, y: 0, z: 0, yaw: 0, speed: 0, look: null, talking: false, act: 'stand', said: floor(rng() * 3), pace: 1 + (rng() - 0.5) * 0.06, back: i ? 1.7 + floor((i - 1) / 2) * 1.35 + rng() * 0.4 : 0, lat: i ? (i % 2 ? 0.65 : -0.65) + (rng() - 0.5) * 0.3 : 0, gaze: rng() * 9 }));
    Object.assign(this, { i: 0, state: 'gather', l: 0, t: 0, leg: 0, s: 0, held: 0, path: null, from: null, queue: [], line: null, n: 0, ask: null, tried: [], fact: null, fx: { crate: 'waiting', stone: 'stuck' }, launch: null, wait: 0, waits: 0, chat: 0, chatT: 4, away: false, gone: 0, player: { x: 0, z: 0 }, arrive: 0, answers: {} });
    this.slots(true); this.refresh();
  }
  spot(id) { return this.S.spots.find(q => q.id === id) || null; }
  site(id) { return (G.SITES?.moon || []).find(q => q.id === id) || null; }
  place(s) {
    const o = { ...s }, D = this.D; let at = null, look = null;
    for (const id of s.at) {
      if (id === '@door') { const d = this.S.doors.find(q => q.id === 'moon-base.lock.outer'), b = this.site('moon-base'), L = hypot(d.x - b.x, d.z - b.z); at = [d.x + (d.x - b.x) / L * 7, d.z + (d.z - b.z) / L * 7]; }
      else if (id === '@pad' || id === '@view') { const p = this.site('moon-ship'), b = this.site('moon-base'), far = id === '@view', a = atan2(b.x - p.x, b.z - p.z) + (far ? -0.9 : 0.35), R = far ? 270 : 28; at = [p.x + sin(a) * R, p.z + cos(a) * R]; }
      else if (id === 'factory:crate') { const c = G.FACTORY?.crate, R = G.FACTORY?.route; if (c && R?.length > 1) {                // the open bay beside the aisle: stand in the aisle, straight across from it
          const u = R[1].x - R[0].x, v = R[1].z - R[0].z, k = ((c.x - R[0].x) * u + (c.z - R[0].z) * v) / (u * u + v * v); at = [R[0].x + u * k, R[0].z + v * k]; look = [c.x, c.z]; o.bay = c; } }
      else if (id.startsWith('factory:')) { const q = G.FACTORY?.route?.find(r => r.id === id.slice(8)); if (q) { at = [q.x, q.z]; look = q.look; } }
      else if (id === 'mine:view') { const q = G.MINES?.moon, v = G.MINE_LAYOUT?.view, c = G.MINE_LAYOUT?.a; if (q && v) { const vx = v.x ?? v[0], vz = v.z ?? v[1]; at = [q.x + vx, q.z + vz]; look = [q.x + (c?.x ?? 0), q.z + (c?.z ?? 0)]; } }
      else { const q = this.spot(id); if (q) at = [q.x, q.z]; }
      if (at) { o.used = id; break; }
    }
    if (/^moon-(plant|digs)/.test(o.used)) this.missing.push(s.id);
    [o.x, o.z] = D.inside?.(at[0], at[1]) ? at : open(D, at[0], at[1]); o.indoor = !!D.inside?.(o.x, o.z); const q = this.site(s.look) || this.site(o.used.split('.')[0]); let [lx, lz] = look || [q?.x ?? o.x, q?.z ?? o.z - 12]; if (hypot(lx - o.x, lz - o.z) < 3) { lx = o.x; lz = o.z - 12; }
    const L = hypot(lx - o.x, lz - o.z); o.dir = [(lx - o.x) / L, (lz - o.z) / L]; o.look = { x: lx, z: lz };
    if (s.actor) { const d = s.id === 'hall' ? 1.6 : 14, a = o.bay ? [o.bay.x, o.bay.z] : open(D, o.x + o.dir[0] * d, o.z + o.dir[1] * d, 0.8); o.actorAt = { x: a[0], z: a[1] }; } return o;
  }
  // places in an open ring, facing what there is to see. Where a wall or rail is in the way: the nearest free places on this side of it
  slots(now) {
    const s = this.stops[this.i], D = this.D, n = this.people.length - 1, a0 = atan2(-s.dir[0], -s.dir[1]), taken = [], solid = (x, z, r) => D.rocks(x, z, r).some(o => (o.h ?? o.r) > 0.3);
    const seen = (x, z) => { const d = hypot(x - s.x, z - s.z), k = Math.ceil(d / 0.4); for (let i = 1; i <= k; i++) if (solid(s.x + (x - s.x) * i / k, s.z + (z - s.z) * i / k, i === k ? 0.45 : 0.36)) return false; return true; };
    const across = (x, z) => abs((x - s.x) * s.dir[1] - (z - s.z) * s.dir[0]), gap = this.fx.gap && s.id === 'hall', free = (x, z, r) => taken.every(q => hypot(q[0] - x, q[1] - z) > r) && !(gap && across(x, z) < 1.9) && seen(x, z);
    this.people.forEach((q, i) => {
      let x, z; if (i) { const a = a0 + ((i - 0.5) / n - 0.5) * PI * 1.15, r = 2.4 + (i % 2) * 0.7 + (gap ? 1.9 : 0); x = s.x + sin(a) * r; z = s.z + cos(a) * r; } else if (s.id === 'hall') { x = s.x - s.dir[1] * 2.4 + s.dir[0]; z = s.z + s.dir[0] * 2.4 + s.dir[1]; } else { x = s.x + s.dir[0] * 2.2; z = s.z + s.dir[1] * 2.2; }
      if (!free(x, z, 0.8)) { let best = null, e = 1e9; for (const near of [0.95, 0.8]) { if (best) break; for (let u = -7; u <= 7; u += 0.45) for (let v = -7; v <= 7; v += 0.45) { const c = hypot(u, v) + 0.4 * hypot(s.x + u - x, s.z + v - z); if (c < e && free(s.x + u, s.z + v, near)) { e = c; best = [s.x + u, s.z + v]; } } } if (best) [x, z] = best; else { x = s.x; z = s.z; } }
      taken.push([x, z]); q.slot = [x, z]; if (now) this.put(q, x, z, atan2(-(s.look.x - x), -(s.look.z - z))); });
  }
  // suit on or off: indoor clothes in the rooms, a pressure suit outside. In an airlock it depends on where the group is going
  suits(x, z, now = true) { const R = this.S.room, o = R?.(x, z); if (o) return o.lock ? !this.stops[this.i].indoor : false; return R && [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(q => R(x + q[0], z + q[1])) ? now : true; }      // in a doorway: as it was
  body(q, suited) { q.suited = suited; const w = G.makeWalker({ data: this.D, env: suited ? this.env : { ...this.env, suit: 'none' }, seed: q.face }); w.gesture = null; w.lookAt = null; return q.walker = w; }
  put(q, x, z, yaw) { const w = this.body(q, this.suits(x, z)); w.reset(x, z, yaw); w.x = x; w.z = z; this.read(q); }
  change(q) { const a = q.walker, suited = this.suits(a.x, a.z, q.suited); if (suited === q.suited) return; const w = this.body(q, suited), R = w.radius; w.reset(a.x, a.z, a.yaw); Object.assign(w, { x: a.x, z: a.z, vx: a.vx, vz: a.vz, speed: a.speed, gait: a.gait, _c: a._c, gesture: a.gesture, lookAt: a.lookAt, full: R, radius: min(R, a.radius) }); }
  read(q) { const w = q.walker; q.x = w.x; q.y = w.y; q.z = w.z; q.yaw = w.yaw; q.speed = w.speed; }
  get actors() {
    const s = this.stops[this.i]; if (!s.actorAt) return []; const hall = s.id === 'hall', done = hall && this.fx.crate === 'delivered', k = done ? min(1, this.gone / 9) : 0, way = s.bay ? hypot(s.actorAt.x - s.x, s.actorAt.z - s.z) + 1.3 : 7, x = s.actorAt.x - s.dir[0] * way * k, z = s.actorAt.z - s.dir[1] * way * k;
    return [{ id: s.actor.id, x, z, y: this.D.ground(x, z), yaw: hall ? atan2(s.dir[0], s.dir[1]) : atan2(-s.dir[0], -s.dir[1]), carrying: hall && this.fx.crate !== 'down' && k < 1 ? 'crate' : null, task: hall ? (done && k < 1 ? 'walk' : 'stand') : this.fx.stone === 'slipping' ? 'pull' : 'stand' }];
  }
  get dialog() { const a = this.ask; return a && !this.queue.length && !this.line ? { speaker: this.nameOf(a.ask), lines: [a.text], choices: a.choices.map((c, i) => ({ text: c.text, tried: this.tried.includes(`${this.i}.${this.l}.${i}`) })) } : null; }
  nameOf(id) { return this.people.find(q => q.id === id)?.name || id; }
  fill(t) { return t.replace(/\{(\w+)\}/g, (_, k) => this.words[k]); }
  say(who, text, o = {}) {
    text = this.fill(text); this.line = { id: who, speaker: this.nameOf(who), text, n: ++this.n, left: 1.4 + text.split(' ').length / 2.7, look: o.look || 'speaker' };
    if (o.fx) this.fx = { ...this.fx, ...o.fx }; if (o.fact) this.fact = { ...o.fact, text: this.fill(o.fact.text) }; if (o.launch !== undefined && !this.launch) this.launch = { t: o.launch, thrust: 0, height: 0, speed: 0 };
    this.people.forEach((q, i) => { q.talking = q.id === who; q.act = q.talking ? o.act || 'stand' : q.act === 'walk' ? 'walk' : o.look !== 'thing' && (i * 5 + this.n) % 7 === 0 ? 'nod' : 'stand'; });
  }
  step(dt, player) {
    if (player) this.player = { x: player.x, z: player.z, vx: player.vx || 0, vz: player.vz || 0 }; this.t += dt; const P = this.player, g = this.people[0], d = hypot(P.x - g.x, P.z - g.z);
    if (this.launch) { const L = this.launch, q = this.site('moon-ship'); L.t += dt; L.thrust = max(0, min(1, (L.t + 1.5) / 1.5)); L.height = L.t > 0 ? 0.5 * this.acc * L.t * L.t : 0; L.speed = L.t > 0 ? this.acc * L.t : 0; L.pad = { x: q.x, z: q.z }; }
    if (this.fx.crate === 'delivered') this.gone += dt;
    if (this.line && (this.line.left -= dt) <= 0) { this.line = null; for (const q of this.people) { q.talking = false; if (q.act !== 'walk') q.act = 'stand'; } }
    if (this.state !== 'done') {
      this.away = !this.launch && d > (this.away ? 12 : this.state === 'walk' ? 22 : 30);      // the guide waits for the player
      if (this.away) { this.wait += dt; if (this.wait > 6 && !this.line) { this.say('guide', WAITS[this.waits++ % WAITS.length], { look: 'player' }); this.wait = -25; } }
      else { this.wait = 0; if (this.state === 'walk') this.walking(dt); else if (this.state === 'gather') { this.arrive += dt; if (d < 16 && (this.arrive > 14 || this.people.every(q => q.walker.arrived && hypot(q.x - q.slot[0], q.z - q.slot[1]) < 1.6))) { this.state = 'show'; this.l = 0; } } else this.show(); }
    }
    this.move(dt); this.refresh(); return this;
  }
  show() {
    if (this.line) return; if (this.queue.length) { this.say(...this.queue.shift()); return; } if (this.ask) return;
    const s = this.stops[this.i], e = s.lines[this.l]; if (!e) { this.fact = null; if (this.i + 1 < this.stops.length) this.go(); else this.state = 'done'; return; }
    if (Array.isArray(e)) { if (e[2]?.until !== undefined && this.launch && this.launch.t < e[2].until) return; this.l++; this.say(...e); } else this.ask = e;
  }
  choose(i) {
    const d = this.dialog; if (!d) return false; const a = this.ask, c = a.choices[i]; if (!c) return false; const k = `${this.i}.${this.l}.${i}`; if (!this.tried.includes(k)) this.tried.push(k);
    this.answers[this.stops[this.i].id] = i; if (c.fx) { this.fx = { ...this.fx, ...c.fx }; if (c.fx.gap) this.slots(); } this.queue = c.reply.map(q => [...q]); if (!c.again) { this.ask = null; this.l++; } return true;
  }
  go() { const s = this.stops[this.i], n = this.stops[this.i + 1]; this.from = [s.x, s.z]; this.i++; delete this.fx.gap; this.state = 'walk'; this.s = 0; this.held = 0; this.chatT = 5; this.arrive = 0; this.track(n); this.slots(); }
  track(n) {
    const a = this.from, b = [n.x, n.z], D = this.D; let q = G.walkRoute(D, a, b, 1, 0.75, 400000, 0.36) || G.walkRoute(D, a, b, 1, 0.75, 400000) || G.walkRoute(D, a, b, 0.5, 0.5, 600000); this.noRoute = !q; if (!q) q = [a, b];
    for (let k = 0; k < 2; k++) q = q.map((c, i) => { if (!i || i === q.length - 1) return c; const x = (q[i - 1][0] + 2 * c[0] + q[i + 1][0]) / 4, z = (q[i - 1][1] + 2 * c[1] + q[i + 1][1]) / 4; return D.rocks(x, z, 0.6).length ? c : [x, z]; });   // smooth the corners, stay clear of walls
    this.path = q; this.len = [0]; for (let i = 1; i < q.length; i++) this.len.push(this.len[i - 1] + hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); this.leg = this.len[q.length - 1];
  }
  on(s) { const L = this.len, q = this.path; s = max(0, min(this.leg, s)); let a = 0, b = L.length - 1; while (b - a > 1) { const c = a + b >> 1; if (L[c] <= s) a = c; else b = c; } const k = (s - L[a]) / (L[b] - L[a] || 1), dx = q[b][0] - q[a][0], dz = q[b][1] - q[a][1], n = hypot(dx, dz) || 1; return [q[a][0] + dx * k, q[a][1] + dz * k, dx / n, dz / n]; }
  walking(dt) {
    const q = this.people; const far = max(...q.map(o => o.lag || 0)), go = q[0].lag < 1.8 && far < 6; this.held = go ? max(0, this.held - dt) : min(8, this.held + dt);
    if (go || this.held > 4 && far < 9) this.s = min(this.leg, this.s + 0.95 * q[0].walker.f.walk * dt);      // a little under the fastest walk, so that the others can close up
    if (this.s >= this.leg - 0.5) { this.state = 'gather'; this.arrive = 0; return; }
    if (!this.line && this.leg - this.s > 15) { if (this.queue.length) this.say(...this.queue.shift()); else if ((this.chatT -= dt) <= 0 && this.chat < this.walks.length) { this.queue = WALK[this.walks[this.chat++]].map(q => [...q]); this.chatT = 11; } }
  }
  move(dt) {
    const D = this.D, P = this.player, walk = this.state === 'walk', st = this.stops[this.i], actors = this.actors, actor = actors[0], asking = !!this.dialog, L = this.line, goals = [];
    this.people.forEach((q, i) => {
      let goal = { x: q.slot[0], z: q.slot[1], face: st.look };
      if (walk) { const s = this.s - q.back; if (s <= 0 || this.away && !i) goal = null; else { const [x, z, u, v] = this.on(s + 0.9), flat = D.normal(x - v * q.lat * 1.6, z + u * q.lat * 1.6)[1] > 0.94, room = !flat ? 0 : D.rocks(x, z, 1.5).length ? 0.2 : 1; goal = { x: x - v * q.lat * room, z: z + u * q.lat * room }; } }
      if (!goal) q.stuck = 0; q.lag = goal ? max(0, hypot(goal.x - q.x, goal.z - q.z) - (walk ? 0.9 : 0)) : 0; if (goal) goal.speed = min(1.2, q.walker.f.walk) * min(1, q.pace); 
      // caught on a steep spot that the crowd's own route finding cannot leave: walk straight back to the group's path
      q.stuck = walk && goal && q.lag > 2.5 && q.speed < 0.08 ? (q.stuck || 0) + dt : q.stuck > 2 && q.lag > 0.8 && goal ? q.stuck + dt : 0; if (!(q.stuck > 2)) q.back2 = null; else if (!q.back2 || !q.back2.length) q.back2 = (G.walkRoute(D, [q.x, q.z], [goal.x, goal.z], 0.5, 0.42, 20000) || [[0, 0], [goal.x, goal.z]]).slice(1); goals.push(q.stuck > 2 ? undefined : goal); q.to = goal;
      const moving = q.speed > 0.2; if (moving) { if (!q.talking || q.act === 'stand') q.act = 'walk'; } else if (q.act === 'walk') q.act = 'stand';
      // who looks at what: the speaker, the thing being shown, the player, or whatever catches the eye
      let k = null; q.gaze -= dt; if (q.gaze < -3) q.gaze = 4 + (i * 2.3 + this.n) % 7;
      if (L) { const w = this.people.find(o => o.id === L.id); if (q.talking && q.act === 'point') k = L.look === 'actor' && actor || st.look; else if (L.look === 'player' && q === w) k = P; else if (actor && (L.look === 'actor' || !w)) k = actor; else if (L.look === 'thing') k = st.look; else if (w && w !== q) k = w; else k = i ? this.people[0] : P; }
      else if (asking) k = P; else if (st.id === 'launch' && this.launch?.t > -4) k = st.look; else if (q.gaze < 0) k = this.people[(i + 1 + this.n) % this.people.length]; else if (!walk) k = st.look;
      q.look = k && k !== q ? { x: k.x, z: k.z } : null; const w = q.walker, y = !q.look ? 0 : k === st.look ? D.ground(k.x, k.z) + (st.id === 'launch' ? 12 + (this.launch?.height || 0) : st.id === 'ship' ? 12 : 1.4) : (k.y ?? D.ground(k.x, k.z)) + 1.55;
      w.lookAt = q.look && { ...q.look, y }; w.gesture = q.talking ? (q.act === 'point' ? 'point' : 'talk') : q.act === 'nod' ? 'nod' : null;
    });
    // the player and the robots are only avoided
    const side = [{ ...P, y: D.ground(P.x, P.z), radius: 0.36 }, ...actors.map(a => ({ x: a.x, y: a.y, z: a.z, vx: 0, vz: 0, radius: 0.4 }))], n = max(1, Math.round(dt * 120)), W = this.people.map(q => q.walker);
    for (let k = 0; k < n; k++) { for (const q of this.people) if (q.stuck > 2 && q.to) { const w = q.walker, p = q.back2; while (p.length > 1 && hypot(p[0][0] - w.x, p[0][1] - w.z) < 0.4) p.shift(); if (p.length === 1 && hypot(p[0][0] - w.x, p[0][1] - w.z) < 0.4) { q.stuck = 0; continue; } const a = p[0][0] - w.x, b = p[0][1] - w.z, d = hypot(a, b) || 1, v = q.to.speed, e = atan2(-a, -b) - w.yaw, t = dt / n; w.step(t, { vel: [a / d * v, b / d * v], look: [max(-2 * t, min(2 * t, atan2(sin(e), cos(e)))), 0] }); }
      G.stepCrowd([...W, ...side], [...goals, ...side.map(() => undefined)], D, dt / n); }
    for (const q of this.people) { q.walker.refill(dt); if (q.walker.full) q.walker.radius = min(q.walker.full, q.walker.radius + 0.1 * dt); this.change(q); this.read(q); }
  }
  beside() { let b = null, e = 2.6; for (const q of this.people) { const d = hypot(q.x - this.player.x, q.z - this.player.z); if (!q.guide && d < e) { e = d; b = q; } } return b; }
  get prompt() { if (this.dialog || this.line || this.launch && this.state !== 'done') return null; const q = this.beside(); return q ? 'Talk to ' + q.name : null; }
  interact() { if (!this.prompt) return false; const q = this.beside(); this.say(q.id, q.own[q.said++ % q.own.length], { look: 'player' }); return true; }
  get canSkip() { return this.state === 'walk' && this.leg - this.s > 25; }
  skipWalk() { if (this.state !== 'walk') return null; this.queue = []; this.line = null; this.s = this.leg; this.state = 'gather'; this.away = false; this.slots(true); const s = this.stops[this.i], [x, z] = s.indoor ? this.room(s) : open(this.D, s.x - s.dir[0] * 4.6, s.z - s.dir[1] * 4.6, 0.6); this.player = { x, z }; this.refresh(); return { x, z, yaw: atan2(-s.dir[0], -s.dir[1]) }; }
  room(s) { let b = [s.x, s.z], e = 1e9; for (let u = -7; u <= 7; u += 0.4) for (let v = -7; v <= 7; v += 0.4) { const d = hypot(u, v), x = s.x + u, z = s.z + v; if (d < e && this.people.every(q => hypot(q.x - x, q.z - z) > 0.9) && G.walkRoute(this.D, [s.x, s.z], [x, z], 0.4, 0.42, 400) && !this.D.rocks(x, z, 0.45).length) { e = d; b = [x, z]; } } return b; }
  refresh() {
    const g = this.people[0], P = this.player, s = this.stops[this.i], d = hypot(P.x - g.x, P.z - g.z);
    const text = this.state === 'done' ? 'The tour is over. Look around for as long as you like.' : this.away ? 'Go back to the group. The guide is waiting at the marker.' : this.state === 'walk' ? `Walk with the guide to ${s.name}.` : d > 16 ? `Join the group at ${s.name}.` : this.dialog ? 'Answer the question.' : this.state === 'gather' ? `Wait with the group at ${s.name}.` : this.launch ? 'Watch the launch with the group.' : `Look and listen at ${s.name}. Stay near the guide.`;
    this.objective = { text, x: g.x, z: g.z, y: g.y, distance: d };
  }
  save() { const o = { asking: !!this.ask, at: this.people.map(q => [q.x, q.z, q.yaw, q.said, q.gaze, +q.suited, q.walker.vx, q.walker.vz]) }; for (const k of KEEP) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  load(o) {
    if (!o || !this.stops[o.i]) return false; o = JSON.parse(JSON.stringify(o)); for (const k of KEEP) this[k] = o[k];
    this.ask = o.asking ? this.stops[this.i].lines[this.l] : null; if (this.from) this.track(this.stops[this.i]); this.slots(); this.people.forEach((q, i) => { const [x, z, yaw, said, gaze, suit, vx, vz] = o.at[i], w = this.body(q, !!suit); w.reset(x, z, yaw); Object.assign(w, { x, z, vx, vz, speed: hypot(vx, vz) }); q.said = said; q.gaze = gaze; this.read(q); q.talking = this.line?.id === q.id; }); this.refresh(); return true;
  }
}
const KEEP = ['i', 'state', 'l', 't', 's', 'held', 'from', 'queue', 'line', 'n', 'tried', 'fact', 'fx', 'launch', 'chat', 'chatT', 'wait', 'waits', 'away', 'answers', 'arrive', 'gone', 'player'];
G.makeTour = o => new Tour(o);
G.TOUR = { stops: STOPS, people: PEOPLE, walk: WALK, waits: WAITS, sources: [{ label: 'NASA: digger with two opposing drums', url: RASSOR }, { label: 'NASA: soil blown by Apollo landing engines', url: DUST }] };
if (G.STORY) for (const q of G.TOUR.sources) if (!G.STORY.sources.some(o => o.url === q.url)) G.STORY.sources.push(q);
}
