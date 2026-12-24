# Same From Here

A backrooms you walk through in the browser. It moves you to other places while you are looking, and you don't see it happen.

**To play: double-click `backrooms.html`.** It is one file. No installation, no server, no downloads. It runs in Chrome, Edge and Firefox (all three tested on Windows) and wants a real graphics card. Headphones help.

| | |
|---|---|
| walk | WASD or arrow up/down |
| look | mouse |
| hurry | Shift |
| see what you have found | L |
| stop | Esc (settings, and photos of the places you keep ending up in) |
| see how it is done | Tab (this spoils it, so play a while first) |

Touch and gamepad work too.

## The idea in one picture

Each row is one moment from a real walk. The two pictures in the middle were taken right before and right after you were moved. They are the same picture. Everything around it is not.

![Four swaps, each shown as: behind you before, ahead before, ahead after, behind you now](docs/pull.jpg)

It also works the other way round. You look at the wall for a moment, and then the dog is gone:

![A two-headed dog on a plinth, a look at the wall, and the empty plinth](docs/push.jpg)

## Where you can end up

![Twelve of the places: flooded rooms with round openings, basins and lanes without an end, a mall, cubicles, an exam hall, a departure lounge, a metro station, a row of cinema screens, a foyer, and a street by day and by night](docs/places.jpg)

There are seventeen areas. Two of them are only mentioned further down, where you have to open it. The other fifteen: the yellow rooms, offices, pools, a hotel, a basement, a clinic, somebody's home, a shopping mall, a car park, a school, an airport, a metro station, a cinema, and a street by day and by night. The street is indoors, and so is the runway.

Every area has small rooms and large halls. Every area also has a hall without an end, in which you can walk in one direction for as long as you like. It still has ways out.

**L** opens a list of everything there is to find, grouped by area. Whatever you have not found yet is a line of question marks, and so is the name of an area you have never been in, so you can see how much is left without being told what. The small squares behind a name are the versions of it you have seen. The list is kept in your browser between visits. When the game builds something new for you, it prefers what is still missing from it.

About half of the corridors between places climb or go down, by stairs or by a ramp. Some rooms have steps in them, and some halls have a sunken part.

## The dial

You weren't sure where this should sit between "the player might not notice" and "in your face", so it is a slider: **How much should you notice?** It is on the title screen and in the pause menu, and it works immediately.

| Position | You are put back somewhere about | Feels like |
|---|---|---|
| left end | every 10 minutes | "Was that like this when I came in?" |
| middle (default) | every 5 minutes | You forget about it, and then it gets you |
| right end | every 2 minutes | You start testing the walls |

(Measured with an automatic wanderer that likes to look at things. Someone who marches straight ahead will see less.)

The slider changes more than the pace. It also changes how long something must be out of sight before it may return, whether it moves you while you are still turning, and how it reacts when you are obviously testing it. Unless the slider is close to the right end, looking away and back again to catch it makes it wait.

## How it works

The world is not one map. It is a pile of separate places that have nothing to do with each other, and new ones are generated ahead of you all the time. They are only connected by **views that are identical**.

1. **What can you see?** For every frame the engine works out which floor cells (1.2 m squares) can possibly be in view.
2. **Is there somewhere else that looks like this?** Every cell has a fingerprint of everything in it: walls, heights, materials, lamps, furniture down to the centimetre. If all cells in view have a counterpart in another place, allowing for shifting and quarter turns, then the two views are the same picture.
3. **Move the player.** Nothing changes on screen. What is *outside* the view is now something else.

This is the "this part of the room looks the same as that part of the other room from this angle" notion you asked for. Press Tab to see it live: green is the part of your view that also exists elsewhere, red is what gives it away.

![The seams view: green parts of the picture exist in both places](docs/seams.jpg)

Doors and corridors between places use the same trick. There is a bend in the corridor where you can only see corridor, and that is where you are handed over. This is why going round a block doesn't have to bring you back to where you started.

Stairs are no different. Nothing is on top of anything else, so the floor above is just another place, and it has as little to do with this one as the room behind the next door.

A hall without an end is one block of about 43 by 43 metres that repeats in all directions. When you walk out of it you are put back into the middle one, and since the view is the same, nothing gives it away.

