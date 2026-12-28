// Tap the trout: puts the pool, the count and the sound together, and decides when the trout moves on or shows off.
import { BY, Count, type Say, type Tap } from './count';
import { device } from './device';
import { Page } from './page';
import { Sound } from './sound';
import { Stage, type Spot } from './stage';
import type { Trick } from './trout/motion';
import { loadSkin } from './trout/trout';

const SERVER = import.meta.env.VITE_COUNT ?? 'https://trout-count.gabriele-armento.workers.dev';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What happens at round numbers. After the last one, every hundred gets a trick and every thousand a dive. */
const MILESTONES: Record<number, [string, Trick]> = {
  10: ['Ten. It noticed.', 'hop'],
  50: ['Fifty. It remembers your face.', 'roll'],
  100: ['One hundred. The trout is impressed.', 'flip'],
  250: ['Two hundred and fifty. Hydrate.', 'roll'],
  500: ['Five hundred. Do you have a job?', 'flip'],
  1000: ['One thousand taps. On a trout.', 'dive'],
  2500: ['Two thousand five hundred. Tell nobody.', 'dive'],
  5000: ['Five thousand. The trout loves you.', 'dive'],
  10000: ['Ten thousand. Go outside.', 'dive'],
};

const water = document.getElementById('water') as HTMLButtonElement;
const canvas = document.getElementById('pool') as HTMLCanvasElement;
const count = new Count(SERVER, device);
const page = new Page(count, calm);
const sound = new Sound();
count.onChange = () => page.show();

const stage = await loadSkin()
  .then((skin) => new Stage(canvas, skin, calm))
  .catch((e) => {
    page.say('The trout did not make it. Reload the page, or try another browser.', 1e6);
    throw e;
  });
// A phone may take the drawing away while the page sleeps. Starting over loses nothing.
canvas.addEventListener('webglcontextrestored', () => location.reload());
const fit = () => stage.resize(window.innerWidth, window.innerHeight);
fit();
addEventListener('resize', fit);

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
  const slot = stage.tap(spot, x, y);
  const mine = count.tap(by < 3 ? x - innerWidth / 2 : 0, by < 3 ? y - innerHeight / 2 : 0, by, at);
  fingers.set(finger, { slot, tap: mine, at });
  sound.slap(spot.s, spot.h);
  navigator.vibrate?.(9);
  page.show(true);

  const n = count.shown;
  const [text, trick] = MILESTONES[n] ?? (n % 1000 === 0 ? [`${n.toLocaleString('en')}.`, 'dive' as const] : n % 100 === 0 ? ['', n % 200 ? ('roll' as const) : ('flip' as const)] : []);
  if (trick) {
    if (text) page.say(text);
    stage.perform(trick);
    sound.cheer(n % 1000 === 0 ? 11 : n >= 100 ? 7 : 4);
    if (!calm && n >= 100) navigator.vibrate?.([12, 60, 12, 60, 24]);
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
  stage.release(held.slot);
  if (held.tap[3] > 350) sound.pop();
}

/** Swims somewhere else. Following it is part of the game. */
function moveOn(least = 0) {
  sinceMove = 0;
  lastMove = performance.now();
  moveAfter = 130 + Math.random() * 150;
  stage.moveOn(least);
}

water.addEventListener('pointerdown', (e) => {
  if (!e.isTrusted || (e.pointerType === 'mouse' && e.button !== 0)) return;
  sound.wake();
  stage.lookAt(e.clientX, e.clientY);
  // While it shows off, near enough is good enough: nobody loses a tap to a somersault.
  const slack = stage.motion.trick ? 150 : e.pointerType === 'touch' ? 22 : 9;
  const spot = gone || stage.submerged ? null : stage.find(e.clientX, e.clientY, slack);
  if (spot) return tap(spot, e.clientX, e.clientY, e.pointerType === 'mouse' ? BY.mouse : e.pointerType === 'pen' ? BY.pen : BY.touch, e.pointerId, when(e));
  stage.ripple(e.clientX, e.clientY);
  sound.miss();
});
for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) water.addEventListener(end, (e) => lift(e.pointerId, when(e)));
water.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  stage.lookAt(e.clientX, e.clientY);
  water.classList.toggle('over', stage.find(e.clientX, e.clientY, 9) !== null);
});
water.addEventListener('contextmenu', (e) => e.preventDefault());

const anywhere = (): Spot => ({ s: 0.12 + Math.random() * 0.8, h: Math.random() * 1.6 - 0.7 });
function press(by: number, finger: string, at: number) {
  sound.wake();
  if (gone || stage.submerged) return;
  const spot = anywhere();
  const { x, y } = stage.screenOf(spot);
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
count.onSay = (say) => {
  if (say === 'follow') {
    // Under the surface and up again somewhere else. Nothing registers meanwhile.
    gone = true;
    page.say('Where did it go?', 2.2);
    stage.dive();
    setTimeout(() => (gone = false), 1600);
  } else if (say && say !== lastSay) page.say(say === 'full' ? 'That is all the trout can take today.' : 'The trout is resting. Try again in a while.', 6);
  stage.motion.tired = say === 'rest' || say === 'full';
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
stage.onSplash = (power) => sound.splash(power);
stage.onDrop = (size) => sound.drop(size);
addEventListener('pagehide', () => count.leave());
document.addEventListener('visibilitychange', () => (document.hidden ? count.leave() : count.heard(400)));
addEventListener('pageshow', (e) => e.persisted && count.heard(400));
addEventListener('storage', () => count.heard());

// ---- Time ------------------------------------------------------------------------------------------------------------
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  stage.keepUp((now - last) / 1000);
  last = now;
  stage.update(dt);
  stage.render();
}
requestAnimationFrame((now) => {
  last = now;
  frame(now);
  canvas.classList.add('ready');
});
