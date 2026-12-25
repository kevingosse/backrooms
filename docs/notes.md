# Notes for changing things

Conventions, limits and traps, most of them found out the hard way. It gives away a lot of what is in the game. [Working on it](working-on-it.md) has the commands and says where things are, [How it works](how-it-works.md) explains the idea.

## The rules a move depends on

- **What is on screen may only depend on the cells in view**, and on where the viewer stands relative to them. Everything else follows from this. If something depends on a cell that is out of view, on the room as a whole or on the axes of the room, it shows as a seam sooner or later.
- Every move goes through `Game.swap(b, T, kind, note)`, and every caller asks `Game.same(b, T)` first. That compares the fingerprint and the floor height of all cells in view, and of all cells a body could touch where it stands, and makes sure that there is a way out over there. If they don't match, the move just doesn't happen. That is never an error.
- Fingerprints (`computeDescriptors` in `src/world/sheet.ts`) are made when a place is built. A thing counts in every cell its triangles touch. If you change its type or parameters afterwards, recompute its `id` with `propHash`. `VisibleSet` and `Player.passable` read the walls live, so `setEdge` at run time changes the view and the way at once, and nothing else.
- Mirrors, live screens and everything else that shows a different picture depending on the world forbid moves while they are in view: `showsElsewhere()`.
- Light from cells out of view comes along and fades (`captureLight`, 4.5 s). Fog, brightness and water colour belong to a hall or an area and change slowly (`Game.air`).
- Whatever moves on its own may only depend on `G.time`, which is the same on both sides of a move.
- Wall ends stick out 8 cm into the picture while their wall is out of view. They are compared separately (`post`).
- Floors with `rough` up to 0.65 reflect, in one plane at one height. A room with a picture painted across it needs a floor that doesn't.

## Numbers and directions

- A cell is 1.2 m (`CELL`), walls are 16 cm thick. Heights are whole centimetres in the sheet and metres in the mesh. The body has a radius of 0.25, is 1.7 high, sees from 1.62 and climbs up to 0.34 (all in m).
- Directions: 0 north (−z), 1 east (+x), 2 south, 3 west. Yaw 0 looks north, a quarter turn more looks east. Things count in degrees, the player in radians.
- Walls: `eN[z * w + x]`, but `eW[z * (w + 1) + x]`. Use `getEdge` and `setEdge`. An edge towards solid rock is stored as open, so ask `sideKind()` or `isFull()`.
- An opening takes the whole side of a cell and is 1.04 m wide inside. In a niche one cell wide, only 40 cm are left to stand in.
- `Room.ceil` is measured from `Room.floor`. Water needs a room with floor 0 and lies at −6 cm.
- Places that repeat have blocks of 36 cells, so the bays of a hall must divide 36. Patterns repeat after 160 cells.

## Things