### Places you recognise

Thirty-two kinds of rooms have an identity: something in them, or their shape, that you will know when you see it again. When the generator builds an ordinary area, it copies *corners* of the rooms you already know into it. You walk through a new area, look into one of those corners, and you are standing in the corner of the old room.

### Places you have never seen

Being put back is only fun on the way to somewhere, so the same trick also works in the other direction. The game keeps count of what you haven't met yet: areas, rooms with an identity, the corridor without an end. The longer the last new thing is ago, the more it turns everything round:

- The rooms you know leave you alone.
- Doors you have already been through no longer lead back to where they led before.
- The room you are standing in turns out to be somewhere else. While you are looking at a corner of it, a copy of that corner is built into a place you have never seen, right next to something new. Then you are moved there. You turn round or walk out, and it is not the place you came from.
- A hall without an end lets go of you in the same way. It is enough to look at one of the few pieces of wall in it.

There are no signs or arrows. After two new things it is time for something you know again.

## How far does the idea go?

You said you didn't know to which extent it is possible. This is what I found.

- **It can be exact, not just approximately right.** In the tests every single swap is rendered from both sides and compared pixel by pixel. In the long test runs an automatic wanderer was moved about 3,800 times in 40 hours of play, and none of those moves left a visible patch. Those runs are from before the large halls, the stairs and the street. Since then I have only done short ones, with the same result. Most moves are identical to the last pixel. In the others a few of 129,600 pixels differ (14 at most), on edges that the graphics card happens to round the other way.
- **It hardly ever happens by itself.** Two places rarely share a view by accident unless you are staring at a blank wall. The world has to be generated so that such views exist.
- **The more you see, the harder it gets.** A corner, a wall or a doorway is easy. A big hall never works by accident, but it does when it is built for it: every bay between the pillars is the same everywhere, and the far end disappears in haze. Then a piece of one hall can stand in another, and you can lose the walls of a hall by turning round in it.
- **Light gives it away, not geometry.** The first versions had perfect walls that suddenly got brighter. Now the light you were seeing comes with you and fades into the light of the new place over a few seconds. Stains on carpets and ceilings also come with you.
- **What leaks is what nobody thinks of as being in view.** A polished floor shows things that are behind the edge of what you see directly. And a wall ends in 8 cm of plaster that sticks out into the picture, while the wall itself may be out of sight. That one took hours of walking to show up. So did the last one: the pattern of the carpet travels with you, and after a few hours the numbers for it ran out of digits.
- **Mirrors are off limits.** A mirror shows the whole room, so you are never moved while one is in view. (They have other problems.)
- **Things may move, as long as they all follow the same clock.** The film in the cinema is the same on every screen, and which part of it is on depends only on the time. So you can be moved in the middle of a scene, and the light it throws on the seats goes on as if nothing had happened.
- **Surprise is about timing.** The same trick is dull when it happens at every wall. It never happens when you have only just entered a room, or before you have looked around enough to have an opinion about it.
- **It only works on a grid.** Everything stands on 1.2 m cells and turns by 90 degrees. Free angles would make identical views practically impossible.

## Spoilers: what is in there

<details>
<summary>Better to find out yourself. Open this when you are done.</summary>

- **The same room, attempt 2.** Rooms you know are redrawn while you are away. The dog has seven attempts. None of them is right. This is your quote: somebody described a dog.
- **The descriptions.** The notes on the walls are what the place was told about dogs, beds, rooms and people.
- **Moved rooms.** The room is exactly as you remember, but its doors now lead somewhere else, because it is in a completely different place:

  ![The same waiting room at two addresses](docs/moved.jpg)

