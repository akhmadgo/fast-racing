# Planet game: shared contract (scratch file for the builders, not shipped)

GOAL. A finished browser game: real worlds (Mars, Moon, Earth desert, Titan), three vehicles (drone, quad bike = ATV,
desert buggy), races against NPC rivals, challenges, medals, unlocks, saved progress. Realism is the selling point: real
numbers, sources listed, estimates labelled as estimates. The player is not a gamer: explain controls plainly.

Working dir: this folder. It is a git repo with ONE shared checkout. Edit only files you own; commit only your own paths
(`git add <your files> && git commit -m ... -- <your files>`). Never `git stash/reset/checkout/clean`. No pushes, no publishing, no deploys.
`reference/` holds the working Mars drone sim (app.js, index.html). Reuse its code and look; do not edit it.
A command hook rejects any shell command containing Google API hostnames. Fonts come from jsDelivr
(@fontsource/barlow@5.0.8/{400,500,600,700}.css), never Google. Library: three@0.180.0 from jsDelivr only.
Never install into or write outside this folder except your own subfolder of ../scratch-<yourname>/.

## Conventions
- Plain classic scripts, no bundler, no ES module files. Each file is `{ ... globalThis.G ??= {}; G.x = ... }`.
  THREE is loaded by main.js with dynamic import() and set as `G.THREE` before any function needing it is called; do not touch it at load time.
- SI units. x east, y up, z south. yaw 0 faces north (-z), positive yaw turns left. forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw).
- Near map is a square centred on 0,0: 1536 x 1536 samples, 2 m apart, HALF = 1536 m. Drivable area |x|,|z| < 1480.
- Physics runs at a fixed 1/120 s step. Pure physics/logic files must run in Node without THREE or DOM (tests need it).
- Randomness in logic takes a seeded rng: `G.rng(seed)` -> function in [0,1) (defined in js/util.js, already present).
- Page is a sandboxed iframe: no alert/confirm, no pointer lock at load, localStorage only in try/catch, no external fetches.

## js/worlds.js, js/terrain.js, data/<world>/*   (owner: worlds)
G.WORLDS[id], id in mars|moon|earth|titan: { id, name, place, blurb, g, rho (kg/m3), a (speed of sound; 0 on moon), tempC, wind,
  ground: { mu, roll, soft } defaults, drone: bool, measured: bool, sources: [{label,url}], estimates: [string], palette: {ink, accent}, sun:{az,el} }
G.worldData(id, readPng) -> Promise<{ ground(x,z) metres, normal(x,z)->[x,y,z], surface(x,z)->{mu, roll, soft}, rocks(x,z,r)->[{x,z,r,h}], HALF, y0 }>
  Pure (usable in Node: tests pass their own readPng(path)->{width,height,data RGBA}). surface: mu = peak tyre friction,
  roll = rolling resistance coefficient, soft = 0 rock .. 1 deep sand. rocks: deterministic SOLID obstacles (radius >= 0.25 m) near a point.
G.makeWorld(id, { renderer, onProgress(0..1) }) -> Promise<World>, World = everything from worldData plus
  { id, cfg, scene (THREE.Scene with terrain, sky, lights, environment map; others add objects to it),
    update(camera, focus{x,y,z}, dt), dig(x,z,widthM,depthM), clearDents(), dispose() }
  y = 0 is near the world's typical floor level. Must hold 60 fps on an M4 with 6 vehicles; < 700k triangles. World data <= 5 MB each.