- A thing faces −z and has its back at z = 0, against the wall. Free-standing ones (chair, table, rug, gurney) are centred and need `out` to stand at a wall. Against the wall on side d the yaw is `(d * 90 + 180) % 360`, for something that looks towards d it is `d * 90`.
- Register it with `defProp(name, (b, p, r) => …)` and import the new file in `src/gen/props.ts`. Before you invent a parameter, check that nothing else gives it another meaning: `fl` is a bad tube on lamps and "lies on the floor" on written words.
- `b.surf(nu, nv, f)` has its normal along du × dv. An upright tube with v going up needs `a = -u * 2π`, a disc on the floor with v going outwards `a = +u * 2π`. `tools/inside.ts` finds the ones that are inside out.
- Keep 3 to 4 mm between surfaces that would lie in one plane, 5 mm from walls. Otherwise they flicker or show patches with hard edges.
- `occBox` and `occCyl` stop people and throw a shadow, on the thing itself too. `{ light: false }` only stops people, `{ solid: false }` only throws the shadow. What is lower than 0.34 m gets climbed. Things without either belong into `FLAT` in `src/gen/solid.ts`.
- `b.sdf(…)` needs a cell of air on every side, and `.tri()` with cloth or fur, or the pattern shows contour rings.
- `emit()` is for what gives light itself. Pictures that are lit by the room use `b.mat(…).quad(…)`.
- `b.turning(from, x, z, w)` makes everything built since `from` go round an upright axis. It must stay inside its cell and cannot throw a shadow.
- `b.afloat(from, x, z, n, big)` makes everything built since `from` bob and turn as if it lay on water, `qf: 1` to `3` as a parameter does the same with any thing (3 for something as large as a boat).
- `qs: 1` puts snow on any thing (`src/gen/drape.ts`: a height map of the finished thing, seen from above, and a cushion on whatever is flat and wide enough), `qs: 2` takes the thing away and leaves only the snow. `qsd` is how deep it lies, `qsy` how far the thing stands in the snow on the floor. Inside a thing, `b.bare` keeps places free of it. It costs between 5 ms for a chair and 45 ms for a car, so not for hundreds of things.
- `qc: 1` puts a dust sheet over any thing (`src/gen/dust.ts`: a height map again, then a cloth that is let down on it and pulled by its own weight), `qcc` is its colour. 40 to 400 ms, so one or two in a place. `heap()` is the same sheet on the floor.
- `lo: 1` builds any thing without rounded edges, with a third of the vertices. For whatever there is by the dozen: every vertex is lit, and the light is most of the time it takes to build a place.
- `b.unseen = true` makes something that is only there for the cells it stands in: the old footprints are things like that, because the fingerprint has to know about them, and are drawn by the program for footprints.
- `qk: M.sand` makes any thing of sand, `qk` with another material of that.
- Lamps that look right (parameter `i`): panel 6.5 to 10, slot 7 to 11, batten 17 to 34, downlight 32 to 92, dome 42 to 170, spotlight 1300 to 1700. A lamp that is lit has `on: 1`. High halls multiply by `(ceiling / 270) ** 1.1`.
- `skin()` in `src/gen/props_third.ts` makes a surface with any outline: one function says where there is something, another where in space that is. A broken egg, a shadow on a hook, a blanket. With `mid` and `X_SHADE` it is an even dark film, with `rim` it has a thickness.
- Things made from hearsay need a bright place, or nobody sees what is wrong with them: `bright(D, R)` in `src/gen/decor_told.ts`. What some of them turn into while nobody is looking is in the table `LATER` in `src/gen/drift.ts`. `crossing(…, 0, …)` finds the very middle of a road.

## Rooms and halls

