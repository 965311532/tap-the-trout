// Tap the trout: puts the lake, the count, the story and the sound together.
// The page is ready at once with a still picture of the trout, and its taps count. The trout itself follows.
import { BY, Count, type Say } from './count';
import { device, preview } from './device';
import { Gesture, Landings, QUICK, type Point } from './gesture';
import { Wardrobe } from './skins';
import { Sound } from './sound';
import type { Spot, Stage, Thing } from './stage';
import { still } from './still';
import { ASIDES, DAY, EDICTS, END, english, figure, reading, say, Tale, today, type Beat, type Cue, type Who } from './story';
import type { Visit } from './visit';
import finsLarge from './trout/fins.webp';
import finsSmall from './trout/fins-small.webp';
import reliefLarge from './trout/relief.webp';
import reliefSmall from './trout/relief-small.webp';
import skinLarge from './trout/skin.webp';
import skinSmall from './trout/skin-small.webp';

const SERVER = import.meta.env.VITE_COUNT ?? 'https://trout-count.gabriele-armento.workers.dev';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const water = document.getElementById('water') as HTMLButtonElement;
const canvas = document.getElementById('pool') as HTMLCanvasElement;
const wardrobe = new Wardrobe(device);
const tale = new Tale(device);
// Don't construct Count in the preview: even its constructor reads the player's cookie.
const count = preview === null ? new Count(SERVER, device) : null;
let pretend = Math.max(0, Number(preview) || 0);
const shown = () => count?.shown ?? pretend;
// Whoever had taps before this story was told comes in where it has got to by now.
let late = false;
/** Slaps given on this page, and how many there were before it, when the story was joined. */
let given = 0;
let before = 0;
function join() {
  late = true;
  before = shown() - given;
  tale.join(shown());
  wardrobe.reach(tale.at);
}
if (tale.fresh && shown() > 0) join();
const picture = still(wardrobe.worn);
const sound = new Sound();
sound.skin = wardrobe.worn;
const spoken = document.getElementById('spoken')!;

if (english) {
  document.documentElement.lang = 'en';
  water.ariaLabel = 'The trout. Tap it.';
  document.getElementById('board')!.textContent = 'Ranking';
  document.getElementById('recap')!.textContent = 'The story so far';
  document.getElementById('sound')!.textContent = 'Sound';
  document.getElementById('name')!.ariaLabel = 'Your name';
}

