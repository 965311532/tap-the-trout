// Tap the trout: puts the street, the count and the sound together, and decides who speaks and when she is thrown on.
// The page is ready at once with a still picture of the trout, and its taps count. The trout itself follows.
import { BY, Count, type Say } from './count';
import { device, preview } from './device';
import { Gesture, Landings, QUICK, type Point } from './gesture';
import { PAINT } from './paint';
import { SKINS, Wardrobe } from './skins';
import { Sound } from './sound';
import type { Spot, Stage, Thing } from './stage';
import { still } from './still';
import { DAY, english, figure, Journey, NOISES, PEARLS, say, Script, today, TOAD, whereabouts } from './story';
import type { Trick } from './trout/motion';
import type { Visit } from './visit';
import finsLarge from './trout/fins.webp';
import finsSmall from './trout/fins-small.webp';
import reliefLarge from './trout/relief.webp';
import reliefSmall from './trout/relief-small.webp';
import skinLarge from './trout/skin.webp';
import skinSmall from './trout/skin-small.webp';

const SERVER = import.meta.env.VITE_COUNT ?? 'https://trout-count.gabriele-armento.workers.dev';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)]!;

const water = document.getElementById('water') as HTMLButtonElement;
const canvas = document.getElementById('pool') as HTMLCanvasElement;
const wardrobe = new Wardrobe(device);
const journey = new Journey(device);
// Don't construct Count in the preview: even its constructor reads the player's cookie.
const count = preview === null ? new Count(SERVER, device) : null;
if (preview !== null) {
  journey.taps = Math.max(0, Number(preview) || 0);
  wardrobe.preview(0);
}
const shown = () => count?.shown ?? journey.taps;
const picture = still(wardrobe.worn);
const sound = new Sound();
sound.skin = wardrobe.worn;
const script = new Script();
const spoken = document.getElementById('spoken')!;

if (english) {
  document.documentElement.lang = 'en';
  water.ariaLabel = 'The trout. Tap it.';
  document.getElementById('board')!.textContent = 'Ranking';
  document.getElementById('sound')!.textContent = 'Sound';
  document.getElementById('name')!.ariaLabel = 'Your name';
}
/** The page behind the picture, and the bars of the browser, in the colours of the place. */
function paint(place: number) {
  const { sky, floor } = PAINT[place]!;
  document.documentElement.style.setProperty('--floor', floor);
  document.body.style.background = document.documentElement.style.background = `linear-gradient(${sky[0]}, ${sky[1]} 38%, ${floor} 38.2%)`;
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = sky[0];
}
paint(whereabouts(journey.taps).place);