- A room with an identity (`src/gen/attractors.ts`) must be the same in all its versions except in cells with something of its own (`ident`). `tools/revdiff.ts` shows what differs. It also needs enough views that don't show any of these things, or nobody can be moved into it: `tools/views.ts`. Around 14 is good.
- Builders of such rooms must not use the shared random numbers `g.r`. New random decisions in the decoration come last or get a generator of their own, `new RNG(hashInts(seed, number, area))`. One more call in the middle changes every place after it.
- Things in halls have to stand where the pattern allows it: `items()` in `src/gen/halls.ts`. They are only placed there if they leave a way (`settle`).
- `Sheet.dye` is a value per cell: 1 for something red that was in with it, 2 for far too much bleach. It changes the colour of everything in there, including the light that comes back from it. A room with an identity gets it through `spec.attractor.dye`, keeps its layout, and is a different room for the comparison.
- From 8 up `Sheet.dye` says how high the water stood in that cell: 8 + (height above its floor) / 4 cm. `s.tags.tide` is the same level in metres and the same for the whole place, so the line runs straight through over steps, doors and things. Two places whose levels differ are never exchanged for each other.
- Whether a hall is under water is up to `SOAK` in `src/gen/halls.ts`. A request with `want: ['flooded']` always gets one, with `tide: 172` a place that has been under water up to 1.72 m.
- The beach (`beach()` in `src/gen/halls.ts`) has its water towards +v of the pattern. `Sheet.wave` says for each of its cells how far out it is and which way the sea lies, `offshore()` turns that into metres, and the mesher hands both on to the shaders in the vertex colours of floors, walls and water, with an alpha of 0 as the sign. `src/world/surf.ts` has the waves, for the shaders, the sound and the footprints alike.
- The lift (`cabin.ts`) and the round door (`rotor.ts`) are small rooms that are built the same way into many places. The `key` in their style says which lift or door it is, and only places with the same one are exchanged for each other. That happens while nothing but the inside of them is in view (`shut`, `seal`), so nothing is compared but the way out. Nothing else may stand in their cells, no piece of another place may be cut out of them (`bound`), and nobody walks through them (`walk.ts`, `others.ts`).
- The area where things are kept (`src/gen/store.ts`, `decor_store.ts`) lays out its units twice: the large ones before anything else is built around the corridors, the small ones at the end. A unit is a room of its own (`sealed`, kind `unit`), and nobody else decorates it. In its hall the rows are floor that lies 2.5 m higher, with `M.attic` on it, so nothing has to be done for the light or for what one can see.
- One unit is a room of another area. `Director.shelve()` has a place built that contains the same room (`cutKept` in `make.ts`), only that its entrance is a wall with a shut door on it, and the wall has another opening further along. They are moved while neither of the two is in view. What happens at the shut door after that is in `src/game/kept.ts`.
- The room called VISITOR gets what is in it from the director (`Director.held`, `src/gen/keep.ts`): the things they have come across so far, when that was, and what comes next. A new room with an identity needs an entry in `KEEP`: something small that stands for it.
- What is only known when the whole place is there, like the plan made of sand, is filled in afterwards: push a closure to `g.after`, and recompute the `id` of the thing.
- The mesher leaves out things that are not `fixed` and touch cells copied from another place.
- A piece that is cut out of a place takes along what stands in it. A thing may reach through a wall into solid ground (`PropInst.over`), and that ground has to stay solid where the piece is put: `Stamp.hold`.
- A new area needs an entry in each of these: `world/mats.ts`, `gen/biomes.ts`, `gen/gen.ts`, `gen/make.ts`, `gen/halls.ts`, `gen/decor.ts`, `gen/drift.ts`, `gen/decor_told.ts`, `gen/decor_beyond.ts`, `gen/decor_season.ts`, `gen/decor_sea.ts`, `gen/decor_left.ts`, `audio/sound.ts`, `game/scribe.ts`, `game/finds.ts`. Without an entry in `PLANS` (`halls.ts`) its endless places cannot be built. And run `npm run check` early: esbuild says nothing about a missing import, and then every place fails.
- New materials go to the end of `M`. The ids must stay below 200.

## What it should feel like

- Everything stays real. What is wrong are things, rooms and people, never the picture: no filters, no drawing styles. There were rooms once that looked drawn, and any room could turn into one. They were taken out in version 35.1: an effect that can come over any room spoils the best ones too.
- People are rare and far away, or on a screen, in a mirror, behind glass. They are gone when you look for them, and nobody ever does anything to you.
- A thing can move without its place being built again: `Moves` in the renderer moves its triangles, and `shove()` in `src/game/yard.ts` what stands in the way there. Its baked shadow would stay behind, so it has to be made without one (`roam` on the sofa), with a soft spot that comes along.
- If something changes the player's body or camera, they must be able to see why, and to undo it.
- New things are found by walking into them. No signs, no arrows, no bait.
- Nothing in the readme, the commit messages or the list says what there is to find.

## Shaders

