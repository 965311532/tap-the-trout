// Tap the trout: puts the pool, the count and the sound together, and decides when the trout moves on or shows off.
// The page is ready at once with a still picture of the trout, and its taps count. The trout itself follows.
import { BY, Count, type Say, type Tap } from './count';
import { device, preview } from './device';
import { Page } from './page';
import { SKINS, Wardrobe } from './skins';
import { Sound } from './sound';
import type { Spot, Stage } from './stage';
import { still } from './still';
import type { Trick } from './trout/motion';
import finsLarge from './trout/fins.webp';
import finsSmall from './trout/fins-small.webp';
import reliefLarge from './trout/relief.webp';
import reliefSmall from './trout/relief-small.webp';
import skinLarge from './trout/skin.webp';
import skinSmall from './trout/skin-small.webp';

const SERVER = import.meta.env.VITE_COUNT ?? 'https://trout-count.gabriele-armento.workers.dev';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What happens at other round numbers than those of the skins. Every hundred gets a trick and every thousand a dive. */
const MILESTONES: Record<number, [string, Trick]> = {
  10: ['Ten. It noticed.', 'hop'],
  50: ['Fifty. It remembers your face.', 'roll'],
};

const water = document.getElementById('water') as HTMLButtonElement;
const canvas = document.getElementById('pool') as HTMLCanvasElement;
const wardrobe = new Wardrobe(device);
// Don't construct Count in the preview: even its constructor reads the player's cookie.
const count = preview === null ? new Count(SERVER, device) : null;
if (preview !== null) wardrobe.preview(Number(preview));
const picture = still(wardrobe.worn);
const page = new Page(count, wardrobe, calm);
const sound = new Sound();
sound.skin = wardrobe.worn;

// ---- The trout arrives -------------------------------------------------------------------------------------------------
let stage: Stage | null = null;
const image = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};
async function arrive() {
  // A phone shows the trout less than 800 pixels long: half the paint is still more than it can show.
  const small = innerWidth * Math.min(2, devicePixelRatio) < 1000;
  const paint = Promise.all((small ? [skinSmall, reliefSmall, finsSmall] : [skinLarge, reliefLarge, finsLarge]).map(image));
  const [{ Stage }, [skin, relief, fins]] = await Promise.all([import('./stage'), paint]);
  // Give queued taps a turn between the module, the mesh and the shader compiler.
  await new Promise(requestAnimationFrame);
  const made = new Stage(canvas, { skin: skin!, relief: relief!, fins: fins! }, calm);
  made.onSplash = (power) => sound.splash(power);
  made.onDrop = (size) => sound.drop(size);
  made.resize(innerWidth, innerHeight);
  await new Promise(requestAnimationFrame);
  await made.ready();
  // A phone may take the drawing away while the page sleeps. Starting over loses nothing.
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  stage = made;
  if (wardrobe.worn) void made.wear(wardrobe.worn).catch(() => {});
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
    canvas.classList.add('ready');
    setTimeout(() => {
      picture.remove();
      page.hang();
      // Skins earned before there were any, or on another page.
      earn();
    }, 500);
  });
}
// Without it the still picture stays, and can be tapped.
arrive().catch((e) => console.error(e));
const fit = () => {
  stage?.resize(innerWidth, innerHeight);
  picture.place();
};
addEventListener('resize', fit);

// ---- Skins -----------------------------------------------------------------------------------------------------------
/** Puts on what has just been earned, and makes something of it. */
function earn(): boolean {
  if (!stage) return false;
  if (!count || count.shown >= 15) void stage.dressable().catch(() => {});
  if (!count || count.shown >= 18) stage.dusk();
  if (!count) return false;
  const skin = wardrobe.reach(count.shown);
  if (skin === null) return false;
  celebrate(skin);
  return true;
}
function celebrate(skin: number) {
  const { at, line } = SKINS[skin]!;
  if (count) page.say(line, 5);
  page.earned();
  sound.skin = skin;
  if (skin === 1) sound.bell();
  else sound.cheer(at >= 1000 ? 11 : at >= 100 ? 8 : 6);
  if (!calm) navigator.vibrate?.([12, 60, 12, 60, 24]);
  stage?.perform(at >= 1000 ? 'dive' : at >= 250 ? 'flip' : 'roll');
  void stage?.wear(skin, true).catch(() => {});
}
page.onWear = (skin) => {
  wardrobe.wear(skin);
  if (!count) page.show();
  sound.skin = skin;
  sound.cheer(3);
  void stage?.wear(skin, true).catch(() => {});
};
page.draw = (into) => stage?.portraits(into) ?? Promise.reject(new Error('no trout yet'));
page.onOpen = (panel) => {
  if (stage) stage.raise = panel ? stage.above(panel) : 0;
};
if (count) count.onChange = () => {
  page.show();
  earn();
};

// ---- One tap ------------------------------------------------------------------------------------------------------
const fingers = new Map<number | string, { slot: number; tap: Tap; at: number }>();
let gone = false;
let sinceMove = 0;
let lastMove = performance.now();
let moveAfter = 170;

/** When a finger landed or left: on a slow phone the page gets round to it later. (Some browsers have another clock for it.) */
function when(e: Event) {
  const now = performance.now();
  return e.timeStamp <= now && e.timeStamp > now - 1000 ? e.timeStamp : now;
}

