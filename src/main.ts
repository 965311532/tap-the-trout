// Tap the trout: puts the pool, the count and the sound together, and decides when the trout moves on or shows off.
// The page is ready at once with a still picture of the trout, and its taps count. The trout itself follows.
import { BY, Count, type Say } from './count';
import { device, preview } from './device';
import { Gesture, Landings, QUICK, type Point } from './gesture';
import { LAKE } from './lake';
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
  page.journal.paint = (number, worn) => made.marks.set(number, worn);
  page.journal.dress();
  made.onSplash = (power) => sound.splash(power);
  made.onDrop = (size) => sound.drop(size);
  made.resize(innerWidth, innerHeight);
  await new Promise(requestAnimationFrame);
  await made.ready();
  // A phone may take the drawing away while the page sleeps. Starting over loses nothing.
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (wardrobe.worn) void made.wear(wardrobe.worn).catch(() => {});
  requestAnimationFrame((now) => {
    stage = made;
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
let gone = false;
let sinceMove = 0;
let lastMove = performance.now();
let moveAfter = 170;

/** When a finger landed or left: on a slow phone the page gets round to it later. (Some browsers have another clock for it.) */
function when(e: Event) {
  const now = performance.now();
  const at = e.timeStamp > now + 1 ? e.timeStamp - performance.timeOrigin : e.timeStamp;
  return at > 0 && at <= now + 1 ? at : now;
}

function tap(spot: Spot, x: number, y: number, by: number, at: number, held: number) {
  if (stage) stage.tap(spot, x, y);
  else picture.poke();
  if (!count) wardrobe.wear((wardrobe.worn + 1) % SKINS.length);
  const mine = count?.tap(by < 3 ? x - innerWidth / 2 : 0, by < 3 ? y - innerHeight / 2 : 0, by, at);
  if (mine && by !== BY.assistive) mine[3] = Math.max(0, Math.round(held));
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

/** Swims somewhere else. Following it is part of the game. */
function moveOn(least = 0) {
  sinceMove = 0;
  lastMove = performance.now();
  moveAfter = 130 + Math.random() * 150;
  stage?.moveOn(least);
}

// Reserve a place on landing, decide on release. Both ends must touch the visible trout.
const landings = new Landings();
const fingers = new Map<number, ReturnType<typeof touch>>();
let carrying: Gesture | null = null;

const point = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY, at: when(e) });
async function find(x: number, y: number) {
  if (gone || stage?.submerged) return null;
  if (!stage) return picture.find(x, y);
  return stage.find(x, y).catch(() => null);
}

function touch(e: PointerEvent) {
  const start = point(e);
  const { x, y, at } = start;
  const by = e.pointerType === 'mouse' ? BY.mouse : e.pointerType === 'pen' ? BY.pen : BY.touch;
  const finger = new Gesture(start, by === BY.touch ? 8 : 4);
  const finish = landings.reserve();
  let active = true;
  let handling = false;
  let spot: Spot | null = null;
  const drag = () => {
    if (!stage || !spot || gone || (carrying && carrying !== finger)) return;
    if (!carrying) {
      carrying = finger;
      stage.grab(spot, x, y);
    }
    stage.drag(finger.last.x, finger.last.y);
  };
  const handle = () => {
    clearTimeout(timer);
    handling = true;
    finish();
    drag();
  };
  const timer = setTimeout(handle, QUICK);
  const landed = find(x, y).then((hit) => {
    if (!active) return;
    spot = hit;
    if (!spot) {
      finish();
      stage?.ripple(x, y);
      sound.miss();
    } else if (handling) drag();
  });
  const move = (p: Point) => {
    finger.move(p);
    if (handling) drag();
    else if (!finger.quick) handle();
  };
  const drop = (cancel: boolean) => {
    if (carrying !== finger) return;
    carrying = null;
    const speed = finger.velocity();
    const slap = !cancel && finger.last.at - at < 175 && Math.hypot(speed.x, speed.y) > 320;
    stage?.letGo(cancel ? 0 : speed.x, cancel ? 0 : speed.y);
    if (cancel) return;
    if (slap && spot) {
      stage?.tap(spot, x, y, 1.15);
      sound.slap(spot.s, spot.h);
    } else sound.pop();
    if (!calm) navigator.vibrate?.(slap ? 15 : 6);
  };
  return {
    move,
    async lift(p: Point) {
      clearTimeout(timer);
      move(p);
      const end = handling ? null : find(p.x, p.y);
      await landed;
      if (handling) return drop(false);
      const hit = spot;
      if (hit && await end && !gone) finish(() => tap(hit, x, y, by, at, p.at - at));
      else finish();
    },
    cancel() {
      active = false;
      clearTimeout(timer);
      finish();
      drop(true);
    },
  };
}

water.addEventListener('pointerdown', (e) => {
  if (!e.isTrusted || e.button !== 0 || gone) return;
  sound.wake();
  stage?.lookAt(e.clientX, e.clientY);
  water.setPointerCapture(e.pointerId);
  fingers.get(e.pointerId)?.cancel();
  fingers.set(e.pointerId, touch(e));
});
water.addEventListener('pointerup', (e) => {
  if (!e.isTrusted) return;
  const finger = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  void finger?.lift(point(e));
});
for (const end of ['pointercancel', 'lostpointercapture'] as const) water.addEventListener(end, (e) => {
  fingers.get(e.pointerId)?.cancel();
  fingers.delete(e.pointerId);
});
let hovering = false;
water.addEventListener('pointermove', (e) => {
  if (!e.isTrusted) return;
  const finger = fingers.get(e.pointerId);
  if (finger) {
    for (const sample of e.getCoalescedEvents?.() ?? []) finger.move(point(sample));
    finger.move(point(e));
  }
  if (e.pointerType !== 'mouse') return;
  stage?.lookAt(e.clientX, e.clientY);
  if (finger || hovering) return;
  hovering = true;
  void find(e.clientX, e.clientY).then((spot) => {
    water.classList.toggle('over', !!spot);
    hovering = false;
  });
});
water.addEventListener('contextmenu', (e) => e.preventDefault());

function activate(by: number, at: number, held: number) {
  if (gone || stage?.submerged || page.reading) return;
  const spot = { s: 0.18 + Math.random() * 0.5, h: Math.random() - 0.5 };
  const { x, y } = stage?.screenOf(spot) ?? picture.middle();
  tap(spot, x, y, by, at, held);
}
const keys = new Map<string, { at: number; finish: ReturnType<Landings['reserve']>; timer: number }>();
const isTap = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !page.reading && (e.target === document.body || e.target === water);
addEventListener('keydown', (e) => {
  if (!e.isTrusted || !isTap(e)) return;
  e.preventDefault();
  if (e.repeat || keys.has(e.code) || gone || stage?.submerged) return;
  sound.wake();
  const finish = landings.reserve();
  const timer = window.setTimeout(() => {
    finish();
    keys.delete(e.code);
  }, QUICK);
  keys.set(e.code, { at: when(e), finish, timer });
});
addEventListener('keyup', (e) => {
  if (!e.isTrusted) return;
  if (isTap(e)) e.preventDefault();
  const key = keys.get(e.code);
  if (!key) return;
  keys.delete(e.code);
  clearTimeout(key.timer);
  const held = when(e) - key.at;
  key.finish(isTap(e) && held <= QUICK ? () => activate(BY.keyboard, key.at, held) : undefined);
});
// A screen reader, a switch or a voice command clicks without a pointer or a measurable duration.
water.addEventListener('click', (e) => {
  if (!e.isTrusted || e.detail !== 0) return;
  sound.wake();
  const at = when(e);
  landings.reserve()(() => activate(BY.assistive, at, -1));
});

function cancel() {
  for (const finger of fingers.values()) finger.cancel();
  fingers.clear();
  for (const key of keys.values()) {
    clearTimeout(key.timer);
    key.finish();
  }
  keys.clear();
}
addEventListener('blur', cancel);
addEventListener('pagehide', cancel);

// ---- What the server says -------------------------------------------------------------------------------------------
let lastSay: Say | null = null;
if (count) count.onSay = (say) => {
  if (say === 'follow') {
    // Under the surface and up again somewhere else. Nothing registers meanwhile.
    gone = true;
    cancel();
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancel();
    count?.leave();
  } else count?.heard(400);
});
addEventListener('pageshow', (e) => e.persisted && count?.heard(400));
addEventListener('storage', (event) => { if (event.key !== LAKE) count?.heard(); });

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