- **Emptied rooms.** The room is there, the thing is not. Look away and it may be back. Or the other way round.
- **Endless corridors.** Walking on takes much longer than it should. Turning back doesn't.
- **Endless stairs.** They really go up, step by step. Every landing is floor 0.
- **The stairwell.** It is the same one in many places. One floor up you may be somewhere new, or exactly where you came from.
- **The round stairs.** They stand in the water of a tiled pool room, turn around a column and go up through a hole in the ceiling. Some turns later they come out of a hole in the floor of somewhere else: a hotel, a car park, a lawn. Go up again another time and it is another place. The hole can also be what you find first.
- **Rooms that go on.** You look at one end of a room, turn round, and the rest of it is a hall without an end.
- **The street.** The sky is a ceiling of backlit panels. At night somebody has switched it off, except for the moon. In one garden the moon has been taken down, and each time you come by it hangs lower.
- **The bus stop.** The road comes out of a painted sky and goes back into it. More of them are waiting each time.
- **Mirrors** that show the room as it is supposed to be. Not everything in them is in the room, and you are missing.
- **Televisions** showing the room you are in, from the corner, without you in it. Then other rooms you know.
- **The cinema.** All the doors lead to number four, and in all of them the same film is on. One of the halls shows you the hall itself, seen from the screen. You are not in the picture, or somebody else is standing where you are.
- **Things that change behind you** in ordinary rooms: a chair faces the other way, a door is gone, a lamp is off.
- **Objects that were redrawn badly**: melted fridges, chairs that grew into each other, tables made of carpet.

Added after you said not to hold back:

- **Everybody does what you do.** A hall without an end repeats every 43 metres. After a while, so do you. They walk when you walk and turn when you turn, so you only ever see their backs.
- **Somebody further on.** In an endless corridor somebody is going the same way. With every lap they are a little nearer, but never near enough. When the corridor ends they turn the corner before you do, and then nobody is there. There is also one behind you.
- **Somebody who is only in the water.** Or only in a polished floor. They stand on the other side and look at you. On the other side there is nobody.
- **Everything is larger than it was.** Some holes in the walls are 95 cm high. Walk up to one and do not stop: you duck and fit through, and in the room behind it the door handles are above your eyes. It lasts until you come back through the hole or leave that room by a door. (Until version 20 this came by itself, slowly, while you walked. It felt like a crouch that had got stuck.)
- **Somebody is writing this down.** Some of the screens in the offices have a description of a person on them. It is you, and it is still being written while you read it.
- **The room does not stop when you do.** Stay in the pause menu for a few seconds in a room with chairs or desks in it, then go on.
- **You, attempt 2.** The pause menu has photos of the places that keep happening. You are one of them.
- **One clock in ten is right.** It shows what time it really is, to the second.
- **Where you left off.** Close the page while you are in there. Next time you start in the last room you knew, and somebody has been working on it in the meantime. (Add `?new` to the address to start from the beginning.)
- **Nobody has coloured this in yet.** Some places are only a drawing: paper, pencil, and red where it matters. A doorway can lead from a room into a sketch of the next one, and sometimes the room you are in turns out to have been finished only where you were looking.
- **It had a colour a moment ago.** The colour can also go away again, behind your back.
- **Notes to themselves.** Whoever draws these rooms writes on the walls what still has to be done. On the floor they write what you are going to do.
- **You can hear the pencil.** In a drawing nothing makes a sound but your feet on paper, and somebody behind you who has to draw whatever you are about to look at. When you stop, they stop a moment later.
- **The home.** One more place that keeps happening: a home, marked out on the floor of a large room as large as it is, from memory. Every time you come back, a little more of it is there. (It also says where you are.)
- **This room, 1 : 10.** Another place that keeps happening: a room with a table, and on the table a model of that room. Somebody is standing in it, at the table, looking down at something. They move when you do. The model has no ceiling. The second time you are there, the room has none either, so look up. Later there is a door that somebody did not want, and it leads out onto the table.
- **Every step you take is taken twice more.** Once very quietly, from the table. Once from above.
- **There was only this one wall.** When the game leads you on to somewhere new, it can be to where rooms are made. The corner you were looking at stands there exactly as you saw it. It was built as far as you looked. Behind you there is a dark hall with a camera, some lamps, and an empty chair.
- **You are still in there.** Next to the camera there is a monitor, and on the monitor somebody is standing in that corner with their back to you. Watch for a while. Then look away and back, a few times.
- **The same room, until it is right.** Another hall has a yellow room in it, and then the same room again, and again. In each there is one thing wrong, and somebody has judged it: NO, WORSE, CLOSER, NO. One says ALMOST.
- **Some more of everything.** Chairs, cones, dogs, moons, people. One in every row is facing the other way, and one has been taken.
- **Backstage.** A whole new area around that, with an endless version of its own. The boxes are labelled, the costumes are in your size, and the slate says how often this has been done.
- **They have a museum, and it is about us.** Another new area. One hall is dark, and under each lamp stands one of our things, with a card by somebody who has thought about it a lot and got it wrong.
- **One plinth is empty.** It says VISITOR, and please stand here. Do that. Then look the other way for a while.
- **Pictures of where you have been.** In the white hall hang photos of your walk, taken from what was on your screen, with the time and a note written by hand. Some are from the moments you were moved, and say so. Further on hang the ones from last time, and frames for pictures that have not been taken yet. The pictures stay in your browser. Forgetting the list deletes them too.
- **NOW.** The last picture in the row is of you, looking at the last picture in the row. Stay for a bit. Then look away and back, a few times.
- **A picture of a minute ago** can also hang anywhere else.
- **The book for visitors** has been signed by you every time you were here, and once more, for tomorrow.
- **An evening, behind glass.** Another place that keeps happening: two people are watching television in a living room, and you watch them. It is not the same every time. There is a door on the left. If you go in, look at what is on, and then behind you.
- **The mirrors go down to the floor.** You have never been in one of them. Somebody has left dusty footprints that go up to the glass, and on. Walk into it: nothing happens at all, except that from then on left is right. Everything that is written is the wrong way round, and so is what you hear. Your hands know it, too: right is still right for you.
- **Now there is somebody in the mirror.** They look like you and they do what you do, so you cannot get past them. Keep looking. After a while they understand that they do not have to, and they leave by the door behind you. You can go after them.
- **It was written for this side.** What nobody can read on the walls is meant for those who come out of a mirror. The ones who are in there can read it.
- **To get back out,** find another mirror that goes down to the floor. There is one in about every seventeenth place, and more often for those who are on the wrong side.
- **As it was described.** Things made by somebody who has never seen one, and has only been told about it. What they were told hangs next to it, written by hand, and every word is right. The clock has a face and two hands. The piano has 52 white keys and 36 black ones, in that order. The knives go on the right. There are thirteen of them, in most places one.
- **It was asleep.** Come close to the clock with the face and you can hear it breathe. Then look away for a while and come back.
- **He goes away by himself.** So does the man made of snow. The hat, the coal and the carrot stay.
- **Somebody at the piano.** Look at the piano, then walk away from it.
- **The walls have ears.** Your steps get quieter when you walk past them.
- **The calendar knows what day it is,** and at the end of December there are more trees.
- **The one nobody mentions.** Six of them went to see one. It was dark, and each of them had hold of something else. What they said is on the whiteboard, where they stood is on the floor, and what they built from it stands in the meeting room. All the chairs look the other way. Every time you come back it is a bit closer. The screens have not seen anything.
- **The living room.** The chair has arms and a back, the table has legs, the lamp has a foot. Nobody has told them what else one does with those. You can hear them before you come in. When you know the room well enough it is empty, and from then on one of them can be anywhere.
- **There is a heart in the chest.** Stand next to it and listen.
- **Same from here.** Backstage there is a room in which a corridor has been painted across everything that stands about: canvases, a crate, a chair, the wall. From everywhere but one place it is pieces. The place is marked on the floor. Stand there and it fits together, and then walk on, because it is a corridor now. (The paint shows what is there in a second copy of the same room, seen from the mark, and on the mark one is taken over into that copy. It is the trick of the whole game once more, this time with the instructions on the floor.) When you come back it is another corridor, and people are standing in front of it. They have been painted over as well. From the mark there is nobody. Their footprints lead in and not out again. The last time the corridor is already open, and what has been painted is the wall.
- **Somebody on the other side of the glass.** Some rooms share a pane of ground glass with the room next door, in a window, in a door, or as a piece of the wall. The further away from it something is, the less of it comes through. There can be somebody in there with their back to you. Come closer and they come along, a moment later than you, until both of you stand at the glass. Then stand still.
- **On this side there was nobody.** Look away, and only the mark of the hand is left. Go round: the room is empty. Now look back through the glass, at where you have just been standing.
- **They had all come up to it.** Now and then it is an empty pane until you have looked away from it once.
- **Two feet under a door.** Of the doors that do not open some have light behind them. After a while there is somebody in that light. Go up to the door and wait. They can wait as well, and then they switch it off.
- **The call that was still on.** A telephone hangs down on its cord. Stand next to it and listen: at the other end somebody walks up to a telephone, stops, and says nothing. (It is you, four seconds ago.) If you say nothing for long enough either, they hang up.
- **The room all of this is watched from.** One more place that keeps happening: a desk, three chairs, and a wall of pictures. You have never seen a camera out there, but there must have been one. So this is what it looks like when you are moved: on the left you stand there and look at a wall, and then you are gone, and on the right, where nobody was, you stand and look at a wall. (It is what you really did. The game remembers the last seven minutes of your walk.) Above the pictures it says how often that has been done, and how often you noticed.
- **It does not stop at now.** After that you see yourself come in, and then you see yourself stand there. Compare the time on the pictures with the time above them, and stay. You can then do what you have seen, or not.
- **Somebody else came through there.** The second time there is more on the tape. They know which way you went. Listen, and do not turn round, or do.
- **You are on all of them.** The third time, for a while.
- **It is on already.** The last time only one of them has a picture: somewhere you have not been yet. You are there. It is also where you will come to next.
- **One of the lifts goes.** There are lifts all over the place, and you have learned that they are only doors. One of them has a number above it. Stand in front of it for a moment and it comes. The first time it does not even wait for that.
- **Stay in it and it goes on.** Nobody has to press anything. As soon as its doors are shut its cabin is the same four walls wherever it is, so it can open them on a lawn at night, on a pool or on an office. (Of all the ways to be moved it is the simplest: there is nothing to see that could be different.) On the panel there is a 3 and another 3, a 0 and another 0, no 4, and a button that says YOU.
- **Not every floor is there.** Somewhere on the way it stops, the doors open, and somebody has bricked up the doorway. It thinks about it for a moment and goes on.
- **8 persons, or one.** The mirror in it shows an empty cabin, like all mirrors in here until you have been in one. On one of the rides it is not empty any more: somebody stands where you stand, and you see the back of their head. When the doors open they get out. You can hear them walk past you, and you can only see them in the mirror.
- **The floor called YOU.** Somebody is already standing there when the doors open, with their back to you. They have not turned round so far.
- **Look closely.** Some doors have a number on them, and under the number a small glass eye with light in it. None of these doors opens. Go right up to one, look straight into the eye and keep still. On the other side there is a room, seen from its door. When you straighten up again, that room is behind you.
- **Nobody has opened anything.** It is the only time the game shows you beforehand where it is going to put you. A door and a bit of wall is all you can see from there, so that is all that has to be the same.
- **Somebody was in there a moment ago.** They had their back to you, and then they had not. When you turn round in that room, nobody is in it. The light in the eye goes out for a few seconds, though: now somebody is looking through it from the other side.
- **You, at a door.** Sometimes the room on the other side is the one you are in, seen from the wall across. Stay a little longer. Somebody comes in and stands right behind you, and you can hear them walk. When you turn round there is nobody, as usual.
- **They can do that as well.** Somebody comes up to the door from the other side and puts a hand over the eye. It stays dark for a while.
- **Three knocks,** on a door you have just gone past. If you go back and look through it, you see them leave.
- **A living room that hangs from the ceiling.** You walk on white plaster. The sofa, the table and the television hang over your head, and the lamp stands up from the floor on its cord. Only the big mirror shows the room the way it is meant. In there, you are the one who is upside down.
- **The people downstairs.** In the mirror somebody sits on the sofa and watches television, and they hear every step you take. Walk about for long enough and they get up, fetch the broom and knock on their ceiling, which is your floor, right next to your feet. Keep still for a while and they put it back and sit down again. In the room itself there is never anybody. There are only steps overhead.
- **They get to know you.** The second time they find you in the mirror and look at you. The third time there is something written on the floor, and a stepladder under it. The fourth time the whole house has come to listen. Whoever you are about to step on steps aside.
- **They have come up.** In the end their furniture stands on your side of the room and the mirror is only a mirror. They sit on the sofa behind you. Turn round.
- **As it was described, the second lot.** A zebra crossing, from one side of the road to the other. A sleeping policeman who slows down the cars, has taken off his cap and snores. A manhole that fits exactly one man, sometimes with the lid lying next to it. A fork in the road.
- **More of what they were told.** A palm with the palms at the top. A coat stand that wears the coat. Books that each have a spine and leaves. A computer with a tower, windows, a board with keys and a mouse. A television with small people in it, who do not know that you are there. A refrigerator where it is always winter, and somebody has gone in. A ceiling fan with four blades. An umbrella that goes with the rain. A washbasin that is hot on the left and cold on the right. A flower bed with the flowers asleep. A cat that lands on its feet however it falls. A grandfather clock that stands in the hall and counts under its breath.
- **What becomes of a coat.** The stand wears it when nobody else does. Look away for a while, and it does not: there is only what was in it, with shoulders and a head, because something had to hang on something. A little later, somewhere else, somebody in a coat and a hat walks from one corner to another, a long way off. They do not look round. Go after them, and they are standing right behind the corner with their back to you, and there is nobody in it. After that it is over, until another coat goes missing.
- **The hole for a man** is shut more often than not. When you have been away from it for a while, the lid may lie next to it.
- **In the light of the projector.** In the cinema the projector stands in the hall itself, behind the last row, and one can see its light in the air. Walk into it and you are in the picture, and the closer you are to the lamp the larger you are. That is only how light works.
- **Somebody else is in the light.** Steps come along the row. A second shadow walks into the picture, stops next to yours, turns its head and puts a hand on your shoulder. In the hall there is nobody. Whenever you have looked round for them and look back, they have got a little further, and after the hand they are gone.
- **They have been there all the time.** Between the credits and the beginning it is dark for a moment, and then there is nothing on but white light. That is when you see who has been standing next to you.
- **Your own shadow** is not always reliable. Now and then it is a little late, by a bit more than a second in the end. And if you stand still for too long it walks out of the picture without you. Look away and it is back, as if nothing had been.
- **Behind the screen.** Some screens stand on their own, and one can walk round them. From behind you see the film the wrong way round, and somebody who is standing in front of it. They turn their head to where you are. Go round, and there is only the hall.
- **Ceiling fans** of the ordinary kind turn in hotels, homes and schools. They are there so that you stop looking up.