## js/ground.js (physics), js/models.js, js/fx.js   (owner: vehicles)
G.VEHICLES[kind], kind in drone|quad|buggy: { name, blurb, mass, specs:[[label,value]], sources, estimates }
G.makeVehicle(kind, { data (a worldData), env {g,rho,a,wind,rpm?}, seed }) -> Vehicle:
  { kind, x,y,z, vx,vy,vz, q:[x,y,z,w], yaw, pitch, roll, speed, slip 0..1, airborne bool, airTime, state:'ready'|'moving'|'crashed',
    why, hit, energy 0..1, rpm (0..1 motor), wheels:[{x,y,z local, spin, steer, travel, contact, load, slip}], radius (collision),
    reset(x,z,yaw), step(dt, input), recover() (set upright in place) }
  Ground input: { gas 0..1, brake 0..1 (reverses when stopped), steer -1 left..1 right, handbrake bool, lean -1 back..1 forward }.
  Drone input: { fwd,right,up,turn -1..1, manual bool } and wraps js/sim.js (you may edit sim.js, keep its tests' results).
G.collide(vehicles) resolves vehicle-vehicle contact; step() handles rocks via data.rocks.
G.makeModel(kind, { color, rider: bool }) -> { root (THREE.Group), update(vehicle, dt), smash(vehicle, scene), reset(), dispose() }
G.makeFx(scene, world) -> { update(vehicles, dt, camera), burst(x,y,z,vehicle), clear() } dust, tyre tracks. No air on the Moon: dust flies in clean arcs, never billows.
Motors are electric (no oxygen to burn on Mars, Moon, Titan). Same vehicle everywhere; only world numbers change.

## js/events.js, js/race.js   (owner: race)
G.EVENTS: [{ id, world, kind:'race'|'trial'|'jump'|'land'|'deliver'|'dronerace', vehicle, name, brief (one plain sentence), laps, rivals, points:[[x,z]...] or generator params,
  medals:{gold,silver,bronze}, unit:'s'|'m', needs: medal points to unlock }]  at least 4 per world, at least 17 in total, plus free roam per world.
G.makeEvent(def, { data, env, seed, playerColor }) -> Event (pure):
  { def, player (Vehicle), rivals:[{name,color,vehicle,progress,lap,place,finished,time}], gates:[{x,y,z,yaw,width,kind}], state:'countdown'|'running'|'done',
    clock, countdown, next (index of player's next gate), lap, place, wrongWay, message, line:[[x,z]] racing line, result:{medal,value,place,time,table}|null,
    step(dt, playerInput) (steps every vehicle, AI, collisions, timing), restart(), autopilot() -> input for the player's vehicle (same AI; used by tests and demo) }
  NPCs use the same Vehicle physics and only produce inputs: no teleporting, no rubber-band speed. Skill varies by driver.
G.Career: { load(), save(), record(eventId, result) -> {newBest, unlocked:[...]}, best(eventId), points(), unlocked(eventId), reset() }  localStorage key planetgame.v1, try/catch.

## index.html, css/game.css, js/ui.js, js/audio.js   (owner: ui)
G.makeUI(root) -> { show(screen, props), hud(state), toast(text), on(name, fn) }. Screens: title, worlds (planet select), events (per world), brief, loading(progress),
  pause, results, settings, sources, garage. Emits: pickWorld, pickEvent, start, restart, next, quit, resume, pause, setting. HUD: speed km/h, lap, place n/n, clock, next gate arrow and distance,
  minimap (from event.line, gates, vehicles), energy, height for drone, countdown, key hints bar. Touch: steering + gas/brake pads, or two sticks for drone.
G.readInput(kind) -> input object for that vehicle from keyboard, touch, gamepad if allowed. G.makeAudio() -> { start(), set({vehicles, player, camera, world, event}), hit(strength), beep(kind), mute(bool) }
  Moon: no air, so only sound carried through the vehicle (muffled motor, suspension).

## js/main.js, js/pad.js, js/cameras.js   (owner: lead)
Loads scripts, game loop, cameras, handheld drone controller, wiring, reload-safe state.

## Done means
Your tests pass in Node or headless Chrome, you LOOKED at screenshots of your visual work and fixed what looks wrong, no console errors,
and you report: what works, test output, what is estimated, known gaps. Report gaps honestly; the lead re-tests everything.
Copy rules for all player-facing text: plain short sentences, sentence case, no hype, no praise words, no emoji.

# Phase 2: exploration and story (added later; phase 1 APIs above do not change)
Phase 1 (racing) ships first. Phase 2 files must be additive: with them removed, racing still works.
ORIGINALITY. The game will be shared publicly. No real company or product names, logos or look-alike designs (no Starship, Optimus, Tesla, SpaceX), no text,
characters, places or named laws from novels. Ideas are fine: robots bound by ordered rules, whose rules conflict; mega-engineering; long voyages. Write everything new.
HONESTY. Mark each thing as measured, plausible engineering, or fiction. Invented surfaces and faster-than-light travel are labelled fiction in the sources screen.

## js/walker.js (owner: walker)
G.makeWalker({ data, env, seed }) -> { kind:'walker', x,y,z,vx,vy,vz, yaw, pitch (look), grounded, gait 0..1 phase, speed, state, why, air 0..1 (suit supply), carrying,
  reset(x,z,yaw), step(dt, { fwd,right -1..1, run, jump, look:[dyaw,dpitch] }), hit }  pure, 1/120 s. Collides with data.rocks (circles). Gravity-true jumps and strides.
G.makeAstronaut({ color }) -> { root, update(walker, dt), setHelmetView(bool), dispose() }   G.makeVehicle/G.makeModel are untouched; mount/dismount: G.canMount(walker, vehicle), G.dismountSpot(vehicle, data).
## js/sites.js, js/robots.js (owner: places)
G.SITES[world] = [{ id, name, x, z, r, kind:'farm'|'habitat'|'lander'|'relay'|'wreck'|..., blurb, facts:[{text,label:'measured'|'plausible'|'fiction',url?}] }]  on flat ground at least 80 m from any G.EVENTS course.
G.sitesData(world, data) -> { solids(x,z,r)->[{x,z,r,h}], floor(x,z)->y|null (walkable floors), inside(x,z)->siteId|null (pressurised), spots:[{id,siteId,x,z,r,label,action}] }  pure.
  main.js merges solids into data.rocks and floor into data.ground.
G.makeSites(world, data, THREE scene) -> { update(dt, focus, camera), dispose() } visuals.   G.makeRobot(spec) logic + model: { id, name, x,z,yaw, task, step(dt, ctx), say(), root }
## js/missions.js, js/story.js (owner: story)
G.MISSIONS [{ id, chapter, world, title, brief, needs:[ids], steps:[{ id, text (what to do, one plain sentence), type:'goto'|'talk'|'use'|'carry'|'drive'|'fly'|'choice'|'survive'|'travel', ... }], reward }]
G.makeMission(def, ctx) -> { step(dt, ctx), objective:{text,x,z,y,distance}, dialog:null|{speaker,lines,choices}, choose(i), interact(), state:'active'|'done'|'failed', why, save(), load() }  pure; ctx = { walker, vehicle, mode, robots, spots, clock, world }.
## js/travel.js (owner: travel)
G.travelFacts(from, to) -> pure numbers with units and sources (distance, transfer time, ship time, Earth time).   G.makeTravel(renderer, { from, to, mode:'transfer'|'jump', calm }) -> { scene, camera, update(dt) , done, skip(), captions:[{t,text}], dispose() }
World id 'proxima' (Proxima Centauri b, generated surface, measured:false) is added to G.WORLDS by the worlds builder.
## js/mining.js (owner: mining)
G.MINES[world] = { siteId, x, z, r, resource, product, method, facts:[{text,label,url?}] }
G.makeMine(world, { data, env, seed, save }) -> pure sim { crew:[robot], deposits, stock:{ore,product,energy}, power, alerts:[], orders, setOrder(robotId, order), playerDig(x,z,tool), depth(x,z) metres removed,
  spots, solids(x,z,r), step(dt, ctx{player:{x,z,mode}, clock}), summary(), save(), load() }.   G.makeMineView(mine, world, scene) -> { update(dt, focus, camera), dispose() } visuals.
main.js subtracts depth(x,z) from data.ground, so pits are real for walkers and vehicles.
## js/ships.js, js/factory.js (owner: works)
G.SHIPS[id] = { id, name, role, length m, dryMass, propMass, thrust N, isp s, crew, power, use:'surface'|'planetary'|'interstellar', label:'plausible'|'fiction', specs:[[label,value]], facts:[{text,label,url?}] }
G.shipDeltaV(id, cargoKg) and G.shipCanFly(id, from, to, cargoKg) -> { ok, need, have, days, why }  pure.   G.makeShip(id, { landed:bool }) -> { root (true scale, y=0 at the feet), update(dt, { thrust 0..1, gear 0..1 }), dispose() }
G.FACTORY = { siteId:'moon-works', world:'moon', x, z, r, stations:[...] }   G.makeFactory({ seed, save }) -> pure { line, robots, parts, order(design), test(robot), step(dt), alerts, summary(), save(), load() }
G.ROBOT_PARTS and G.checkDesign(design) -> { ok, mass, power, runtime, carries, digForce, warnings:[] }.   G.makeFactoryView(factory, scene, data) -> { update(dt, focus, camera), dispose() }
Built robots are handed to a mine or the player as { id, design, duties:[ordered] }.
