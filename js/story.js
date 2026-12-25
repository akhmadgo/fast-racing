// Story text and progress. Pure: runs in Node. Progress is kept in localStorage key planetgame.story.v1.
//   G.STORY   { title, opening, chapters, people, robots, endings, finds, sources, estimates, fiction }
//   G.Story   load(), save(), mission(id), available() -> [mission defs you can start], done(id), complete(mission) -> { unlocked, chapterEnd, ending },
//             keep(mission) stores a mission in progress, resume(ctx) -> mission or null, near(world, x, z, r = 6) -> find or null,
//             collect(world, x, z) -> find or null (new ones only), found(world) -> { got, of, next }, ending() -> ending or null, reset()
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
  fiction: ['The jump drive, and the rule that it needs a lamp to aim at.', 'The ground of Proxima b. Nobody has seen it, and nobody knows if it has air.', 'The bases, crews and robots.']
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
  open: m => m.needs.every(n => st.done[n]),
  available() { return G.MISSIONS.filter(m => !st.done[m.id] && this.open(m)); },
  complete(mission) {
    if (mission.state !== 'done') return null; const d = mission.def, was = new Set(this.available().map(m => m.id));
    st.done[d.id] = { time: Math.round(mission.time) }; Object.assign(st.flags, mission.flags); st.current = null; this.save();
    return { unlocked: this.available().filter(m => !was.has(m.id)), chapterEnd: G.MISSIONS.filter(m => m.chapter === d.chapter).every(m => st.done[m.id]) ? G.STORY.chapters[d.chapter - 1] : null, ending: mission.flags.ending ? G.STORY.endings[mission.flags.ending] : null };
  },
  keep(mission) { if (mission.state === 'done') return; st.current = mission.save(); this.save(); },
  resume(ctx) { const o = st.current, d = o && this.mission(o.id); if (!d) return null; const m = G.makeMission(d, ctx); return m.load(o) ? m : null; },
  near: (world, x, z, r = 6) => G.STORY.finds.find(f => f.world === world && hypot(f.x - x, f.z - z) <= r) || null,
  collect(world, x, z) { const f = this.near(world, x, z); if (!f || st.finds[f.id]) return null; st.finds[f.id] = 1; this.save(); return f; },
  found(world) { const a = G.STORY.finds.filter(f => !world || f.world === world); return { got: a.filter(f => st.finds[f.id]).length, of: a.length, next: a.find(f => !st.finds[f.id]) || null }; },
  ending: () => G.STORY.endings[st.flags.ending] || null,
  reset() { st = fresh(); this.save(); }
};
}
