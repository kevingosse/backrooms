# Same From Here

A backrooms you walk through in the browser. It moves you somewhere else while you are looking, and you don't see it happen.

### [▶ Play it](https://kevingosse.github.io/backrooms/)

It wants a computer with a real graphics card, and headphones help. There are no monsters and no jump scares, but it isn't meant to be comfortable.

![A bed standing in a large flooded hall with tiled columns and daylight from above](docs/hall.jpg)

| | |
|---|---|
| walk | WASD or arrow up/down |
| look | mouse |
| hurry | Shift |
| see what you have found | L |
| pause | Esc |
| see how it is done | Tab (this spoils the trick, so play a while first) |

Touch and gamepad work too. Tested in Chrome and Firefox on Windows.

## The idea

You are looking at a wall. Somewhere else there is a wall that looks exactly the same from where you stand. So you can be put in front of that one instead, and nothing on your screen changes. Then you turn round.

![Four pictures. Ahead of you: a wall with a doorway, before and after, both the same. Behind you: before, a dark corner; after, a room with a thing on a plinth](docs/before-after.jpg)

These are from a real walk, taken right before and right after one move. The two on the left are the same picture: of 129,600 pixels, one is different.

The world is not a map. It is a pile of separate places that have nothing to do with each other. New ones are made up ahead of you all the time, and they are only connected where two views are identical. Doors, corridors and stairs work the same way. That is why going round the block doesn't have to bring you back to where you started, and why some rooms keep finding you.

[How it works](docs/how-it-works.md) has the details.

## How much should you notice?

That is a slider. It is on the title screen and in the pause menu, and it works immediately.

| Position | You are put back somewhere about | Feels like |
|---|---|---|
| left end | every 10 minutes | "Was that like this when I came in?" |
| middle (default) | every 5 minutes | You forget about it, and then it gets you |
| right end | every 2 minutes | You start testing the walls |

## What is in there?

That is for you to find out. Press **L** for the list: more than 400 lines, grouped by area, and every one of them is a row of question marks until you have found it. So you can see how much is left without being told what it is. The list stays in your browser between visits. To have it in another one, use *Take it along* at the bottom of the list.

If you would rather be told, there is a page with [everything that is in there](docs/spoilers.md).

## Made of code

There are no pictures, 3D models or recordings in the game, and no libraries. Walls, furniture, light and sound are all generated while you play. It is written in TypeScript, on plain WebGL2 and Web Audio.

The whole game is one HTML file of less than 2 MB. To play without a connection, right-click the link above and save it.

## Building it yourself

With Node 22 or newer:

```
npm ci
npm run build
```

This makes `backrooms.html`. Double-click it, it doesn't need a server. [Working on it](docs/working-on-it.md) explains the tests and where things are.

## Who made this

The idea, the direction and the feedback are Kevin Gosse's. The code was written by Claude, Anthropic's AI, in Claude Code. [MIT license](LICENSE).
