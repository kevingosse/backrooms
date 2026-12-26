# How it works

This page spoils the trick, and a little of what there is to find. [Back to the front page](../README.md)

The world is not one map. It is a pile of separate places that have nothing to do with each other, and new ones are generated ahead of you all the time. They are only connected by **views that are identical**.

1. **What can you see?** For every frame the engine works out which floor cells (1.2 m squares) can possibly be in view.
2. **Is there somewhere else that looks like this?** Every cell has a fingerprint of everything in it: walls, heights, materials, lamps, furniture down to the centimetre. If all cells in view have a counterpart in another place, allowing for shifting and quarter turns, then the two views are the same picture.
3. **Move the player.** Nothing changes on screen. What is *outside* the view is now something else.

Press Tab in the game to see it live. Green is the part of your view that also exists elsewhere, red is what gives it away:

![The seams view: green parts of the picture exist in both places](seams.jpg)

Doors and corridors between places use the same trick. There is a bend in the corridor where you can only see corridor, and that is where you are handed over. This is why going round a block doesn't have to bring you back to where you started.

Stairs are no different. Nothing is on top of anything else, so the floor above is just another place, and it has as little to do with this one as the room behind the next door. Where there is a hole in the floor, what you see through it is a second picture, drawn for an eye that is one storey higher in the place below, and a third one through the hole in that. The place below can be this one. Or it can be any of a pile of places that have a hole of the same size, and which of them is below which is decided while you look down.

If there are stairs in the hole you can simply walk down. As soon as your eyes are below the floor you are handed over to the place whose picture you have been looking at, and as you are seeing it from the same spot as before, nothing changes. Nothing has to look alike for that, because for once you can see where you are going.

The lift that never stops works like that, too, only that there is a wall between two floors. While you ride past it, the upper part of the picture is one place and the lower part another, and the line between them is always on that wall. Half way up, when there is nothing in front of you but wall, you are handed over.

One move leads nowhere at all. If a corridor has the same carpet on its floor and on its ceiling, its lamps half way up the walls, and a sign at the end that reads the same upside down, then it *is* the same upside down. In the middle of it you are turned over, and the picture stays the same. The place has no idea. It is only you who have your feet up now, and what you walk out onto is the ceiling of the next room.

Under water it is easier still. Seen from below, the surface of a pool lets you see out only through one round window straight overhead, and everything there is outside fits into it. The rest of the surface is a mirror. That has nothing to do with this game, it is what light does. So whoever walks about at the bottom and doesn't look up sees nothing but the pool, and exactly the same one is in many other places. As soon as the window has been out of the picture for a moment you are handed over, and you come up somewhere else.

A hall without an end is one block of about 43 by 43 metres that repeats in all directions. When you walk out of it you are put back into the middle one, and since the view is the same, nothing gives it away.

## Places you recognise

Forty-four kinds of rooms have an identity: something in them, or their shape, that you will know when you see it again. When the generator builds an ordinary area, it copies *corners* of the rooms you already know into it. You walk through a new area, look into one of those corners, and you are standing in the corner of the old room.

Each row here is one moment from a walk in an early version. The two pictures in the middle were taken right before and right after the move:

![Four swaps, each shown as: behind you before, ahead before, ahead after, behind you now](pull.jpg)

It also works the other way round. You look at the wall for a moment, and then the dog is gone:

![A two-headed dog on a plinth, a look at the wall, and the empty plinth](push.jpg)

## Places you have never seen

Being put back is only fun on the way to somewhere, so the same trick also works in the other direction. The game keeps count of what you haven't met yet. The longer the last new thing is ago, the more it turns everything round:

- The rooms you know leave you alone.
- Doors you have already been through no longer lead back to where they led before.
- The room you are standing in turns out to be somewhere else. While you are looking at a corner of it, a copy of that corner is built into a place you have never seen, right next to something new. Then you are moved there. You turn round or walk out, and it is not the place you came from.
- A hall without an end lets go of you in the same way. It is enough to look at one of the few pieces of wall in it.

There are no signs or arrows. After two new things it is time for something you know again.

## The slider

"How much should you notice?" changes more than the pace. It also changes how long something must be out of sight before it may return, whether it moves you while you are still turning, and how it reacts when you are obviously testing it. Unless the slider is close to the right end, looking away and back again to catch it makes it wait.

(The times on the front page were measured with an automatic wanderer that likes to look at things. Someone who marches straight ahead will see less.)

## How far does the idea go?

When this was started, nobody knew to which extent it is possible. This is what came out.

- **It can be exact, not just approximately right.** In the tests every single swap is rendered from both sides and compared pixel by pixel. The longest runs were made with an early version: an automatic wanderer was moved about 3,800 times in 40 hours of play, and none of those moves left a visible patch. Every version since has had shorter ones, with the same result. Most moves are identical to the last pixel. In the others a few of 129,600 pixels differ, on edges that the graphics card happens to round the other way.
- **It hardly ever happens by itself.** Two places rarely share a view by accident unless you are staring at a blank wall. The world has to be generated so that such views exist.
- **The more you see, the harder it gets.** A corner, a wall or a doorway is easy. A big hall never works by accident, but it does when it is built for it: every bay between the pillars is the same everywhere, and the far end disappears in haze. Then a piece of one hall can stand in another, and you can lose the walls of a hall by turning round in it.
- **Light gives it away, not geometry.** The first versions had perfect walls that suddenly got brighter. Now the light you were seeing comes with you and fades into the light of the new place over a few seconds. Stains on carpets and ceilings also come with you.
- **What leaks is what nobody thinks of as being in view.** A polished floor shows things that are behind the edge of what you see directly. And a wall ends in 8 cm of plaster that sticks out into the picture, while the wall itself may be out of sight. That one took hours of walking to show up. So did the last one: the pattern of the carpet travels with you, and after a few hours the numbers for it ran out of digits.
- **Mirrors are off limits.** A mirror shows the whole room, so you are never moved while one is in view. (They have other problems.)
- **Things may move, as long as they all follow the same clock.** If what moves depends only on the time, it is the same in both places, and you can be moved in the middle of it.
- **Surprise is about timing.** The same trick is dull when it happens at every wall. It never happens when you have only just entered a room, or before you have looked around enough to have an opinion about it.
- **It only works on a grid.** Everything stands on 1.2 m cells and turns by 90 degrees. Free angles would make identical views practically impossible.