// ---- She arrives -------------------------------------------------------------------------------------------------------
let stage: Stage | null = null;
let visit: Visit | null = null;
const image = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};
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
  made.onLetter = (size, speed) => sound.clack(size, speed);
  made.onHat = () => {
    sound.tonk();
    talk('t', say('E questo? Il cappello di oggi.', 'And this? Today’s hat.'));
  };
  made.onHit = (place) => {
    sound.blow(place);
    if (!calm) navigator.vibrate?.([40, 30, 60]);
  };
  made.onArrive = (place) => {
    paint(place);
    script.enter(place);
    sound.play(made.tune);
    until = performance.now() + 900;
  };
  let flight = 0;
  made.onSmash = (power) => {
    // Thrown hard enough, she gets changed on the way.
    if (power < 0.5 || performance.now() - flight < 2500) return;
    flight = performance.now();
    const skin = wardrobe.another();
    if (skin === null) return;
    sound.skin = skin;
    void made.wear(skin, true).catch(() => {});
  };
  const where = whereabouts(journey.taps);
  made.open({ place: where.place, round: where.round, left: where.to - journey.taps });
  made.resize(innerWidth, innerHeight);
  made.count(figure(shown()));
  made.watchers(crowd());
  made.quiet = sound.quiet;
  mark(made);
  await new Promise(requestAnimationFrame);
  await made.ready();
  // A phone may take the drawing away while the page sleeps. Starting over loses nothing.
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (wardrobe.worn) void made.wear(wardrobe.worn).catch(() => {});
  sound.play(made.tune);
  script.enter(where.place, (journey.taps - where.from) / (where.to - where.from));
  requestAnimationFrame((now) => {
    stage = made;
    last = now;
    frame(now);
    canvas.classList.add('ready');
    welcome();
    void neighbours();
    setTimeout(() => {
      picture.remove();
      // Skins earned before there were any, or on another page.
      earn();
      // So that the avenue is there the moment the number is touched.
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
const hat = day % 10;
/** Slaps to go before today's hat falls; -1: it has. */
let hatIn = -1;
function welcome() {
  if (!stage) return;
  const fresh = journey.taps === 0;
  if (fresh) stage.speak('t', say('Tocca la trota', 'Tap the trout'));
  else talk('t', say(...PEARLS[day % PEARLS.length]!), 2);
  if (journey.day === day) stage.crown(hat, false);
  else hatIn = fresh ? 19 : 3;
}
addEventListener('pageshow', (e) => {
  // Open since yesterday.
  if (e.persisted && today(Date.now()) !== day) location.reload();
});

// ---- Who speaks --------------------------------------------------------------------------------------------------------
/** When whoever spoke last has been read. */
let until = 0;
let drop = 0;
function talk(who: 't' | 'p' | 'l' | 'toad', text: string, longer = 1) {
  if (!stage || stage.away) return;
  const line = text.replace('{n}', figure(number));
  const seconds = stage.speak(who, line) * longer;
  until = performance.now() + seconds * 720;
  clearTimeout(drop);
  drop = window.setTimeout(() => stage?.hush(), seconds * 1000 + 2600);
  spoken.textContent = line;
}
const crowd = () => [9, 62, 150, 340, 760].filter((at) => at <= journey.taps).length;

// ---- The others --------------------------------------------------------------------------------------------------------
/** The board, to know who is next on the road. */
let board: [string, number][] = [];
let met = '';
async function neighbours() {
  const answer = await count?.board();
  if (answer) board = answer.top;
  road();
}
function road() {
  if (!count || !stage) return;
  const n = count.shown;
  const next = board.filter(([name, taps]) => taps >= n && name !== count.me.name).at(-1);
  const left = next ? next[1] - n + 1 : Infinity;
  if (next && left < 105) {
    stage.ahead({ name: next[0], left });
    if (met !== next[0] && left > 4 && journey.taps > 5 && performance.now() > until + 600) {
      met = next[0];
      talk('p', say(`Ne mancano ${left} e passa ${next[0]}.`, `${left} more and you pass ${next[0]}.`));
    }
  } else if (met && board.some(([name, taps]) => name === met && taps < n)) {
    stage.overtake();
    talk('t', say(`Ciao, ${met}.`, `Bye, ${met}.`));
    met = '';
    void neighbours();
  } else if (!met) stage.ahead(null);
}

// ---- Skins -------------------------------------------------------------------------------------------------------------
/** Puts on what has just been earned, and makes something of it. */
function earn(): boolean {
  if (!stage) return false;
  if (shown() >= 15) void stage.dressable().catch(() => {});
  const skin = wardrobe.reach(shown());
  if (skin === null) return false;
  const { at, line } = SKINS[skin]!;
  talk('t', say(...line), 1.3);
  sound.skin = skin;
  sound.cheer(at >= 1000 ? 11 : at >= 100 ? 8 : 6);
  if (!calm) navigator.vibrate?.([12, 60, 12, 60, 24]);
  stage.perform(at >= 250 ? 'flip' : 'roll');
  void stage.wear(skin, true).catch(() => {});
  return true;
}
let seen = '';
function show() {
  const text = figure(shown());
  if (text !== seen) stage?.count(text);
  seen = text;
  mark();
}
if (count) count.onChange = () => {
  show();
  earn();
  if (!count.online && !offline && count.waiting) talk('toad', say('Non c’è linea. I colpi li tengo io.', 'No signal. I’ll look after your taps.'));
  offline = !count.online;
};
let offline = false;

// ---- One slap ----------------------------------------------------------------------------------------------------------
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
  const before = shown();
  const was = whereabouts(journey.taps);
  const first = journey.taps === 0;
  if (stage) stage.tap(spot, x, y);
  else picture.poke();
  const mine = count?.tap(by < 3 ? x - innerWidth / 2 : 0, by < 3 ? y - innerHeight / 2 : 0, by, at);
  if (mine && by !== BY.assistive) mine[3] = Math.max(0, Math.round(held));
  sound.slap(spot.s, spot.h);
  sound.pluck();
  if (!calm) navigator.vibrate?.(9);
  // Once she has had enough for the day the number stands still, and so does she.
  if (count && count.shown === before) return;
  // The preview goes through a place in a dozen slaps.
  journey.go(count ? 1 : Math.max(1, Math.ceil((was.to - was.from) / 14)));
  show();
  if (!stage) return;
  if (first) stage.hush(true);
  road();
  onward(was.from);

  stage.watchers(crowd());
  if (hatIn > 0 && --hatIn === 0) {
    hatIn = -1;
    journey.visit(day);
    stage.crown(hat, true);
    return;
  }
  if (earn()) return;
  const now = whereabouts(journey.taps);
  const quiet = (performance.now() - until) / 1000;
  const line = stage.leaving ? null : script.next((journey.taps - now.from) / (now.to - now.from), now.to - now.from, first ? -1 : quiet, journey.taps);
  if (line) talk(line[0], say(line[1], line[2]));
  else if (Math.random() < 0.14) stage.noise(pick(NOISES), x, y);

  const n = shown();
  const trick: Trick | null = n % 1000 === 0 ? 'dive' : n % 100 === 0 ? (n % 200 ? 'roll' : 'flip') : n === 10 ? 'hop' : null;
  if (trick && !stage.leaving) {
    stage.perform(trick);
    sound.cheer(n % 1000 === 0 ? 11 : n >= 100 ? 7 : 4);
    return;
  }
  sinceMove++;
  if (sinceMove > moveAfter || (sinceMove > 40 && performance.now() - lastMove > 45_000)) moveOn();
}

/** Down the street, and at the end of it into the next. */
function onward(from: number) {
  if (!stage) return;
  const now = whereabouts(journey.taps);
  if (now.from === from) {
    stage.advance(now.to - journey.taps);
    if (now.to - journey.taps < (now.to - from) * 0.5 && now.to - journey.taps < 30) {
      const next = whereabouts(now.to);
      stage.prepare({ place: next.place, round: next.round, left: next.to - next.from });
    }
  } else stage.leave({ place: now.place, round: now.round, left: now.to - journey.taps });
}

/** Swims somewhere else. Following it is part of the game. */
function moveOn(least = 0) {
  sinceMove = 0;
  lastMove = performance.now();
  moveAfter = 130 + Math.random() * 150;
  stage?.moveOn(least);
}

// ---- Everything else that answers ----------------------------------------------------------------------------------------
let croaks = 0;
function poke(thing: Thing) {
  if (!stage) return;
  if (thing === 'count') return void rank();
  stage.poke(thing);
  if (thing === 'toad') {
    sound.croak();
    talk('toad', say(...TOAD[croaks++ % TOAD.length]!));
  } else if (thing === 'radio') hearing();
  else {
    sound.pop();
    talk(thing === 'old' ? 'p' : 'l', thing === 'old' ? say('Io guardo e basta.', 'I’m only watching.') : say('Non tocchi il personale.', 'Please don’t tap the staff.'));
  }
}
function hearing() {
  sound.toggle();
  if (stage) stage.quiet = sound.quiet;
  speaker.setAttribute('aria-pressed', String(!sound.quiet));
  talk('toad', sound.quiet ? say('Che pace.', 'Peace at last.') : say('Musica!', 'Music!'));
}
/** To the avenue where everybody has a monument. */
async function rank() {
  if (!stage || stage.away) return;
  const { Visit } = await import('./visit');
  if (stage.away) return;
  visit ??= new Visit(stage, count, { place: () => whereabouts(journey.taps).place, pop: () => sound.pop(), taps: shown });
  stage.hush();
  visit.open();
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
    // Into the ground and up again somewhere else. Nothing registers meanwhile.
    gone = true;
    cancel();
    talk('p', say('È andata di là.', 'She went that way.'));
    stage?.dive();
    setTimeout(() => (gone = false), 1600);
  } else if (say_ && say_ !== lastSay) talk('t', say_ === 'full' ? say('Per oggi basta. Torni domani.', 'That’s enough for today. Come back tomorrow.') : say('Mi riposo. Torni fra un po’.', 'I’m resting. Come back in a while.'), 2);
  if (stage) stage.motion.tired = say_ === 'rest' || say_ === 'full';
  lastSay = say_;
};

// ---- Sound, comings and goings -------------------------------------------------------------------------------------------
const speaker = document.getElementById('sound')!;
speaker.setAttribute('aria-pressed', String(!sound.quiet));
speaker.addEventListener('click', hearing);
document.getElementById('board')!.addEventListener('click', () => void rank());
for (const end of ['pointerup', 'touchend', 'click', 'keyup'] as const) addEventListener(end, () => sound.wake());
addEventListener('pagehide', () => count?.leave());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancel();
    count?.leave();
  } else if (today(Date.now()) !== day && (Date.now() % DAY) > 0) location.reload();
  else count?.heard(400);
});
addEventListener('pageshow', (e) => e.persisted && count?.heard(400));
addEventListener('storage', () => count?.heard());

// ---- Time --------------------------------------------------------------------------------------------------------------
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const { tempo } = stage!;
  // (Pictures never come quite on time.)
  if (tempo < 60 && now - last < 1000 / tempo - 5) return;
  const dt = (now - last) / 1000;
  if (tempo === 60) stage!.keepUp(dt);
  last = now;
  stage!.update(Math.min(0.07, Math.max(0.001, dt)));
  stage!.render();
}
