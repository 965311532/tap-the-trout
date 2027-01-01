# Tap the Trout

Una trota, un dito, un’Italia da attraversare a sberle: https://tapthetrout.com

One trout, one thumb and an Italy made of wood and plaster, in the browser with [three.js](https://threejs.org). Every
slap sends her down a street. At the end of it something large hits her, and the next place gets up around her: a
piazza, a bar, a public office, a beach, a block of flats, a song contest, home, and round again in other light.
Everybody talks in letters you can knock over.

There is no interface. What would be a button is a thing:

| Touch | and |
|---|---|
| the trout | she goes on. Hold her to pick her up, throw her and she changes skin. Only taps score |
| the number | you look up and come down in the avenue where everybody on the board has a monument: all time on the left, this month on the right. The gold stone in front is yours: write a name on it. The letter box sends a postcard, the toad takes you back |
| the radio | music on or off: each tap is the next note of a tune |
| anybody else | try |

A new hat falls out of the sky every day (midnight UTC). Italian browsers get Italian, the others English; `?it` and
`?en` decide. [A tour](https://www.tapthetrout.com/?preview) goes through a place in a dozen taps; `?preview=700`
starts further on. It keeps everything in memory and never contacts the counting service.

```sh
npm install
npm run dev      # the page; taps count only on a server named by VITE_COUNT, the real one answers the real site alone
npm run build    # types, tests and the finished page in dist/
```

| Where | What |
|---|---|
| `src/story.ts` | every word, in both languages, who says it, and how long each place lasts |
| `src/world/places.ts`, `people.ts`, `hats.ts` | the places with their last acts, who lives there, what she wears: all built from `kit.ts` |
| `src/world/letters.ts`, `glyphs.json` | words and numbers as solid letters that fly, fall and lie about |
| `src/world/matter.ts` | what everything is made of: the ground, and the shock that runs through it |
| `src/world/avenue.ts`, `src/visit.ts`, `standings.ts` | the ranking you walk through |
| `src/stage.ts`, `drops.ts` | the scene: camera, light, the way from one place to the next, water |
| `src/trout/` | the trout: her shape in numbers, the mesh built from them, the bones, how she moves, and her skins (`dress.ts`) |
| `src/sound.ts`, `tune.ts` | every sound, made on the spot; the tunes, all out of copyright, are in `places.ts` |
| `src/count.ts`, `api/me.js` | reporting taps, keeping the unsent ones safe, and remembering who you are |
| `src/skins.ts` | what tapping earns, and when |
| `src/gesture.ts`, `trout/touch.ts` | deciding what a finger touched and whether to count it |
| `src/view.ts`, `still.ts` | where the trout is on the screen; her picture, shown and tapped until she has loaded |
| `privacy.html` | what is kept about a player, and the button that deletes it |
| `tools/` | paints the trout from the drawing (`npm install && npm run paint`), takes her picture (`npm run still`), cuts the letters (`npm run glyphs`) |

Every push to `master` publishes the site. Other branches get a preview address of their own.

The trout is modelled on a drawing by the U.S. Fish and Wildlife Service (public domain). The typeface is Ultra by
Astigmatic (Apache 2.0, `public/ultra-license.txt`).
