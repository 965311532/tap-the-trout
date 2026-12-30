import { device, preview } from './device';
import { gift, Lake, LAKE, today } from './lake';
import { PRO, SKINS } from './skins';
import './journal.css';

const $ = (id: string) => document.getElementById(id)!;
const clues = new Map([
  [1, 'You found a trout in a smoking crater.'],
  [5, 'You touched it. Every star blinked.'],
  [16, '“First time on Earth,” it says.'],
  [42, 'There’s a lake here now.'],
  [75, 'Your finger leaves a little trail of stars.'],
  [180, 'Someone inside taps back.'],
  [375, '“He came to meet me. I landed a bit hard.”'],
  [750, 'There’s a wet footprint on the moon.'],
  [1750, 'A little silver scale falls out of the helmet.'],
  [3750, '“On my planet we forge our own stars.”'],
  [7500, 'The brightest one is missing.'],
  [15_000, 'Inside the crown, a number. Yours.'],
  [37_500, '“I never said I was the king.”'],
  [75_000, 'There’s a door on the underside of the lake.'],
  [150_000, 'You try the handle. The moon turns.'],
  [375_000, 'A voice in the well asks to speak to Earth.'],
  [750_000, 'You recognise the knock.'],
]);
const story = [...clues, ...SKINS.slice(1).map(({ at, line }) => [at, line] as const)].sort(([a], [b]) => a - b);

const remarks = [
  'Porca trota!',
  'That’s quite enough.',
  'I’m going to tap you back.',
  'Politics? Christian Democrat. Can’t lose customers.',
  'Was that you or the king?',
  'I want a word with your thumb.',
  'I liked you better at five.',
  '“Just one more.” You said that yesterday.',
  'Left or right? I swim down the middle.',
  'Careful. That bit is imported.',
  'Do it again. Slowly.',
  'I can see your fingerprints from space.',
];

export class Journal {
  private lake = new Lake(device, preview !== null);
  private readonly select = $('gifts') as HTMLSelectElement;
  private timer = 0;
  private next = 12;
  private remark = Math.floor(Math.random() * remarks.length);
  private pro = false;
  private last = -1;
  paint: (number: number, worn: number) => void = () => {};

  start(announce: (line: string) => void) {
    this.select.addEventListener('change', () => {
      this.lake.wear(Number(this.select.value));
      this.dress();
    });
    const visit = () => {
      if (document.hidden) return;
      const date = today(Date.now());
      if (this.lake.visit(date)) {
        this.display();
        announce('Today’s gift · ' + gift(date.id).name);
      }
      clearTimeout(this.timer);
      this.timer = window.setTimeout(visit, date.until);
    };
    this.display();
    visit();
    document.addEventListener('visibilitychange', visit);
    addEventListener('pageshow', visit);
    if (preview === null) addEventListener('storage', (event) => {
      if (event.key !== LAKE) return;
      this.lake = new Lake(device);
      if (event.newValue === null) this.lake.visit(today(Date.now()), false);
      this.display();
    });
  }

  private display() {
    const { id, pearl } = today(Date.now());
    $('pearl').textContent = '“' + pearl + '”';
    document.documentElement.style.setProperty('--pearl', gift(id).colour);
    this.select.replaceChildren(...this.lake.kept.map((n) => new Option(gift(n).name, String(n))), new Option('None', '-1'));
    this.select.value = String(this.lake.worn);
    this.dress();
  }

  dress() {
    const { number, worn } = this.lake;
    const current = this.lake.kept[0];
    $('gift').textContent = current === undefined || worn === current ? 'Today’s gift' : 'Today’s gift · ' + gift(current).name;
    $('number').textContent = 'Trout #' + number;
    this.paint(number, worn);
  }

  show(taps: number, serial: unknown) {
    if (this.lake.identify(serial)) this.dress();
    if (taps === this.last) return;
    this.last = taps;
    if (this.pro !== (taps >= PRO)) {
      this.pro = taps >= PRO;
      $('plaque').hidden = !this.pro;
    }
    if (($('journal') as HTMLDialogElement).open) this.read();
  }

  read() {
    const known = story.filter(([at]) => at <= this.last);
    const next = story[known.length];
    $('more').textContent = !known.length ? 'Tap the trout to hear its story.' : next ? 'More at ' + next[0].toLocaleString('en') + ' taps.' : 'The lake goes quiet.';
    $('tale').replaceChildren(...known.reverse().map(([at, line]) => {
      const row = document.createElement('p');
      const when = document.createElement('small');
      when.textContent = at.toLocaleString('en');
      row.append(when, line);
      return row;
    }));
  }

  /** A clue takes precedence. Give the standings and other announcements plenty of quiet. */
  speak(n: number, busy: boolean) {
    if (clues.has(n)) return clues.get(n);
    if (busy || n % 10 === 0 || --this.next > 0) return;
    this.next = 30 + Math.floor(Math.random() * 65);
    const line = remarks[this.remark++ % remarks.length];
    if (Math.random() < 0.3 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('shooting-star').animate([
        { transform: 'translate(0, 0) rotate(-23deg)', opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: 'translate(-72vw, 30vw) rotate(-23deg)', opacity: 0 },
      ], 860);
    }
    return line;
  }

  forget() {
    this.lake.forget();
    // A fresh trout wears today's gift without writing anything back on Forget.
    this.lake.visit(today(Date.now()), false);
    this.display();
    $('tale').replaceChildren();
    this.show(0, null);
  }
}
