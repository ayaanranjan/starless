# STARLESS — architecture contract (working title)

Browser co-op space-horror FPS. Three.js r170 + PeerJS (WebRTC P2P, host-authoritative). **No build step, no npm.**
Static site served from repo root; deployed to Vercel as static files.

## Hard rules for every module
- ES modules only. `import * as THREE from 'three'`; addons from `'three/addons/...'` (import map in index.html → three@0.170.0 on jsdelivr). PeerJS is a global `window.Peer` (script tag).
- **No external assets.** Textures = procedural (CanvasTexture/DataTexture). Audio = Web Audio synthesis. Models = Three primitives / BufferGeometry.
- Units meters, Y up. Player: radius 0.35, height 1.75, eye 1.62 (crouch eye 1.0).
- Call other modules defensively: `ctx.audio?.play?.('x')`. Never crash the frame loop: wrap risky per-frame code in try/catch where sensible.
- Layout/procedural generation that must match across peers uses **`ctx.rng()` only** (seeded, same on all peers). `Math.random` is fine for purely visual noise (particles, flicker).
- Perf budget: 60fps on an M1 Air / mid laptop. InstancedMesh for repeated props, < ~250 draw calls, no per-frame allocations in hot loops, max 1 shadow-casting light (the local flashlight, owned by player.js). Level build < 3s.
- Syntax check: `tools/check.sh` (all modules, uses macOS JavaScriptCore) or `~/.local/node/bin/node --check <file>` (Node is installed in `~/.local/node` since 2026-11-15).
- Screenshots without a browser: `tools/shot.sh "level=1&nocut&test&nohud&pose=x,z,yaw,pitch" out.png` (headless Chrome, needs the local server on :8642).

## File ownership
| File | Owner |
|---|---|
| index.html, vercel.json, src/config.js, ARCHITECTURE.md | lead |
| src/engine/renderer.js, input.js, world.js, player.js, fx.js | ENGINE |
| src/main.js, src/engine/interact.js, src/engine/save.js | GAME |
| src/ui/ui.js, src/ui/ui.css | UI |
| src/audio/audio.js | AUDIO |
| src/net/net.js | NET |
| src/creatures/creatures.js | CREATURES |
| src/levels/level1.js / level2.js / level3.js | L1 / L2 / L3 |
| src/story/cutscenes.js | STORY |

