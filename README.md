# Tap the Trout

A simple game for simple people: https://tapthetrout.com

One trout, sculpted and animated in the browser with [three.js](https://threejs.org). Tap it. The server counts; your
count stays with your browser, and a name puts you on the leaderboard.

[Preview the legend](https://www.tapthetrout.com/?preview). Each tap advances one skin.
Add a starting count, e.g. `?preview=2500`, to jump to the eclipse. The preview keeps everything
in memory and never contacts the counting service. In the game, pick Original in Skins to return to daylight.

```sh
npm install
npm run dev      # the page; taps count only on a server named by VITE_COUNT, the real one answers the real site alone
npm run build    # types, tests and the finished page in dist/
```

| Where | What |
|---|---|
| `src/trout/` | the trout: its shape in numbers, the mesh built from them, the bones, how it moves, and its skins (`dress.ts`) |
| `src/stage.ts`, `pool.ts`, `drops.ts` | the scene: camera, light, water |
| `src/sound.ts` | every sound, made on the spot |
| `src/count.ts`, `api/me.js` | reporting taps, keeping the unsent ones safe, and remembering who you are |
| `src/page.ts`, `standings.ts` | the words, the number, the leaderboard and the skins panel |
| `src/skins.ts` | what tapping earns, and when |
| `src/night.ts`, `tools/shore.ts` | the drowned keep and its reflection, painted sky, moon, mist and aurora |
| `src/view.ts`, `still.ts` | where the trout is on the screen; its picture, shown and tapped until the trout itself has loaded |
| `tools/` | paints the trout's surfaces from the drawing (`npm install && npm run paint`), then takes its picture (`npm run still`); both write to `src/trout/` |

Every push to `master` publishes the site. Other branches get a preview address of their own.

The trout is modelled on a drawing by the U.S. Fish and Wildlife Service (public domain). The typeface is
[Comic Mono](https://dtinth.github.io/comic-mono-font/) by Thai Pangsakulyanont (MIT, `public/comic-mono-license.txt`).