- GLSL is compiled in the browser, so `npm run check` says nothing about it. After a change look at one picture, or run `node test/boot.mjs`.
- Water reflects next to nothing from close up: about a third of what is there at a distance of 7 m, half at 12 m. Whatever should be seen in it has to be that far away.
- There are three versions of the main shader, made from the same text by `surfaces()`. The small one knows what is everywhere, and nothing is drawn before it is ready. The large one also knows what is rarely seen, and draws only that. It is compiled in the background and takes seconds longer. So the branch of a rare surface goes into `RARE`, its helpers into `HELP`, and its id must not be in `PLAIN` (`src/world/mats.ts`).
- A third version, `FS_SEA`, is the small one with the sand, the waves and the painted sea. Places with `tags.sea` are drawn with it instead of the small one (`Renderer.by`). It is made when the first of them has been built, and that place is not handed over before it is ready (`Renderer.can`). Whatever only one kind of hall needs is best kept out of the other two like that: it had cost everybody a second at the start.
- Rain. Whatever has `M.rainCeil` over it gets wet. `src/build/drops.ts` divides every such cell into 16 columns of 30 cm and works out where a drop that falls down each of them ends: on the floor or on some thing. That goes into the vertices of the floor, so that it is dry under a table, and into `Built.rain`, from which `src/render/rain.ts` draws the drops. There is no list of drops anywhere: drop number n of a column is where the clock says it is (`Rainfall.clock`), which is why the rain can stand still, go backwards or fall in step. The clock is the same in all places, and what a column does depends on where it is in the free frame, so nobody notices anything when they are moved. An entry in `Rainfall.dry` keeps a circle dry: whoever is standing there, an umbrella that has gone for a walk, or nobody.
- Snow falls in the same columns, wherever the floor is `M.snow` (`src/render/flakes.ts`). The ground in there gets its hollows from noise in the shader, but which way their shadows fall depends on where the lamps are, so the renderer hands over the nearest twelve (`Renderer.lamps`, `slant()`), for the ground and for the footprints alike. After a move the old ones fade out together with the old light. There is one lamp over each scene and nothing in between: an even light makes snow look like paper.
- What only the snow is left of has nothing under it (`MB.falling`, part 25), and comes down piece by piece when `src/game/snow.ts` says where it was touched. It never gets up again, so that thing must not be in view when somebody is moved.
- `FS_WET` is the small one with a wet floor, the same idea as `FS_SEA`, for places with `tags.rain`. The two can meet, so there is one with both.
- Lamps that go on for whoever moves (`src/gen/doze.ts`, `src/game/sensor.ts`, `src/render/sense.ts`): the hall is built like any other, only that these lamps are "unsteady" (`fl: 5`), so all of their light, the bounced light as well, goes into the fourth channel of the light map. That is one number per point for all lamps together, and which of them it came from is not known any more. So the shader guesses: it takes the lamps around a point, weighs them by their distance and asks how many of them are on. One cannot tell the difference, and any number of lamps can go on and off without anything being computed again. `at(x, z)` is the same sum for the processor.
- In a place with such lamps nothing that depends on `floorLight` may forget that the fourth number has to be multiplied by `G.sensor.at(x, z)`.
- `dark` is the only kind of move for which nothing is compared: `Game.appear` puts them anywhere, after `Sensor.black` has said that there has been nothing at all in view that shines or is lit for long enough. `PropMesh.shines` (only known in such places) says which things can be seen in the dark; new materials that glow have to be in `LIT` in `src/world/mats.ts`.
- `HALLS` in `src/render/shaders.ts` holds all of these versions, by bits: 1 the sea, 2 rain, 4 a sun, 8 snow, 16 lamps that go on for whoever moves. `Renderer.like` says which one a place is drawn with. A place only pays for its own when it is there.
- The mirror overhead (`X_FOIL`, `src/render/foil.ts`). `Renderer.reflect` can draw what is below a height as well as what is above it, so the same picture that is made for a shiny floor is made for a ceiling, only at full size, because one looks straight at it. `Game.foil` says whether any of the ceiling is in view. In `Sheet.gloss` bit 1 is a floor that shines and bit 2 a ceiling that does, and `VisibleSet.ray` counts everything up to the next wall as seen once a line of sight has reached one. Nothing with such a ceiling is ever cut out and built somewhere else (`bound`, `computeAnchors`), and nothing in there changes while nobody looks.
- The light of that lamp in the haze is `glow()`, worked out along the line of sight, only between the walls of the hall. It goes for the mirror as well, because the middle of the lamp lies in it.
- Who is only in the mirror is in `FrameOpts.above`. A `Body` can lie down (`lie`: how far arms and legs are spread) and have something else on (`dress`). Where there is a sun they get their light from its side, and a long shadow.
- The cloud (`src/render/cloud.ts`) is drawn by going through a box in small steps. What is in the box are two distances for every point, to the edge of a cloud and to the edge of what it looks like (`src/world/cloud.ts`), and the picture lies somewhere between the two. It goes over everything else at the end, needs a program of its own, and `filmed()` says what a camera sees of it that is not the player.
- Footprints (`src/render/soles.ts`) are small pieces of ground that add light and take it away, blended with `ONE, SRC_ALPHA`. Where they are and who has left them is in `src/game/soles.ts`.
- The loop over the eight beams in `shafts()` costs about 2 s of compiling. Measure before adding more loops.
- All 16 texture units are taken. A pass must bind every sampler its program knows, or WebGL reports two types in one unit.
- The place in the light map is handed on as `centroid`. Without it a pixel at the edge of a face looks a little beyond that edge, into the light of whatever lies next to it in the map, and in a dark hall that is a row of bright dots along the ceiling.
- Special surfaces have ids from 200 (`X_…` in `src/world/mats.ts`), the next free one is 240. `X_GLINT` are eyes that shine back and follow you, `X_RIPPLE` is water in something that is not a room: a skin over whatever is under it, uv in metres, and the strength says how fast it runs along v. Those that are blended over the rest are listed in `isInk`. The last branch in the main shader is water, so a new one needs its own `else if` before it.
- What is behind some windows (`X_VIEW`) has two programs of its own in `src/render/yard.ts`, the yard and the drum. Each is compiled when the first place with such a window is uploaded. Nobody waits for it, and until it is ready the pane is left out. The panes of the round door (`X_PANE`, `src/render/pane.ts`) work the same way, except that a place with that door is only handed over when their program is ready. In the large shader they had cost 3 s. The whole view is worked out in the pane, from its uv (metres to the right of the middle of the wall outside, and up from the floor) and from where the eye is. So two places with the same pane show the same thing, and a swap in front of it is as good as anywhere else.
- `scene()` can draw a second place, or part of one, into the picture of the first: `FrameOpts.drum`. A `Piece` has its own matrix, eye, light and fog, and may have pieces in it.
- Things that move by themselves say so in the vertex (`part`): 20 turns round an upright line (`MB.turning`), 21 floats (`MB.afloat`), 22 is a wing of the round door and is turned by `uTurn`, 23 is a part that somebody can set moving (`MB.loose`), 24 belongs to it but stays on the floor, like its shadow (`MB.lies`), 25 is snow with nothing under it (`MB.falling`). The next free one is 26.
- What is moved at run time goes into a `Moves` map: which thing, and either where to (`[dx, dz]`) or a `Turn`, which turns its loose parts about one axis, each by an angle of its own (`src/game/left.ts`, `swing.ts`, `seats.ts`). The thing is built the way it is at rest, and its descriptors say so, so whatever moves has to come back to exactly that. Until it has, and could be seen, it must be in the way of every swap (`inTheWay`). Angles are right-handed, yaw is not: a turn by a yaw of 30° is an angle of −30°.
- The large version of the shader takes about ten seconds the first time. Nobody waits for it: they go in as soon as nothing in the first view needs it (`Game.soon`). What needs it is left out until it is ready, and after that until they have looked away once (`Renderer.settle`).
- `cast` is a reserved word. `uEye` is the camera. `hash()` returns exactly 1 for one pixel in 65,536. In loops use `textureLod`.

## Sound

- Everything is made in `src/audio/synth.ts`. New sounds are always too loud or too quiet at first: measure them with `tools/loud.mjs`. The background has a mean of −35 to −31 dB, single things −49 to −38 with peaks from −20 to −12.
- Whatever makes a sound once must be placed in the room at once (`spot()`), or it comes from everywhere.

## Tests

- Never start a browser with puppeteer directly. `test/browser.mjs` makes sure that it cannot take hold of the real mouse, runs at the lowest priority and is the only one. The others wait.
- Places are only finished while `G.W.tick()` runs and the page gets time to breathe: `await nap()`. A loop of `G.step()` alone is so fast that nothing is ever ready.
- Puppeteer gives up on a call after a few minutes. Start long loops in the page without waiting for them and ask now and then, as in `tools/rows.mjs`.
- A test that runs out of time on a busy computer says nothing about the game. Run it again before you look for the fault.
- A move that is not clean always has a cause. Three rare ones were only found after hours of walking: `test/where.mjs` names the wall. An explanation counts once it reproduces the fault in the old build.
- A long run is worth as much as the places it saw. Look at `saw` in the output of `test/soak.mjs` before you trust it.