No monsters, no jump scares.

</details>

## Working on it

Needs Node. `npm install` once, then:

```
node build.mjs            build backrooms.html
node build.mjs --dev      the same, readable
node build.mjs --out x.html   a trial copy; the tests take it with PAGE=x.html
node build.mjs --page x.html     also write it without the outer <html>, for hosts that add their own
npm run check             type check
npm test                  generator tests, about six minutes
node test/soak.mjs 1 60 .5       a wanderer explores for you and proves every swap (seed, minutes, dial)
```

Useful when changing something:

| | |
|---|---|
| `LONG=420 node test/soak.mjs 1 900 .5` | about an hour of play in 7 minutes; also watches memory and dead ends |
| `node test/route.mjs 1,2 60 .5` | what a wanderer finds and when: new areas and rooms, the longest wait, how often it was put back or led on. With `LOST=1` it never looks for a way out |
| `node test/all.mjs` | every check that needs a browser, one after the other, about half an hour |
| `AREA=10 node test/soak.mjs 1 30 .5` | the same in one area only (0 to 16, in the order of `src/gen/biomes.ts`). `WIDE=1` builds halls without an end as often as possible, `LIFTS=1` a lift wherever there is room for one, and a wanderer who likes to ride it, `EYES=1` a wanderer who cannot go past a door with an eye in it, `PAGE=x.html` tests another build |
| `node test/endless.mjs 2,10 out.jpg` | walks across the seams of the endless halls and compares every one |
| `node test/climb.mjs 1 8 out.jpg` | the same for corridors that climb |
| `node test/well.mjs 1 10 out.jpg` | up and down the stairwell, ten floors |
| `node test/turn.mjs 1 4 out.jpg` | up and down the round stairs, four times |
| `node test/laps.mjs out.jpg 1 6` | how endless corridors and stairs put you back |
| `node test/easel.mjs out.jpg` | walks to the mark a picture is right from, and on into the picture: does the frame in which it becomes real stand out? |
| `node test/beyond.mjs out.jpg [areas]` | walks up to ground glass, to a door with light under it and to a telephone, waits, looks away, goes round to the other side: does all of it happen, in the right order, and can one see it? |
| `node test/watch.mjs out.jpg [versions]` | walks about, is moved, walks on and comes into the room everything is watched from: do the pictures show what really happened, does it go on from there the way it should, and what does it cost? |
| `node test/ride.mjs 1 5 out.jpg [area]` | waits for the lift, gets in, rides five floors and gets out again: can one see any of the moves, does everything happen that can happen on the way, and do the doors shut behind them? |
| `node test/peep.mjs out.jpg [areas]` | goes up to a door with an eye in it and looks through it, five times: does everything one can see there happen, is it dark when they are moved, and is nothing left of it afterwards? Then somebody has to knock, but only behind them |
| `node test/coat.mjs out.jpg [areas] [areas]` | takes the coat off its stand behind their back and waits until somebody goes by in it: do they come out from where nobody could see them, and is it standing there afterwards without anybody having seen it arrive? Then the same with the lid of the manhole |
| `node test/shade.mjs out.jpg [places]` | stands in the light of a projector: are they in the picture, and does their shadow come along when they are put somewhere else? Then somebody comes along the row, and it looks for them in the hall, where nobody may be |
| `node test/below.mjs out.jpg [versions]` | walks about over the heads of the people downstairs until one of them has had enough: do they get up, find the broom, knock right next to the feet, and sit down again once it is quiet? |
| `node test/glass.mjs out.jpg 0,2` | walks into the mirror and out again, frame by frame: does the one in which it happens stand out? `node test/panes.mjs 1 40` is a long walk into every mirror on the way (`MARK=1`: with the room of the mirror as the first one that keeps happening) |
| `node test/where.mjs 1 1` | when a swap is not clean: which walls and floors the differing pixels belong to, and why. `EVIDENCE=2e-4 node test/soak.mjs …` keeps a picture of the worst swap even if it is that small |
| `node test/corners.mjs 1` | puts somebody into the tightest corners there are and lets them walk out |
| `node test/slow.mjs 2 4` | what a computer gets that builds four times slower. With `FLAKY=3`, every third place cannot be built at first |
| `node test/chances.mjs 1 20 .5` | how often you would be put back, and what prevented it |
| `node test/pull.mjs out.jpg 1 30 .8` | makes pictures like the ones above |
| `node test/contact.mjs out.jpg 1 "0,1,2" 5` | photos of whole areas |
| `node test/props.mjs out.jpg "dog:v=3;chair:qm=.4"` | photos of single objects |
| `node test/list.mjs out.jpg` | the list of what has been found: empty at first, filled by a walk, still there on the next visit |
| `node test/scene.mjs out.jpg dog:2 1` | photos of one landmark at one attempt |
| `BROWSER=firefox node test/first.mjs out.jpg` | the first seconds as a visitor gets them, in another browser |

The tests stay out of your way: no matter how many you start, they share a fifth of the processors at the lowest priority, only one test browser is open at a time, and it never touches the real mouse. `CORES=16` lets them have more. The browser tests need Chrome.

Where things are:

| | |
|---|---|
| `src/world/` | cells, fingerprints, what is visible, the search for identical views |
| `src/gen/` | generating places; `attractors.ts` has the thirty-three rooms, `halls.ts` the large halls, `field.ts` the endless ones, `well.ts` the stairwell, `wind.ts` the round stairs, `cabin.ts` the lift, `props_*.ts` the objects |
| `src/game/director.ts` | decides **when** you are moved. All the pacing is here |
| `src/build/` | meshes and baked light, in background threads |
| `src/render/` | WebGL2 renderer and generated textures |
| `src/audio/`, `src/ui/` | generated sound, the paperwork |

To add a room of your own, add an entry to `src/gen/attractors.ts`. `node test/run-unit.mjs kin` tells you whether you can be pulled into it without a seam.