## Story bible (all text/dialogue must fit this)
- 2091. Deep-survey vessel **ICV PERIHELION** investigates "the Lantern": a signal from 7 AU beyond Neptune, where stars are going dark one by one (the *starless* patch). Voices: **CONTROL** (Dr. Amara Okafor, Earth), **HALE** (ship AI, calm, glitchy later). Players are crew; callsigns by join order: **VEGA, ORION, LYRA, ATLAS** (`CONFIG.callsigns`).
- Intro: a colossal organic alien vessel, **the Harvester** (black ribbed hull, bioluminescent cyan veins), unfolds out of the dark, kills the ship's power and takes the crew in a pale beam.
- **Chapter I — THE DROWNING WORLD** (planet **VESPER**): toxic gas-shrouded world, yellow‑green fog, green lightning, a ringed gas giant in the sky, oxygen vents. The crew is dumped like specimens. A previous abducted crew (**the Kestrel expedition**, 2063) left a half-built escape rocket and audio logs. Monsters: **Stalkers** (tall, thin, eyeless, clicking, hunt by sound, recoil from flashlight). Goal: find 4 rocket parts, install, launch → **launch fails** (coolant rupture) → seal 3 valves while the stalkers swarm → relaunch → escape.
- **Chapter II — THE HOLLOW ARK**: the rocket is snatched by a derelict alien warp-ship (the Ark) full of specimen pods (one holds a Kestrel astronaut). Activate 3 warp cores; each core triggers a **warp jump** into another universe (crimson nebula → crystal cyan → inverted white void), changing the lighting/sky and the life forms. Monsters: **Crawlers** (many-legged, fast, hate light) and **Mimics** (silhouettes of crew members that stand still and vanish when lit). Then engage the warp drive in the hub.
- **Chapter III — THE DARK BETWEEN**: a dark-matter realm: floating fragments of abducted ships (including the Perihelion's broken hull) in a violet-black void with dark-energy streams; low gravity; a colossal **Watcher** (cluster of eyes + tendrils) in the distance that turns to look at players. Monsters: **Wraiths** (floating, phase through matter, stunned by light). Collect 3 singularity shards → power the Gate → realm collapses → run to the wormhole.
- Ending: they exit near Earth at dawn. CONTROL: "Perihelion... your last transmission was forty-one years ago." The radio fills with familiar clicking. Something came back with them. Title card. TO BE CONTINUED.

## Game flow (main.js, GAME)
`MENU → LOBBY → cutscene 'intro' → L1 → cutscene 'l1_end' → L2 → cutscene 'l2_end' → L3 → cutscene 'ending' → credits → MENU`
Solo = host with no peers (no PeerJS needed). Debug URL params: `?level=1|2|3` (start directly, solo), `?nocut` (skip cutscenes), `?god`.
Save (localStorage `starless.save`): `{levelIndex, levelSave, unlocked, t}`. Host saves on `ctx.checkpoint()`; every peer stores `unlocked` (highest chapter reached). Lobby lets host choose New Game or any unlocked chapter / Continue.
All players down (or solo death) → UI 'gameover' ("SIGNAL LOST") → retry = reload current level from last checkpoint save.

## ctx (built by main.js, passed to levels, creatures, cutscenes)
```js
ctx = {
  THREE, scene, camera, renderer,     // camera owned by player.js during play; cutscenes may drive it while ctx.cinematic === true
  world,            // World (engine/world.js)
  audio, ui, fx, net, input,
  isHost,           // true in solo
  localId,          // string
  players,          // Map<id, PlayerState> incl. local
  getLocalPlayer(), // PlayerState
  localPlayer,      // LocalPlayer instance (player.js)
  interact,         // Interactables (engine/interact.js)
  rng,              // () => [0,1) seeded per level (same seed on all peers)
  time,             // seconds since level start
  quality,          // 'low' | 'high'
  cinematic,        // bool; when true LocalPlayer doesn't move/drive camera
  addUpdate(fn),    // fn(dt) every frame; returns remove()
  levelEvent(type, data), // any peer: host -> level.onEvent on host + broadcast to all; client -> sent to host, host runs level.onEvent(type,data,fromId) and rebroadcasts. Every peer's level.onEvent gets called exactly once per event.
  damagePlayer(id, amount, srcPos),   // HOST ONLY. routes to the owning peer (LocalPlayer.applyDamage)
  givePlayer(id, {health, oxygen, battery}), // HOST ONLY. routes to owning peer (LocalPlayer.give)
  setOxygenDrain(perSec),   // per-level oxygen drain (0 = breathable). default 0
  addOxygenZone(pos, radius) -> id,   // inside zone: oxygen refills +25/s
  setGravity(g),            // default -18; L3 uses ~-7
  checkpoint(),     // HOST ONLY. saves level.getSaveData()
  completeLevel(),  // HOST ONLY. ends level -> transition cutscene -> next level on all peers
  noiseAt(pos, loudness),  // anyone; host forwards to creatures via level (levels may also read PlayerState.noise)
}
PlayerState = { id, name, callsign, color, isLocal, position: Vector3 (feet), yaw, pitch, flashlight: bool,
  health 0-100, oxygen 0-100, battery 0-100, stamina 0-100, downed: bool, noise 0-1, crouching: bool }
```

## Level interface (src/levels/levelN.js) — default export class
```js
export default class Level1 {
  static id = 'l1'; static title = 'CHAPTER I'; static subtitle = 'THE DROWNING WORLD';
  constructor(ctx)
  async build(save)      // save = getSaveData() object from checkpoint or null. Build scene (fog, background, lights, terrain, props),
                         // colliders (ctx.world), interactables (ctx.interact), creatures. Deterministic via ctx.rng.
  spawnPoints()          // [{x,y,z,yaw}] x4 (y = feet)
  update(dt)             // all peers each frame. Host: AI + objective logic. Clients: visuals + interpolation.
  getState()             // HOST, ~10Hz: small JSON (creature net states, objective flags, door states...)
  applyState(s)          // CLIENTS
  onEvent(type, data, fromId) // all peers
  getSaveData()          // HOST: JSON checkpoint
  dispose()              // stop loops/sounds, remove listeners (main.js clears scene/world/interactables after)
}
```
Levels set objectives via `ctx.ui.setObjective(text)` on every peer (drive it from state so clients match). Each level should take ~6–10 min, be completable solo and co-op (2–4).

## Engine APIs (ENGINE)
```js
// renderer.js
export function createRenderer(container, quality) -> {
  renderer, scene, camera, composer,
  render(dt),               // composer render incl. post
  resize(), setQuality(q),
  post: { set(params), get() } // {vignette 0-1, grain 0-1, chroma 0-1, glitch 0-1, damage 0-1, saturation, exposure, tint:[r,g,b], bloomStrength}
}
// input.js
export const input = { init(canvas), isDown(code), pressed(code), mouseDelta()->{x,y}, lock(), unlock(), isLocked(), onLockChange(fn), enabled, endFrame() }
// world.js
export class World {
  clear(); setHeightfield(fn(x,z)->y | null); addBox(minV3, maxV3) -> id; addBoxFromObject(obj3d) -> id; removeBox(id);
  groundHeight(x, z, fromY = Infinity) -> number (-Infinity if none)
  moveCapsule(pos, vel, radius, height, dt, gravity) -> { onGround }   // mutates pos & vel; slides along boxes, stands on box tops/heightfield
  raycast(origin, dir, maxDist) -> {distance, point} | null
  lineOfSight(a, b) -> bool
  killY = -60; bounds = null | {minX,maxX,minZ,maxZ}
}
// player.js
export class LocalPlayer { constructor(ctx, state); spawn({x,y,z,yaw}); update(dt); applyDamage(amount, srcPos); give({health,oxygen,battery});
  revive(); setFrozen(bool); flashlight /* SpotLight, castShadow */; gravity; dispose() }
export class RemotePlayer { constructor(ctx, state); setNetState(s); update(dt); dispose() }   // astronaut avatar, name tag, non-shadow spotlight
// fx.js
export function createFX(ctx) -> { shake(intensity, dur), flash(hex, intensity, dur), pulseGlitch(amount, dur), setGlitch(v),
  setGrade({saturation, exposure, tint}), burst(pos, {count,color,speed,life,size}), update(dt), applyCamera(camera) }
```
Controls: WASD, mouse look (pointer lock), Shift sprint, C/Ctrl crouch, Space jump, F flashlight, E interact (hold), T chat, Esc pause.

## Interactables (engine/interact.js, GAME)
```js
ctx.interact.add({ id /*unique & identical on all peers*/, object /*Object3D for position*/, radius: 2.2, prompt: 'Pick up fuel cell',
                   holdTime: 0 /*sec, >0 = hold E*/, enabled: true, onInteract(playerId) {} })   // onInteract runs ON HOST ONLY
ctx.interact.remove(id); ctx.interact.setEnabled(id, bool); ctx.interact.setPrompt(id, text)
```

## Creatures (src/creatures/creatures.js, CREATURES)
```js
export function createCreature(type, ctx, opts) -> Creature   // adds itself to ctx.scene
// types: 'stalker' (L1), 'crawler' (L2), 'mimic' (L2), 'wraith' (L3), 'leviathan' (L1 sky decor, non-hostile), 'watcher' (L3 colossal decor that looks at nearest player)
// opts: { position: Vector3, patrol?: Vector3[], speed?, damage?, aggression? }
class Creature { object, type, position, yaw, state /* 'idle'|'patrol'|'investigate'|'chase'|'attack'|'stunned'|'flee' */,
  setPatrol(points), hearNoise(pos, loudness), update(dt) /* host: AI+move+anim; clients: interpolate+anim */,
  getNetState() -> array, setNetState(arr), dispose() }
```
Host AI uses ctx.players (position, noise, flashlight+yaw/pitch for light cone), ctx.world (moveCapsule/groundHeight/lineOfSight), ctx.damagePlayer, ctx.audio (positional loops), ctx.fx (shake when close).

## Audio (src/audio/audio.js, AUDIO) — all synthesized
```js
export const audio = { init() /*on user gesture*/, setListener(pos, forwardV3), setMasterVolume(v), ambience(name) /* 'menu','l1'..'l8','cutscene','silence' */,
  play(name, {position, volume, pitch}), loop(name, {position, volume}) -> {setPosition(v3), setVolume(v), stop(fadeSec)},
  setTension(0..1), setMuffle(0..1), stinger(), speak(seconds) /* radio chatter blip under subtitles */ }
```
One-shots: footstep, footstep_metal, jump, land, pickup, interact, deny, heartbeat, breath, stinger, screech, growl, click, static, beep, radio, door, alarm, warp, explosion, rocket_fail, rocket_launch, hurt, death, revive, whisper, metal_groan, thunder, ui_hover, ui_select, typing, valve, shard, gate, phone, tick, squelch, ice, howl.
Loops: creature_breath, creature_chitter, wraith_hum, engine_hum, alarm_loop, wind, fire, beacon, rocket_charge, steam, warp_core, phone_ring, heart_beat, fluorescent.

## Net (src/net/net.js, NET)
```js
export class Net { async host(name) -> code; async join(code, name); isHost; localId; peers /*Map id->{id,name}*/;
  send(msg) /* client->host, host->all */; broadcast(msg, exceptId); sendTo(id, msg); on(t, fn(msg, fromId)); onPeerJoin(fn(id,name)); onPeerLeave(fn(id)); ping(); close() }
```
Messages are JSON with `t`. Protocol (GAME implements): `lobby` `start{levelIndex,seed,save}` `pst`(player state, 15Hz c→h) `pall`(all players, 15Hz h→all) `ls`(level state 10Hz) `ev{type,data,from}` `interact{id}` `dmg{id,amount,src}` `give{id,...}` `revive{id}` `chat{name,text}` `cut{name}` `skip` `next{levelIndex,save}` `over` `retry`.

## UI (src/ui/ui.js + ui.css, UI) — DOM overlay in `#ui`
```js
export const ui = { init(root), showScreen(name, data) /* 'menu','lobby','join','settings','loading','hud','pause','gameover','credits','none' */,
  onAction(fn(action, payload)) /* 'solo','host','join'(code),'continue','start'({levelIndex}),'leave','resume','retry','quit','settings'(settings) */,
  setLobby({code, players:[{id,name,callsign,color,isHost}], isHost, unlocked, status}), setObjective(text), setPrompt(text|null, progress0to1),
  setVitals({health, oxygen, stamina, battery}), setTeam([{name,callsign,color,health,downed}]), subtitle(speaker, text, seconds),
  notify(text, seconds), chapterCard(title, subtitle), fade(toBlack, seconds) -> Promise, letterbox(on), damageFlash(v),
  setDowned(bool, secondsLeft), chatMessage(name, text), onChat(fn(text)), openChat(), showLoading(text, p), getSettings(), skipHint(bool) }
```

## Cutscenes (src/story/cutscenes.js, STORY)
```js
export function playCutscene(name, ctx) -> { promise, skip() }  // 'intro','l1_end','l2_end','ending'. ctx.cinematic=true while running.
export function buildMenuBackdrop(ctx) -> { update(dt), dispose() } // 3D space scene behind the main menu
```
Cutscenes build their own temporary objects in ctx.scene, drive ctx.camera, use ctx.ui.subtitle/letterbox/fade, ctx.audio, ctx.fx; clean up after.

---------------------------------------------------------------------------------------------------
# v2 (2026-12-12): LONGER GAME, MORE HORROR — binding additions

## Chapter order (8 chapters; positions decide "CHAPTER I..VIII", ids decide the file `src/levels/level<N>.js` where id = 'l<N>')
| # | id | file | name | status |
|---|---|---|---|---|
| I | l1 | level1.js | THE DROWNING WORLD | exists |
| II | l2 | level2.js | THE HOLLOW ARK | exists |
| III | l4 | level4.js | THE HIVE | NEW |
| IV | l5 | level5.js | THE LONG NIGHT | NEW |
| V | l3 | level3.js | THE DARK BETWEEN | exists |
| VI | l6 | level6.js | MIRROR | NEW |
| VII | l7 | level7.js | HOMECOMING | NEW |
| VIII | l8 | level8.js | THE HEART | NEW (finale) |
`CONFIG.chapters = [{id, name, cutAfter}]` (src/config.js) is the single source of truth; `CONFIG.levels` is derived from it. The chapter number shown is the POSITION (roman numeral), never a level class's static title. Saves store `levelId` (old index-only saves are migrated by the old 3-chapter order).
Transitions (`cutAfter`, played after that chapter): l1→'l1_end', l2→'t_hive', l4→'t_station', l5→'l2_end' (warp tunnel into the violet void — reused), l3→'t_mirror', l6→'t_home', l7→'t_heart', l8→'ending'.

## Story bible v2 (new chapters)
- **III THE HIVE**: the Ark is swallowed by the Harvester. Inside: a wet organic labyrinth (low ribbed tunnels, membranes, egg sacs, cocooned bodies of other species, bioluminescent nerve stems). Brood swarms hunt by sound. Goal: sever 4 nerve stems (hold E) to blind the hive — each cut triggers a hive alarm (red bioluminescent STROBE + screams) — then ride the spinal shaft down.
- **IV THE LONG NIGHT**: an escape pod drifts to TETHYS STATION, the Kestrel expedition's research station orbiting a black hole ("the Maw": accretion disk visible through big windows, time dilation — clocks run wrong, logs dated decades apart). Frozen human station, frost, red emergency lights. **Husks** (frozen Kestrel crew) move only when nobody is looking. Goal: find 3 fuses, restart the reactor (STROBE emergency lights + alarm), open the hangar, launch the station's warp skiff into the black hole.
- **V THE DARK BETWEEN**: (existing).
- **VI MIRROR**: through the wormhole they find… the Perihelion, their own ship, intact but wrong: mirrored corridors, their own dead bodies in the medbay, writing on walls ("WE NEVER LEFT"). Doppelgangers of the crew (mimics wearing crew colors) hunt. Goal: recover 4 data cores from the ship's sections (quarters, medbay, engineering, observation), then reach the bridge and set course for Earth.
- **VII HOMECOMING**: Earth. A small foggy town at night (houses, streetlights, gas station, church, power lines, a radio tower on the hill). Empty and silent; phones ring; **Hollows** (human-shaped, faces stretched, standing facing walls) turn when you approach. Goal: restore power at the substation (3 breakers — streetlights FLICKER/STROBE on), climb to the radio tower, transmit → the sky tears open like skin: it was never Earth. They are still inside the Harvester.
- **VIII THE HEART**: the Harvester's heart chamber: a colossal beating heart (boss) in a cavern of flesh and bone, tendrils slam telegraphed impact zones, brood + wraiths spawn. Goal: sever 4 arteries (each makes the heart convulse: STROBE + screen shake + jump scare), then a collapsing escape run to the Perihelion's lifeboat → ending.

## New ctx APIs (core, built by main.js + src/engine/scares.js)
```js
ctx.scare(kind, opts) -> bool   // LOCAL-only cosmetic jump scare; false if on cooldown (8s) unless opts.force
  // kinds: 'face'     full-screen ghastly face (procedural) 0.25–0.4s + stinger + shake + glitch
  //        'lunge'    a creature head/torso snaps right in front of the camera and vanishes (opts.style: 'stalker'|'husk'|'hollow'|'brood')
  //        'blackout' flashlight + scene lights die 1.5–3s; when they return a figure stands close for a moment
  //        'whisper'  positional whisper behind the player + subtle glitch, no visual
  //        'shadow'   a silhouette darts across the view at 8–20m
ctx.strobe({ duration = 2, hz = 8, color = 0xffffff, intensity = 0.7 })   // LOCAL; honors reduce-flashing
ctx.addTrigger({ id, pos: Vector3, radius = 3, once = true, onEnter(localPlayerId) }) -> remove()  // fires on THIS client when the LOCAL player enters
ctx.scareDirector = { enabled: true, minGap: 90, maxGap: 200 }   // ambient random scares while exploring; levels may tune/disable
ctx.settings.reduceFlashing  // bool; when true strobes become a single slow dim pulse and fx.flash intensities are capped
```
Levels trigger scripted scares on every peer by calling ctx.scare/strobe inside onEvent, or locally via addTrigger. Use them generously but with rhythm (dread → release): at least 4 scripted scares per chapter plus strobes at the big beats.

**Photosensitivity warning**: shown at every boot before the menu (and on `?test` it is skipped). Text warns about flashing lights/strobes; buttons CONTINUE and a "Reduce flashing" toggle; also in Settings.

## New creature types (src/creatures/, same Creature API, opts {position, patrol, speed, damage, aggression})
- `husk`: frozen human crew corpse (frosted suit, cracked visor). Moves ONLY while no living player's camera can see it (in any player's view cone ~70° and LOS); then fast (6 m/s), damage 30. Frozen pose otherwise, with faint ice creak when it has moved. Light does not stun it.
- `brood`: small (0.5m) skittering many-legged swarmer; fast (6.5), weak (8 dmg), spawned in groups; dies/scatters when lit for 0.4s (returns later). Hunts by sound.
- `hollow`: tall human in torn everyday clothes, face stretched long and blank; idles facing walls; when a player comes within ~9m it turns its head 180°, then walks (3 m/s) / sprints (6 m/s) when lit; damage 25.
- `heart`: finale boss, decor+hazard (not a walker): giant beating heart (~20m) with 4 artery anchors (`heart.arteries[i]` world positions, `heart.sever(i)` visual), `heart.slam(pos)` telegraphs a tendril impact (2s red glow ring on ground, then impact: host calls ctx.damagePlayer for players within 3m). Beat rate rises as arteries are severed.

## Dev harness
`?autoplay` (with `?level=N&nocut&test&god`): src/dev/autoplay.js repeatedly teleports the local (host) player to the nearest enabled interactable and triggers it, logging `[autoplay] …` lines and `[autoplay] LEVEL COMPLETE <id>` when ctx.completeLevel fires. Every chapter must be completable this way (objectives reachable via interactables; timed sequences finish on their own). `tools/shot.sh` saves the page console next to the screenshot.