function tap(spot: Spot, x: number, y: number, by: number, finger: number | string, at: number) {
  const slot = stage ? stage.tap(spot, x, y) : picture.poke();
  if (!count) wardrobe.wear((wardrobe.worn + 1) % SKINS.length);
  const mine: Tap = count?.tap(by < 3 ? x - innerWidth / 2 : 0, by < 3 ? y - innerHeight / 2 : 0, by, at) ?? [at, x, y, -1, by];
  fingers.set(finger, { slot, tap: mine, at });
  sound.slap(spot.s, spot.h);
  if (!calm) navigator.vibrate?.(9);
  page.show(true);

  if (!count) return celebrate(wardrobe.worn);
  if (!stage || earn()) return;
  const n = count.shown;
  const [text, trick] = MILESTONES[n] ?? (n % 1000 === 0 ? [`${n.toLocaleString('en')}.`, 'dive' as const] : n % 100 === 0 ? ['', n % 200 ? ('roll' as const) : ('flip' as const)] : []);
  if (trick) {
    if (text) page.say(text);
    stage.perform(trick);
    sound.cheer(n % 1000 === 0 ? 11 : n >= 100 ? 7 : 4);
    return;
  }
  sinceMove++;
  if (sinceMove > moveAfter || (sinceMove > 40 && performance.now() - lastMove > 45_000)) moveOn();
}

function lift(finger: number | string, at = performance.now()) {
  const held = fingers.get(finger);
  if (!held) return;
  fingers.delete(finger);
  held.tap[3] = Math.max(0, Math.round(at - held.at));
  stage?.release(held.slot);
  if (held.tap[3] > 350) sound.pop();
}

/** Swims somewhere else. Following it is part of the game. */
function moveOn(least = 0) {
  sinceMove = 0;
  lastMove = performance.now();
  moveAfter = 130 + Math.random() * 150;
  stage?.moveOn(least);
}

water.addEventListener('pointerdown', (e) => {
  if (!e.isTrusted || (e.pointerType === 'mouse' && e.button !== 0)) return;
  sound.wake();
  stage?.lookAt(e.clientX, e.clientY);
  // While it shows off, near enough is good enough: nobody loses a tap to a somersault.
  const slack = stage?.motion.trick ? 150 : e.pointerType === 'touch' ? 22 : 9;
  const spot = gone ? null : stage ? (stage.submerged ? null : stage.find(e.clientX, e.clientY, slack)) : picture.find(e.clientX, e.clientY);
  if (spot) return tap(spot, e.clientX, e.clientY, e.pointerType === 'mouse' ? BY.mouse : e.pointerType === 'pen' ? BY.pen : BY.touch, e.pointerId, when(e));
  stage?.ripple(e.clientX, e.clientY);
  sound.miss();
});
for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) water.addEventListener(end, (e) => lift(e.pointerId, when(e)));
water.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !stage) return;
  stage.lookAt(e.clientX, e.clientY);
  water.classList.toggle('over', stage.find(e.clientX, e.clientY, 9) !== null);
});
water.addEventListener('contextmenu', (e) => e.preventDefault());

const anywhere = (): Spot => ({ s: 0.12 + Math.random() * 0.8, h: Math.random() * 1.6 - 0.7 });
function press(by: number, finger: string, at: number) {
  sound.wake();
  if (gone || stage?.submerged) return;
  const spot = anywhere();
  const { x, y } = stage?.screenOf(spot) ?? picture.middle();
  tap(spot, x, y, by, finger, at);
}
// Space and Enter tap from anywhere on the page, from the very first press; holding a key down does not repeat.
const isTap = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !page.reading && (e.target === document.body || e.target === water);
addEventListener('keydown', (e) => {
  if (!e.isTrusted || !isTap(e)) return;
  e.preventDefault();
  if (!e.repeat) press(BY.keyboard, e.code, when(e));
});
addEventListener('keyup', (e) => {
  if (isTap(e)) e.preventDefault();
  lift(e.code, when(e));
});
// A screen reader, a switch or a voice command clicks without a pointer.
water.addEventListener('click', (e) => {
  if (!e.isTrusted || e.detail !== 0) return;
  press(BY.assistive, 'assistive', when(e));
  setTimeout(() => lift('assistive'), 90);
});

// ---- What the server says -------------------------------------------------------------------------------------------
let lastSay: Say | null = null;
if (count) count.onSay = (say) => {
  if (say === 'follow') {
    // Under the surface and up again somewhere else. Nothing registers meanwhile.
    gone = true;
    page.say('Where did it go?', 2.2);
    stage?.dive();
    setTimeout(() => (gone = false), 1600);
  } else if (say && say !== lastSay) page.say(say === 'full' ? 'That is all the trout can take today.' : 'The trout is resting. Try again in a while.', 6);
  if (stage) stage.motion.tired = say === 'rest' || say === 'full';
  lastSay = say;
};

// ---- Sound, comings and goings -----------------------------------------------------------------------------------------
const speaker = document.getElementById('sound')!;
const heard = () => speaker.setAttribute('aria-pressed', String(!sound.quiet));
speaker.addEventListener('click', () => {
  sound.toggle();
  heard();
});
heard();
for (const end of ['pointerup', 'touchend', 'click', 'keyup'] as const) addEventListener(end, () => sound.wake());
addEventListener('pagehide', () => count?.leave());
document.addEventListener('visibilitychange', () => (document.hidden ? count?.leave() : count?.heard(400)));
addEventListener('pageshow', (e) => e.persisted && count?.heard(400));
addEventListener('storage', () => count?.heard());

// ---- Time ------------------------------------------------------------------------------------------------------------
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const tempo = page.reading ? Math.min(30, stage!.tempo) : stage!.tempo;
  // (Pictures never come quite on time.)
  if (tempo < 60 && now - last < 1000 / tempo - 5) return;
  const dt = (now - last) / 1000;
  if (tempo === 60) stage!.keepUp(dt);
  last = now;
  stage!.update(Math.min(0.07, Math.max(0.001, dt)));
  stage!.render();
}
