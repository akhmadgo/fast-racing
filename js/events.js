// Events and computer drivers. Points are course centre lines in metres (x east, z south).
// Courses were found with tests/race.search.cjs in the real height data; medal targets come from AI runs (tests/race.medals.cjs).
// rivals = [driver, skill 0..1]. laps 1 with closed: true is one loop.
{ globalThis.G ??= {};
// brave: takes jumps faster. push: brakes later and passes closer. All drive the same vehicles as the player.
G.DRIVERS = {
  mira: { name: 'Mira Solano', color: '#e0483e', skill: 0.9, brave: 0.4, push: 0.6, bio: 'Brakes late and dives to the inside.' },
  kesi: { name: 'Kesi Adeyemi', color: '#2f7fd6', skill: 0.8, brave: 0.2, push: 0.2, bio: 'Smooth and patient. Waits for your mistake.' },
  nadia: { name: 'Nadia Quill', color: '#8a5bd0', skill: 0.7, brave: 0.8, push: 0.4, bio: 'Fastest in the quick bends. Slips when somebody is right behind her.' },
  rafa: { name: 'Rafa Lindqvist', color: '#f0a024', skill: 0.6, brave: 0.6, push: 0.8, bio: 'Covers the inside every time.' },
  ilya: { name: 'Ilya Marsh', color: '#2fa36b', skill: 0.5, brave: -0.2, push: 0, bio: 'Careful. Leaves room and passes only when it is easy.' },
  tova: { name: 'Tova Greene', color: '#d65fa0', skill: 0.45, brave: 0, push: 0.2, bio: 'Desert driver. Steady on slopes.' },
  otto: { name: 'Otto Brandt', color: '#7b8a99', skill: 0.3, brave: -0.4, push: -0.4, bio: 'Mechanic. Never breaks anything.' },
  juno: { name: 'Juno Park', color: '#36b5c4', skill: 0.2, brave: 0, push: -0.2, bio: 'New to racing. Leaves a lot of room.' }
};
G.EVENTS = [
  { id: 'earth-buggy', world: 'earth', kind: 'race', vehicle: 'buggy', name: 'Glamis sprint', brief: 'Race one fast lap in the buggy across the dune crests.', laps: 1, rivals: [['rafa',0.66],['nadia',0.2],['otto',0.06],['ilya',0.02]], unit: 'place', medals: {gold: 1, silver: 2, bronze: 3}, closed: true, limit: 600,
    points: [[-187,-848],[-216,-834],[-243,-817],[-268,-797],[-295,-780],[-326,-776],[-357,-784],[-386,-797],[-411,-816],[-433,-839],[-455,-862],[-474,-888],[-486,-917],[-493,-948],[-498,-980],[-493,-1011],[-488,-1043],[-482,-1074],[-468,-1102],[-447,-1126],[-419,-1142],[-389,-1150],[-357,-1151],[-326,-1145],[-294,-1140],[-263,-1146],[-232,-1153],[-202,-1145],[-189,-1116],[-176,-1087],[-158,-1061],[-151,-1030],[-147,-999],[-135,-969],[-120,-941],[-119,-910],[-135,-882],[-159,-862]] },
  { id: 'earth-trial', world: 'earth', kind: 'trial', vehicle: 'buggy', name: 'Two hot laps', brief: 'Drive two laps of the dune circuit in the buggy as fast as you can.', laps: 2, rivals: [], unit: 's', medals: {gold: 149, silver: 166, bronze: 230}, closed: true, limit: 420,
    points: [[613,261],[592,286],[568,306],[541,323],[510,318],[480,306],[453,289],[426,272],[401,252],[377,230],[361,203],[353,172],[352,140],[369,115],[400,106],[430,98],[457,79],[483,61],[510,45],[541,40],[573,48],[604,54],[628,74],[625,105],[618,136],[618,168],[623,200],[625,232]] },
  { id: 'earth-free', world: 'earth', kind: 'free', vehicle: 'buggy', vehicles: ['buggy', 'quad'], name: 'Free roam', brief: 'Drive wherever you like, with no clock and no rivals.', laps: 0, rivals: [], unit: null, medals: null, start: [-420,-360], yaw: 0,
    points: [] }
];
// The asphalt circuit (js/circuit.js). Its points are the painted centre line. The single-seater races appear once that car exists (G.SPEC.formula).
// flying: metres before the line where the car starts; the clock starts at the line. gates: timing lines, no posts are drawn on this world.
if (G.Circuit) { const base = { world: 'circuit', closed: true, points: G.Circuit.points, width: 13, gates: 20 }; G.EVENTS.push(
  ...(G.SPEC?.formula ? [
    { ...base, id: 'circuit-gp', kind: 'race', vehicle: 'formula', name: 'Fallowmere Grand Prix', brief: 'Race two laps in the single-seater against five rivals.', laps: 2, rivals: [['mira',0.9],['kesi',0.72],['nadia',0.55],['rafa',0.38],['ilya',0.2]], unit: 'place', medals: {gold: 1, silver: 2, bronze: 3}, limit: 600, grid: 3, levels: { full: [.42, .42, .4, .4, .38], some: [.62, .6, .58, .55, .52], off: [.8, .78, .76, .73, .7] } },       // level of each rival by driving help, in the order of the list. js/rivals.js moves the pace around it during the race. Alone on the road .2 = 101 s, .5 = 90, .8 = 83, .95 = 79
    { ...base, id: 'circuit-trial', kind: 'trial', vehicle: 'formula', name: 'One fast lap', brief: 'Drive one lap in the single-seater as fast as you can, from a rolling start.', laps: 1, rivals: [], unit: 's', medals: {gold: 80, silver: 88, bronze: 112}, limit: 420, flying: 380 }] : []),
  { ...base, id: 'circuit-buggy', kind: 'race', vehicle: 'buggy', name: 'Fallowmere buggy race', brief: 'Race one lap of the asphalt circuit in the buggy against four rivals.', laps: 1, rivals: [['kesi',0.7],['rafa',0.5],['tova',0.25],['otto',0.05]], unit: 'place', medals: {gold: 1, silver: 2, bronze: 3}, limit: 900, grid: 2 }); }
if (G.SPEC?.formula) G.EVENTS.push(...G.WORLDS?.harbour?.events || []);      // the night street circuit (js/harbour.js)
if (G.SPEC?.formula) G.EVENTS.push(...G.WORLDS?.castelmira?.events || []);   // the hill town in the sun (js/castelmira.js)
}
