# Working on it

This page is for people who want to change something. The names of the files and tests give away a lot of what is in the game. [Back to the front page](../README.md)

Before you change something, have a look at the [notes](notes.md): conventions, limits and traps.

It needs Node 22 or newer. `npm ci` once, then:

```
node build.mjs                build backrooms.html, the whole game in one file
node build.mjs --dev          the same, readable
node build.mjs --watch        again after every change
node build.mjs --out x.html   a trial copy; the tests take it with PAGE=x.html
node build.mjs --page x.html  also write it without the outer <html>, for hosts that add their own
node build.mjs --site site --url https://…   the folder a web server needs: index.html and the preview picture
npm run check                 type check. esbuild does not do that, so run it before anything else
npm test                      generator tests, about six minutes
node test/soak.mjs 1 60 .5    a wanderer explores for you and proves every swap (seed, minutes, dial)
```

Whatever is pushed to `master` is built and [put online](https://kevingosse.github.io/backrooms/) by `.github/workflows/pages.yml`. The generator tests run on GitHub as well, on four machines at once, so they are done in a few minutes. The others need a browser with a real graphics card, so they only run on a computer that has one. Run those that fit your change before you push.

## Where things are

| | |
|---|---|
| `src/core/`, `src/world/` | cells, fingerprints, what is visible, the search for identical views |
| `src/gen/` | generating places: `make.ts` puts one together, `attractors.ts`, `named.ts` and `storeys.ts` have most of the forty-six rooms with an identity, `chamber.ts` the inside of the loudspeaker, `machine.ts` the one with the machine (`site.ts` is what they are put together with), `stock.ts` what is in that, `topple.ts` rooms that have been tipped over, `halls.ts` the large halls, `field.ts` the endless ones, `well.ts` the stairwell, `wind.ts` the round stairs, `cabin.ts` the lift, `stops.ts` the other one, `rotor.ts` the round door, `upside.ts` the way onto a ceiling, `plunge.ts` the deep end, `tiers.ts` the stairs through all areas, `decor*.ts` what stands where, `props_*.ts` the objects |
| `src/build/` | meshes and baked light, in background threads |
| `src/render/` | WebGL2 renderer and generated textures |
| `src/game/director.ts` | decides **when** you are moved. All the pacing is here |
| `src/game/` | the walk itself, the list of finds, and everybody who isn't there when you look |
| `src/audio/`, `src/ui/` | generated sound, the paperwork |
| `test/` | `*.test.ts` run in Node, `*.mjs` in a browser |
| `tools/` | small programs that answer one question each, see [below](#tools) |

To add a room of your own, add an entry to `src/gen/attractors.ts`. `node test/run-unit.mjs kin` tells you whether you can be pulled into it without a seam.

## Tests that need a browser

They need Chrome, and some also run in Firefox. They stay out of your way: no matter how many you start, they share a fifth of the processors at the lowest priority, only one test browser is open at a time, and it never touches the real mouse. `CORES=16` lets them have more. `CHROME=/path/to/chrome` if it isn't in the usual place.

| | |
|---|---|
| `node test/all.mjs` | every check that needs a browser, one after the other |
| `LONG=420 node test/soak.mjs 1 900 .5` | about an hour of play in 7 minutes; also watches memory and dead ends |
| `AREA=10 node test/soak.mjs 1 30 .5` | the same in one area only (0 to 18, in the order of `src/gen/biomes.ts`). `WIDE=1` builds halls without an end as often as possible, `LIFTS=1` a lift wherever there is room for one, and a wanderer who likes to ride it, `RUN=1` a long escalator in every other place, `ROUND=1` the same with the round door, `LEFT=1` keeps things moving that somebody has just let go of, `EYES=1` a wanderer who cannot go past a door with an eye in it, `FALL=1` one who cannot go past an opening in the floor, `SHAFT=1` such openings as often as possible, each into another place, `BELT=1` a lift that does not stop wherever there is room for one, and a wanderer who rides in it and gets out again, `OVER=1` ceilings one can walk on, and one who goes and does it, `DIP=1` a deep pool in as many halls as possible, and one who goes down into it and looks up now and then, `TIER=1` the stairs through all areas as often as possible, and one who likes to climb them, `WET=1` puts water into every hall, `SEA=1` with `AREA=2` makes them beaches, `TODAY=24,5,1` makes it Christmas, `PAGE=x.html` tests another build |
| `node test/route.mjs 1,2 60 .5` | what a wanderer finds and when: new areas and rooms, the longest wait, how often it was put back or led on. With `LOST=1` it never looks for a way out |
| `node test/endless.mjs 2,10 out.jpg` | walks across the seams of the endless halls and compares every one |
| `node test/climb.mjs 1 8 out.jpg` | the same for corridors that climb |
| `node test/well.mjs 1 10 out.jpg` | up and down the stairwell, ten floors |
| `node test/turn.mjs 1 4 out.jpg` | up and down the round stairs, four times |
| `node test/laps.mjs out.jpg 1 6` | how endless corridors and stairs put you back. With `LEFT=1` there is something all the way along that somebody has just let go of, and now and then the walker looks back |
| `node test/easel.mjs out.jpg` | walks to the mark a picture is right from, and on into the picture: does the frame in which it becomes real stand out? |
| `node test/beyond.mjs out.jpg [areas]` | walks up to ground glass, to a door with light under it and to a telephone, waits, looks away, goes round to the other side: does all of it happen, in the right order, and can one see it? |
| `node test/watch.mjs out.jpg [versions]` | walks about, is moved, walks on and comes into the room everything is watched from: do the pictures show what really happened, does it go on from there the way it should, and what does it cost? |
| `node test/ride.mjs 1 5 out.jpg [area]` | waits for the lift, gets in, rides five floors and gets out again: can one see any of the moves, does everything happen that can happen on the way, and do the doors shut behind them? |
| `node test/round.mjs 1 5 out.jpg [area]` | walks into the round door and out again without ever stopping, waits until it has come to rest, then goes round and round and gets out: can one see any of the moves, does it carry them along, and can they always get out? |
| `node test/peep.mjs out.jpg [areas]` | goes up to a door with an eye in it and looks through it, five times: does everything one can see there happen, is it dark when they are moved, and is nothing left of it afterwards? Then somebody has to knock, but only behind them |
| `node test/coat.mjs out.jpg [areas] [areas]` | takes the coat off its stand behind their back and waits until somebody goes by in it: do they come out from where nobody could see them, and is it standing there afterwards without anybody having seen it arrive? Then the same with the lid of the manhole |
| `node test/shade.mjs out.jpg [places]` | stands in the light of a projector: are they in the picture, and does their shadow come along when they are put somewhere else? Then somebody comes along the row, and it looks for them in the hall, where nobody may be |
| `node test/below.mjs out.jpg [versions]` | walks about over the heads of the people downstairs until one of them has had enough: do they get up, find the broom, knock right next to the feet, and sit down again once it is quiet? |
| `node test/laundry.mjs out.jpg [versions]` | stands in front of the machine until it is done: is a room they know in it, does it turn round four times and rest, and is that room found afterwards the way it came out, but not before? |
| `node test/yard.mjs out.jpg [versions]` | looks out of the large window until everything has happened that can happen out there, and turns round now and then: does the one opposite do what they do, is everybody gone when they look, and is what has been moved really in the way where it is now? Version 9: the small windows in other places |
| `node test/shore.mjs out.jpg [seeds]` | walks along the water and looks back, twice, stands still, and goes to see who is in the huts: is there somebody else, does nothing ever appear while it is being looked at, and is nobody there in the end? |
| `node test/left.mjs out.jpg [chair,door,…]` | comes in while something is still moving, for each of the things that can: does it come to rest exactly the way it was built, and is nobody put anywhere else while they could see it move? Also walks through a door that swings, and watches the seats of a cinema until the film is over |
| `node test/rain.mjs out.jpg [bound,step,spot,red,baro,thunder,cloud] [seed]` | stands in the rain and walks in it: does it stop with them, go up again, fall into step, and does whoever comes to see them stay out of reach of every exchange of places? Then the barometer, the thunder, and the cloud from three sides |
| `node test/sun.mjs out.jpg [seed]` | looks up and down in the hall with half a sun: is there somebody in the ceiling, nobody on the floor, do they only move while nobody looks, and does it end the way it should? |
| `node test/snow.mjs out.jpg [seed 8]` | walks through the hall with the snow: is there a track, does it lead to somebody, do they go when one comes close, does what one walks into come down and stay down, and can nobody be moved while any of that is in view? |
| `node test/sensor.mjs out.jpg [lamps,come,ran,meet,still,walk]` | the halls where the light goes on for whoever moves: does it go on in time and out again, do the lamps of somebody else come, go on above whoever stands still, and run from whoever moves, do two of them meet, and are they somewhere else after it was dark, but not the first time? |
| `node test/store.mjs out.jpg [kept,books,data,ways] [seed:area,…]` | the area where things are kept: is somebody who walks into a room that is kept there moved once and without a trace, does the door come down behind them, with everything one hears and the light under it, is there a way out, do the books know who is in, and can every open door be walked through and no other? |
| `node test/escalator.mjs out.jpg [long,short,up] [area:seed:sign,…] [area:seed,…]` | gets on, stands still, and is carried: at the right speed, without a jolt, up and down? Can one see it when the long one puts them back, who comes the other way, are there pictures, does it end? And who is taken up to where nothing is |
| `node test/named.mjs out.jpg [board,dance,living,mush,tea] [seed]` | the rooms with names: does everything in them change only while nobody looks, do they hear somebody coming, and does nobody see who is not there? |
| `node test/deep.mjs out.jpg [fall,ball,chair,who,next,chain,brink] [seed]` | the room that is its own cellar: does nobody see that whoever falls is put back up, do they get out again, does the ball come back and the chair not, and does whoever is one storey down do what they do until they are looked at for too long? Does a room next door that is higher or goes further down not stand in another storey (`next`)? And where every storey is another place (`chain`): is there always one more, does nobody see that they go from one to the next, and do they get out somewhere else? Does whoever else looks into it (`brink`) come and go unseen? What has been seen after all is in `out-torn.png`. `node test/run-unit.mjs deep` has the pushing and falling without a browser |
| `node test/belt.mjs out.jpg [ride,who,gaps] [seed] [areas]` | the lift that does not stop: rides up and down past eight areas, looking round. Can one see any of the moves, is there a gap anywhere, at any height, that one can look out through, and are those in the picture who come along now and then? How it moves, and what somebody can do in it who does not do what one should, is in `test/belt.test.ts` |
| `node test/upside.mjs out.jpg [over,walk,who,self,film,gaps] [seed] [areas]` | the ceilings one can walk on: does nobody see that they are turned over, wherever they look, on the way there and on the way back? Then out, across and down again on foot. Are their steps in the picture, and whoever sees them from below, and they themselves later on, and their shadow in a film? Is there a hole anywhere that one can only see from up there? Whether one gets there, across and nowhere else, in every area, is in `test/upside.test.ts` |
| `node test/plunge.mjs out.jpg [swap,walk,chair,feet,rim,phone,gaps,sound] [seed] [areas]` | the deep end: is whoever is down there moved without a trace, wherever they stand and look, and never while they can see where they are? Then down on foot and up again somewhere else. Is everybody in the picture who is on the other side of the water, and gone when one gets there? Is there a hole anywhere, seen from either side? Does one hear that one is under water, and that one is not any more? Whether it is the same pool in every area, down to its light, and whether one gets in and out, is in `test/plunge.test.ts` |
| `node test/tier.mjs out.jpg [walk,who,gaps,live] [seed] [areas]` | the stairs through all areas: up one floor and down two from each of them, on foot. Can one see that one is moved, does anything jerk? Is whoever goes round in there in the picture, on all floors but this one, does it get dark, and who is there afterwards? Is there a hole anywhere, or a piece of another room where none should be, seen from the rail, from the stairs and from the rest of the place? And do they turn up by themselves, with the floors above and below ready in time (`live`)? Whether one can get around, up and down in every area, and that nobody appears or leaves in view, is in `test/tier.test.ts` |
| `node test/hourly.mjs out.jpg [area:seed,…]` | the small house on the wall: is it shut until the hour, does somebody come out, do they call as many times as it is late, and is it shut again afterwards? |
| `node test/band.mjs out.jpg [area:seed,…]` | the loudspeaker: do they play and are they in time, do they notice somebody one after the other, does what they play stop in the same order, are they gone when nobody has been looking, is it quiet everywhere then, and is it as it should be the second and the third time? |
| `node test/den.mjs out.jpg [loop,1,2,3,4,lead,edge] [seed of the first box:of the room:of the next box]` | being in the loudspeaker: they look into one, are in it, and look into the next one. Does whoever looks in do what they did themselves, does it get darker, do they go again, and are they in the next box, doing what they did in there? Then the other times: whoever goes past, whoever has been there all along, all of them at once, and themselves. `lead`: is it the next place they are led to once they have looked in? `edge`: from more than sixty places in there, does anything of the rooms next door stick out beside what is behind the bars? |
| `node test/vend.mjs out.jpg [buy,who,self,rest] [seed]` | the machine, with the director behind it. Does it go on when somebody comes, is a room chosen when they have looked at it for long enough and not before, do all ways out lead to exactly that one then, has everything in it come down, and does somebody else buy one after them, once? Does the one who lives there look back, and are they out in time? What if it is the room they are in, and what if there is nothing else left? |
| `node test/fans.mjs out.jpg [area:seed,…]` | those who look to the left and to the right: do they go on like that as long as nobody is near, do all of them look at whoever stands in front of them, and follow them, and let them go, and can nobody be moved while they do? |
| `node test/early.mjs out.jpg [seed]` | goes in at once, before everything can be drawn: does what is missing stay away while it is looked at, and is it there the next time? |
| `node test/wake.mjs out.jpg [area:seed]` | stands still in shallow water until somebody comes: are there rings where nobody is, do they only show in the water, do they stop in front of the player and go on past them, and is nobody there afterwards? |
| `node test/glass.mjs out.jpg 0,2` | walks into the mirror and out again, frame by frame: does the one in which it happens stand out? `node test/panes.mjs 1 40` is a long walk into every mirror on the way (`MARK=1`: with the room of the mirror as the first one that keeps happening) |
| `node test/where.mjs 1 1` | when a swap is not clean: which walls and floors the differing pixels belong to, and why. `EVIDENCE=2e-4 node test/soak.mjs …` keeps a picture of the worst swap even if it is that small |
| `node test/corners.mjs 1` | puts somebody into the tightest corners there are and lets them walk out |
| `node test/slow.mjs 2 4` | what a computer gets that builds four times slower. With `FLAKY=3`, every third place cannot be built at first |
| `node test/chances.mjs 1 20 .5` | how often you would be put back, and what prevented it |
| `node test/pull.mjs out.jpg 1 30 .8` | makes pictures of moves, before and after |
| `node test/contact.mjs out.jpg 1 "0,1,2" 5` | photos of whole areas |
| `node test/props.mjs out.jpg "dog:v=3;chair:qm=.4"` | photos of single objects |
| `node test/scene.mjs out.jpg dog:2 1` | photos of one room with an identity, at one attempt |
| `node test/list.mjs out.jpg` | the list of what has been found: empty at first, filled by a walk, still there on the next visit |
| `BROWSER=firefox node test/first.mjs out.jpg` | the first seconds as a visitor gets them, in another browser |

## Tools

Those that end in `.ts` ask the generator and need no browser: `node tools/run.mjs tools/plan.ts …`. Those that end in `.mjs` take pictures or measure in one. The first line of each file says what it wants to know. Areas are numbers from 0 to 18, in the order of `src/gen/biomes.ts`.

| | |
|---|---|
| `plan.ts out.png 1 4 3` | floor plans |
| `find.ts piano 0,3,6 1 20` | the places that have one of these |
| `whois.ts 0,3,20.4,17.5` | what stands near that point |
| `views.ts dog 5 0,1`, `revdiff.ts dog 0 1` | a room with an identity: from how many views can one be moved into it, and do its versions differ where they must not? |
| `overlap.ts 0 1 20`, `poke.ts 1`, `inside.ts` | things that stand inside each other, stick through walls or are inside out |
| `toldwhere.ts 1 10`, `toldone.ts 1 20 0:coat` | where the described things end up, and how often one of them finds a place |
| `told.mjs out.jpg "0:5:coat=coatstand:3:1" 640 3` | pictures of them where the game has put them: area, seed, which one, what it is made as, from how far away, how high up one looks |
| `layout.ts 1`, `ends.ts`, `greet.ts 1` | why layouts fail |
| `vcount.ts "chair;bed:w=1.4"` | how many corners a thing has |
| `things.mjs out.jpg 3 640 "chair@25,2.2,1.62,.5"` | a thing from chosen sides |
| `close.mjs out.jpg 0:3:chair:2:-.4` | a thing where it stands in a place. `SPEC='{"tide":172}'` adds something to the request for the place |
| `land.mjs out.jpg dog 0,1,2`, `stand.mjs` | a room with an identity, all versions (`1p`, `1b`: version 1 after it has been washed), or from chosen places |
| `rooms.mjs out.jpg 0:3`, `tour.mjs out.jpg 0,3,7`, `wide.mjs out 0:7` | every room of a place, random views of an area, large views without writing |
| `rows.mjs out 1 60` | moves, before and after, as large pictures |
| `speed.mjs 0:7`, `loud.mjs tv` | how long a picture takes (`PITCH=0.9`: looking up), how loud a sound is |
| `hear.mjs 12 "S.muzak(o,t,0,.5)"` | the same for a sound that is not in the game yet; `--wav out.wav` to listen to it |
| `online.mjs https://… out.jpg` | the game at its real address, as a visitor gets it |

Things to add to the address: `#123` starts with seed 123, `#found=…` brings a list of finds along, `?new` starts from the beginning even if you have been here before, and `?manual` does nothing at all until a test tells it to.
