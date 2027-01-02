# Tap the Trout

Stanotte è sparito il re. L’unica testimone è una trota. La interroghi. A sberle: https://tapthetrout.com

A dark fairy tale with a deadpan face, in the browser with [three.js](https://threejs.org). The king has vanished, his
castle lies under a lake, and the only witness is a trout that fell from the sky. His chamberlain, a toad, has you, the
king's hangman, question her by slaps. Each slap counts, and the count is how far the story has got.

| Act | Slaps | Where |
|---|---|---|
| 1 | 0 | the lake: only the spires are left |
| 2 | 60 | the bell tower |
| 3 | 228 | the dining hall, laid for two |
| 4 | 538 | the armoury |
| 5 | 1,340 | the bottom, where she fell |
| 6 | 3,000 | dawn |
| after | to a million | she reigns, and her family is coming to dinner |

`src/story.ts` has all of it, in Italian and in English, on one page. One line at a time, and the next one only once this one
has been read: whoever taps faster than they can read misses nothing. Somebody who comes back is told in a line where they
were; somebody who had taps before there was a story comes in where it has got to, with a recap.

There is no interface. What would be a button is a thing:

| Touch | and |
|---|---|
| the trout | it counts. Hold her to pick her up and throw her |
| the count | down through the water to the causeway where everybody on the board has a stone: all time on the left, this month on the right. The one in front is yours: write a name on it. The toad takes you back |
| the toad | he repeats what is known so far |
| his lantern | sound on or off. Each slap is the next note of a tune |

Italian browsers get Italian, the others English; `?it` and `?en` decide. [A tour](https://www.tapthetrout.com/?preview)
goes from line to line in a few taps; `?preview=700` starts further on. It keeps everything in memory and never contacts the
counting service.

```sh
npm install
npm run dev      # the page; taps count only on a server named by VITE_COUNT, the real one answers the real site alone
npm run build    # types, tests and the finished page in dist/
```

| Where | What |
|---|---|
| `src/story.ts` | every word, who says it and at which slap; what has happened so far; what is said when |
| `src/main.ts` | the page: taps, whose turn it is to speak, sound |
| `src/stage.ts` | the scene: camera, light, the way from one place to the next, what happens in the story |
| `src/world/places.ts` | the six places, built from `kit.ts` |
| `src/world/matter.ts`, `water.ts`, `sky.ts` | masonry and lamplight, the black water, and what hangs in the sky with the count on it |
| `src/world/cast.ts` | the toad, the king, his crown, and the evidence |
| `src/world/letters.ts`, `glyphs.json` | words and numbers as solid letters |
| `src/world/road.ts`, `src/visit.ts`, `standings.ts` | the ranking you walk through |
| `src/trout/` | the trout: her shape in numbers, the mesh built from them, the bones, how she moves, her skins (`dress.ts`), and who is in there (`inside.ts`) |
| `src/sound.ts` | every sound, made on the spot |
| `src/count.ts`, `api/me.js` | reporting taps, keeping the unsent ones safe, and remembering who you are |
| `src/skins.ts` | which skin comes at which slap |
| `src/gesture.ts`, `trout/touch.ts` | deciding what a finger touched and whether to count it |
| `src/view.ts`, `still.ts` | where the trout is on the screen; her picture, shown and tapped until she has loaded |
| `privacy.html` | what is kept about a player, and the button that deletes it |
| `tools/` | paints the trout from the drawing (`npm install && npm run paint`), takes her picture (`npm run still`), cuts the letters (`npm run glyphs`) |

Every push to `master` publishes the site. Other branches get a preview address of their own.

The trout is modelled on a drawing by the U.S. Fish and Wildlife Service (public domain). The typeface is Grenze Gotisch by
Omnibus-Type (SIL Open Font License, `public/grenze-license.txt`).