// ---- She arrives -------------------------------------------------------------------------------------------------------
let stage: Stage | null = null;
let visit: Visit | null = null;
const image = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};
const past = () => ({ window: tale.had('window'), dark: tale.had('dark'), fire: tale.had('fire'), out: tale.had('out'), crown: tale.had('crown') });
async function arrive() {
  // A phone shows the trout less than 800 pixels long: half the paint is still more than it can show.
  const small = innerWidth * Math.min(2, devicePixelRatio) < 1000;
  const paints = Promise.all((small ? [skinSmall, reliefSmall, finsSmall] : [skinLarge, reliefLarge, finsLarge]).map(image));
  const [{ Stage }, [skin, relief, fins]] = await Promise.all([import('./stage'), paints]);
  // Give queued taps a turn between the module, the mesh and the shader compiler.
  await new Promise(requestAnimationFrame);
  const made = new Stage(canvas, { skin: skin!, relief: relief!, fins: fins! }, calm);
  made.onSplash = (power) => sound.splash(power);
  made.onDrop = (size) => sound.drop(size);
  // The page behind the picture, and the bars of the browser, in the colours of the place.
  made.onPlace = ({ high, deep }) => {
    document.documentElement.style.setProperty('--floor', deep);
    document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = high;
  };
  made.resize(innerWidth, innerHeight);
  made.open(tale.place, past());
  made.count(figure(shown()));
  made.quiet = sound.quiet;
  mark(made);
  await new Promise(requestAnimationFrame);
  await made.ready();
  // A phone may take the drawing away while the page sleeps. Starting over loses nothing.
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (wardrobe.worn) void made.wear(wardrobe.worn).catch(() => {});
  requestAnimationFrame((now) => {
    stage = made;
    last = now;
    until = now + 500;
    remember();
    frame(now);
    canvas.classList.add('ready');
    setTimeout(() => {
      picture.remove();
      made.reflect();
      // So that the road is there the moment the number is touched.
      import('./visit').catch(() => {});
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

/** No two have the same spots. */
let number = 0;
function mark(made = stage) {
  const serial = count?.me.serial ?? (number || 1 + Math.floor(Math.random() * 1e9));
  if (serial === number || !made) return;
  number = serial;
  made.marks.set(number);
}
const day = today(Date.now());
addEventListener('pageshow', (e) => {
  // Open since yesterday.
  if (e.persisted && today(Date.now()) !== day) location.reload();
});

// ---- The story ---------------------------------------------------------------------------------------------------------
/** When whoever spoke last has been read. */
let until = 0;
/** Said before the story goes on. */
const first: { who: Who; line: readonly [string, string] }[] = [];
/** Seconds something takes to be seen, before anybody speaks of it. */
const SEEN: Partial<Record<Cue, number>> = { bell: 0.7, window: 0.5, knock: 1, code: 2.3, letter: 0.5, lemon: 0.3, helmet: 0.5, bottle: 0.3, dark: 0.9, out: 2.2 };

/** Whoever comes back hears where they were; whoever never heard the beginning hears all that matters of it. */
function remember() {
  if (!count) return;
  if (late) first.push(...tale.facts);
  else if (tale.at >= END) first.push({ who: 'toad', line: EDICTS[day % EDICTS.length]! });
  else if (tale.at > 0) first.push(tale.facts.at(-1)!);
}
function aside(what: keyof typeof ASIDES, who: Who = 'toad') {
  first.unshift({ who, line: ASIDES[what] });
}
let hinted = false;
/** One line at a time, and the next one only once this one has been read. */
function tell(now: number) {
  if (!stage || stage.away || stage.busy || now < until || stage.motion.trick?.name === 'dive') return;
  const next = first.shift();
  if (next) return speak(next.who, next.line);
  const beat = tale.go(shown(), !count || !!count.me.name);
  if (beat) return perform(beat);
  if (now > until + 1400) stage.hush();
  if (!hinted && !shown() && now > until + 4500) {
    hinted = true;
    aside('slow');
  }
}
function perform(beat: Beat) {
  const { cue, line, who, to } = beat;
  const now = performance.now();
  if (cue) act(cue);
  if (to !== undefined) {
    stage!.travel(to);
    until = now + 2300;
    return;
  }
  const wait = (cue && SEEN[cue]) || 0;
  until = now + wait * 1000 + 9e3;
  if (wait) stage!.hush();
  setTimeout(() => {
    speak(who!, line!);
    const skin = wardrobe.reach(beat.at);
    if (skin !== null) dress(skin);
    if (cue === 'crown') {
      until += 2900;
      setTimeout(() => stage?.abdicate(), 900);
    }
  }, wait * 1000);
}
function speak(who: Who, line: readonly [string, string]) {
  const text = say(...line);
  const seconds = reading(text);
  stage?.speak(who, text, seconds);
  sound.speak(who, text, !tale.had('out') || tale.had('crown'));
  until = performance.now() + seconds * 1000;
  spoken.textContent = text;
}
function dress(skin: number) {
  sound.skin = skin;
  sound.cheer(9);
  if (!calm) navigator.vibrate?.([12, 60, 12]);
  void stage?.wear(skin, true).catch(() => {});
}
function act(cue: Cue) {
  const { ring, knock } = {
    ring: () => {
      sound.bell();
      stage!.ring();
    },
    knock: (after: number, power: number) =>
      setTimeout(() => {
        sound.knock();
        stage!.knock(power);
        if (!calm) navigator.vibrate?.(25);
      }, after),
  };
  if (cue === 'bell') ring();
  else if (cue === 'window') stage!.window();
  // And again while they wonder who it was.
  else if (cue === 'knock') [100, 430, 1700, 2030].forEach((at) => knock(at, 1));
  else if (cue === 'code') [100, 650, 1200, 1560].forEach((at, i) => knock(at, i < 3 ? 1.15 : 0.7));
  else if (cue === 'letter' || cue === 'lemon' || cue === 'helmet' || cue === 'bottle') stage!.show(cue);
  else if (cue === 'dark') {
    sound.blow();
    stage!.dark();
  } else if (cue === 'fire') stage!.fire();
  else if (cue === 'out') {
    setTimeout(() => sound.burp(), 560);
    stage!.out();
  }
}

// ---- The count ---------------------------------------------------------------------------------------------------------
let seen = '';
function show() {
  const text = figure(shown());
  if (text !== seen) stage?.count(text);
  seen = text;
  mark();
}
let offline = false;
if (count) count.onChange = () => {
  // The server remembers more than this browser does.
  if (tale.fresh && shown() - given > before + 30) {
    join();
    first.length = 0;
    stage?.travel(tale.place, past());
    if (stage) remember();
    void stage?.wear(wardrobe.worn, true).catch(() => {});
  }
  show();
  if (!count.online && !offline && count.waiting) aside('offline');
  offline = !count.online;
};

// ---- One slap ----------------------------------------------------------------------------------------------------------
let gone = false;
let sinceMove = 0;
let moveAfter = 260;

/** When a finger landed or left: on a slow phone the page gets round to it later. (Some browsers have another clock for it.) */
function when(e: Event) {
  const now = performance.now();
  const at = e.timeStamp > now + 1 ? e.timeStamp - performance.timeOrigin : e.timeStamp;
  return at > 0 && at <= now + 1 ? at : now;
}

function tap(spot: Spot, x: number, y: number, by: number, at: number, held: number) {
  const before = shown();
  if (stage) stage.tap(spot, x, y);
  else picture.poke();
  const mine = count?.tap(by < 3 ? x - innerWidth / 2 : 0, by < 3 ? y - innerHeight / 2 : 0, by, at);
  if (mine && by !== BY.assistive) mine[3] = Math.max(0, Math.round(held));
  sound.slap(spot.s, spot.h);
  sound.pluck();
  if (!calm) navigator.vibrate?.(9);
  // A tour goes from one line to the next in two slaps.
  if (!count) pretend = Math.max(pretend + 1, Math.ceil((pretend + Math.min(tale.next?.at ?? 0, 2e6)) / 2));
  // Once she has had enough for the day the number stands still, and so does she.
  if (shown() === before) return;
  given++;
  show();
  if (!stage || stage.busy) return;
  if (shown() >= 15) void stage.dressable().catch(() => {});
  if (shown() % 1000 === 0) return stage.perform('dive');
  if (++sinceMove > moveAfter && !stage.talking) moveOn();
}

/** Swims somewhere else. Following it is part of the game. */
function moveOn(least = 0) {
  sinceMove = 0;
  moveAfter = 200 + Math.random() * 200;
  stage?.moveOn(least);
}

// ---- Everything else that answers ----------------------------------------------------------------------------------------
function poke(thing: Thing) {
  if (!stage || stage.busy) return;
  if (thing === 'count') return void rank();
  stage.poke(thing);
  if (thing === 'lantern') return hearing();
  sound.croak();
  const fact = tale.remind();
  // One at a time, however often he is asked.
  if (fact && !first.length) first.push(fact);
}
function hearing() {
  sound.toggle();
  if (stage) stage.quiet = sound.quiet;
  speaker.setAttribute('aria-pressed', String(!sound.quiet));
  aside(sound.quiet ? 'mute' : 'loud');
}
/** To the road where everybody has a stone. */
async function rank() {
  if (!stage || stage.away || stage.busy) return;
  const { Visit } = await import('./visit');
  if (stage.away || stage.busy) return;
  visit ??= new Visit(stage, count, { pop: () => sound.pop(), taps: shown });
  visit.open();
}
let thrown = false;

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
  let thing: Thing | null = null;
  const landed = find(x, y).then((hit) => {
    if (!active) return;
    spot = hit;
    if (!spot) {
      finish();
      thing = stage?.thing(x, y) ?? null;
      if (thing) return;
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
    if (!thrown && Math.hypot(speed.x, speed.y) > 900 && tale.at > 0 && !first.length) {
      thrown = true;
      aside('thrown', 'trout');
    }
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
      if (hit && (await end) && !gone) finish(() => tap(hit, x, y, by, at, p.at - at));
      else finish();
      if (!hit && thing && active) poke(thing);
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
  water.setPointerCapture(e.pointerId);
  if (stage?.away) return visit?.down(e);
  stage?.lookAt(e.clientX, e.clientY);
  fingers.get(e.pointerId)?.cancel();
  fingers.set(e.pointerId, touch(e));
});
water.addEventListener('pointerup', (e) => {
  if (!e.isTrusted) return;
  const finger = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  if (finger) void finger.lift(point(e));
  else visit?.up(e);
});
for (const end of ['pointercancel', 'lostpointercapture'] as const) water.addEventListener(end, (e) => {
  fingers.get(e.pointerId)?.cancel();
  fingers.delete(e.pointerId);
  visit?.lost();
});
let hovering = false;
water.addEventListener('pointermove', (e) => {
  if (!e.isTrusted) return;
  const finger = fingers.get(e.pointerId);
  if (finger) {
    for (const sample of e.getCoalescedEvents?.() ?? []) finger.move(point(sample));
    finger.move(point(e));
  } else if (stage?.away) return visit?.move(e);
  if (e.pointerType !== 'mouse') return;
  stage?.lookAt(e.clientX, e.clientY);
  if (finger || hovering) return;
  hovering = true;
  void find(e.clientX, e.clientY).then((spot) => {
    water.classList.toggle('over', !!spot || !!stage?.thing(e.clientX, e.clientY));
    hovering = false;
  });
});
// A tap that opens the field for your name ends as a click on this button, which would close it again.
water.addEventListener('mousedown', (e) => stage?.away && e.preventDefault());
water.addEventListener('wheel', (e) => visit?.walk(e.deltaY), { passive: true });
water.addEventListener('contextmenu', (e) => e.preventDefault());

const busy = () => gone || !!stage?.submerged || !!stage?.away;
function activate(by: number, at: number, held: number) {
  if (busy()) return;
  const spot = { s: 0.18 + Math.random() * 0.5, h: Math.random() - 0.5 };
  const { x, y } = stage?.screenOf(spot) ?? picture.middle();
  tap(spot, x, y, by, at, held);
}
const keys = new Map<string, { at: number; finish: ReturnType<Landings['reserve']>; timer: number }>();
const isTap = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !stage?.away && (e.target === document.body || e.target === water);
addEventListener('keydown', (e) => {
  if (e.isTrusted && e.key === 'Escape') visit?.close();
  if (!e.isTrusted || !isTap(e)) return;
  e.preventDefault();
  if (e.repeat || keys.has(e.code) || busy()) return;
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

// ---- What the server says ------------------------------------------------------------------------------------------------
let lastSay: Say | null = null;
if (count) count.onSay = (say_) => {
  if (say_ === 'follow') {
    // Under the water and up again somewhere else. Nothing registers meanwhile.
    gone = true;
    cancel();
    aside('follow');
    stage?.dive();
    setTimeout(() => (gone = false), 1600);
  } else if (say_ && say_ !== lastSay) aside(say_);
  if (stage) stage.motion.tired = say_ === 'rest' || say_ === 'full';
  lastSay = say_;
};

// ---- Sound, comings and goings -------------------------------------------------------------------------------------------
const speaker = document.getElementById('sound')!;
speaker.setAttribute('aria-pressed', String(!sound.quiet));
speaker.addEventListener('click', hearing);
document.getElementById('board')!.addEventListener('click', () => void rank());
document.getElementById('recap')!.addEventListener('click', () => poke('toad'));
for (const end of ['pointerup', 'touchend', 'click', 'keyup'] as const) addEventListener(end, () => sound.wake());
addEventListener('pagehide', () => count?.leave());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sound.breathe(0, false);
    cancel();
    count?.leave();
  } else if (today(Date.now()) !== day && (Date.now() % DAY) > 0) location.reload();
  else count?.heard(400);
});
addEventListener('pageshow', (e) => e.persisted && count?.heard(400));
addEventListener('storage', () => count?.heard());

// ---- Time --------------------------------------------------------------------------------------------------------------
let last = performance.now();
let hum = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const { tempo } = stage!;
  // (Pictures never come quite on time.)
  if (tempo < 60 && now - last < 1000 / tempo - 5) return;
  const dt = (now - last) / 1000;
  if (tempo === 60) stage!.keepUp(dt);
  last = now;
  tell(now);
  // The place hums while somebody is there.
  if (now > hum) {
    hum = now + 400;
    sound.breathe(stage!.place, !document.hidden && stage!.motion.quiet < 40);
  }
  stage!.update(Math.min(0.07, Math.max(0.001, dt)));
  stage!.render();
}
