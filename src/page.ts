// The words and numbers over the pool, and its two panels: the leaderboard and the skins.
import type { Count, NameError } from './count';
import { SKINS, type Wardrobe } from './skins';
import { standings, type Row } from './standings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const figure = (n: number) => n.toLocaleString('en');
const taps = (n: number) => `${figure(n)} ${n === 1 ? 'tap' : 'taps'}`;

const PROBLEMS: Record<NameError, string> = {
  taken: 'Somebody already has that name.',
  length: 'Between 2 and 16 characters.',
  letters: "Only letters, numbers, spaces and - _ . '",
  word: 'Not that one. Try another.',
  later: "That's a lot of names. Try again later.",
  offline: 'The pond is not answering. Tap a little, then try again.',
};

/** Everybody has a colour of their own, the same everywhere: dark enough to read on the sky and on paper. */
const COLOURS = ['#b0352f', '#0a6a70', '#7440a8', '#94480a', '#2b6a2d', '#1d5a9e', '#a8286a', '#5c5a10'];
const colour = (name: string) => COLOURS[[...name].reduce((sum, c) => (sum * 31 + c.codePointAt(0)!) >>> 0, 7) % COLOURS.length]!;
const who = (name: string) => {
  const b = document.createElement('b');
  b.textContent = name;
  b.style.setProperty('--colour', colour(name));
  b.style.setProperty('--light', 'color-mix(in srgb, var(--colour) 32%, white)');
  return b;
};
const icon = (id: string) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use') as SVGUseElement;
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
};
/** Pixels of a skin's little picture. */
const PICTURE = [240, 132] as const;

export class Page {
  private readonly count = $<HTMLOutputElement>('count');
  private readonly line = $('line');
  private readonly spoken = $('spoken');
  private readonly board = $<HTMLDialogElement>('board');
  private readonly skins = $<HTMLDialogElement>('skins');
  private readonly sheet = $('sign');
  private readonly top = $<HTMLOListElement>('top');
  private readonly name = $<HTMLInputElement>('name');
  private readonly problem = $('problem');
  private bump: Animation | null = null;
  private said = { text: '', until: 0 };
  private refresh = 0;
  private speak = 0;
  /** Names given up a moment ago: the server's list may still have them. */
  private readonly former = new Set<string>();
  /** Another skin was chosen. */
  onWear: (skin: number) => void = () => {};
  /** Draws the trout in these skins (-1: its shadow). */
  draw: (into: { skin: number; canvas: HTMLCanvasElement }[]) => Promise<void> = async () => {};
  /** A panel is open and leaves this many pixels free above it, or (null) none is. */
  onOpen: (above: number | null) => void = () => {};

  constructor(
    private readonly model: Count | null,
    private readonly wardrobe: Wardrobe,
    private readonly calm: boolean,
  ) {
    if (model) $('open').addEventListener('click', () => this.open());
    else {
      document.querySelector('h1')!.textContent = 'Preview · tap to advance';
      $('open').textContent = 'Play for real';
      $('open').addEventListener('click', () => location.assign('/'));
    }
    $('dress').addEventListener('click', () => this.wardrobeOpen());
    for (const panel of [this.board, this.skins]) {
      panel.querySelector('.close')!.addEventListener('click', () => panel.close());
      panel.addEventListener('click', (e) => {
        if (e.target !== panel) return;
        const { left, right, top, bottom } = panel.getBoundingClientRect();
        if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) panel.close();
      });
      panel.addEventListener('close', () => {
        clearInterval(this.refresh);
        this.onOpen(null);
      });
      new ResizeObserver(() => panel.open && this.onOpen(panel.offsetTop)).observe(panel);
    }
    $('rename').addEventListener('click', () => this.asking(!!this.sheet.hidden));
    $('nameless').addEventListener('click', () => this.asking(true));
    $('sign').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.sign();
    });
    this.name.addEventListener('input', () => (this.problem.textContent = ''));
    // On Safari a keyboard shrinks only the visible part of the window. Keep the form inside it.
    const viewport = window.visualViewport;
    if (viewport) {
      const fit = () => {
        const typing = this.board.open && !this.sheet.hidden && viewport.scale === 1;
        const hidden = typing ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
        this.board.style.setProperty('--keyboard', `${hidden}px`);
        this.board.style.setProperty('--visible', typing ? `${viewport.height}px` : '100dvh');
      };
      for (const event of ['resize', 'scroll']) viewport.addEventListener(event, fit);
      this.name.addEventListener('focus', fit);
    }
    const forget = $<HTMLButtonElement>('forget');
    forget.addEventListener('click', async () => {
      if (!forget.dataset.sure) {
        forget.dataset.sure = 'yes';
        forget.textContent = 'Really? Your count goes back to zero.';
        return;
      }
      forget.disabled = true;
      const done = await model?.forget();
      if (done) {
        wardrobe.forget();
        this.onWear(0);
      }
      forget.disabled = false;
      delete forget.dataset.sure;
      forget.textContent = done ? 'Forgotten.' : 'It did not work. Try again.';
      void this.fill();
    });
    this.show();
  }

  get reading() {
    return this.board.open || this.skins.open;
  }

  /** Something to say for a few seconds, instead of the standing. */
  say(text: string, seconds = 3.5) {
    this.said = { text, until: performance.now() + seconds * 1000 };
    this.show();
    setTimeout(() => this.show(), seconds * 1000 + 20);
  }

  show(tapped = false) {
    const n = this.model?.shown ?? SKINS[this.wardrobe.worn]!.at;
    const text = figure(n);
    if (this.count.textContent !== text) {
      this.count.textContent = text;
      this.count.style.setProperty('--n', String(text.length));
    }
    if (tapped && !this.calm) {
      this.bump?.cancel();
      const lean = (Math.random() - 0.5) * 5;
      this.bump = this.count.animate([{ transform: `scale(1.13) rotate(${lean}deg)` }, { transform: `scale(0.985) rotate(${-lean * 0.3}deg)`, offset: 0.55 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
    const line = performance.now() < this.said.until ? [this.said.text] : this.standing(n);
    if (this.line.textContent !== line.map((part) => (typeof part === 'string' ? part : part.textContent)).join('')) this.line.replaceChildren(...line);
    this.reward(n);
    if (tapped) {
      // Read out once the tapping pauses.
      clearTimeout(this.speak);
      this.speak = window.setTimeout(() => (this.spoken.textContent = `${taps(n)}. ${this.line.textContent}`), 1400);
    }
  }

  private standing(n: number): (string | Node)[] {
    if (!this.model) return [SKINS[this.wardrobe.worn]!.line || 'Try every skin. Nothing counts here.'];
    const { ahead, rank, name } = this.model.me;
    if (!n) return ['A simple game for simple people.'];
    if (!this.model.online) return ['No connection. Your taps are safe here.'];
    if (rank === null) return ['\u00a0'];
    if (!ahead) return rank === 1 ? (name ? [icon('i-fish'), ' You are the top trout.'] : ['You would be first. Put your name on it.']) : [`#${figure(rank)}`];
    const left = ahead.count - n + 1;
    return left > 0 ? [`${taps(left)} to pass `, who(ahead.name)] : ['You just passed ', who(ahead.name), '!'];
  }

  /** The button that says what tapping earns next. */
  private reward(n: number) {
    const next = this.wardrobe.next(n);
    const text = next ? `${figure(next.left)} to ${next.skin.name}` : 'Skins';
    const label = $('next');
    if (label.textContent === text) return;
    label.textContent = text;
    $('dress').style.setProperty('--part', String(next?.part ?? 1));
  }

  /** A skin has just been earned. */
  earned() {
    this.show();
    if (!this.calm) $('dress').animate([{ scale: '1' }, { scale: '1.14' }, { scale: '1' }], { duration: 420, easing: 'ease-out' });
    if (this.skins.open) this.hang();
  }

  private open() {
    this.board.showModal();
    this.asking(false);
    $('forget').textContent = 'Forget me';
    delete $('forget').dataset.sure;
    void this.fill();
    this.refresh = window.setInterval(() => void this.fill(), 20_000);
  }

  /** The field for a name is there only when asked for. */
  private asking(yes: boolean) {
    this.sheet.hidden = !yes;
    $('rename').setAttribute('aria-expanded', String(yes));
    this.problem.textContent = '';
    if (!yes) return;
    this.name.value = this.model?.me.name ?? '';
    this.name.focus();
    this.name.select();
  }

  // ---- Skins ---------------------------------------------------------------------------------------------------------

  private wardrobeOpen() {
    this.skins.showModal();
    this.hang();
  }

  /** One tile for each: the trout in it, or its shadow until it is earned. */
  hang() {
    if (!this.skins.open) return;
    const { best, worn } = this.wardrobe;
    $('legend').textContent = SKINS[worn]!.line;
    const next = this.wardrobe.next(this.model?.shown ?? 0);
    const pictures: { skin: number; canvas: HTMLCanvasElement }[] = [];
    const tiles = SKINS.map(({ name, at }, i) => {
      const tile = Object.assign(document.createElement('button'), { type: 'button', disabled: i > best });
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = PICTURE;
      pictures.push({ skin: i > best ? -1 : i, canvas });
      const known = i <= best + 1;
      const note = i <= best ? (i === worn ? 'on' : '') : i === best + 1 ? `${figure(next!.left)} to go` : `at ${figure(at)}`;
      tile.append(canvas, Object.assign(document.createElement('b'), { textContent: known ? name : '?' }), Object.assign(document.createElement('small'), { textContent: note || '\u00a0' }));
      tile.setAttribute('aria-pressed', String(i === worn));
      tile.addEventListener('click', () => {
        this.onWear(i);
        $('legend').textContent = SKINS[i]!.line;
        for (const [k, other] of tiles.entries()) {
          other.setAttribute('aria-pressed', String(k === i));
          if (k <= best) other.querySelector('small')!.textContent = k === i ? 'on' : '\u00a0';
        }
      });
      return tile;
    });
    $('rail').replaceChildren(...tiles);
    void this.draw(pictures).catch(() => {});
  }

  // ---- Leaderboard ---------------------------------------------------------------------------------------------------

  private async sign() {
    if (!this.model) return;
    const name = this.name.value.trim();
    const send = $('sign').querySelector('button')!;
    send.disabled = true;
    const was = this.model.me.name;
    const wrong = await this.model.name(name);
    send.disabled = false;
    this.problem.textContent = wrong ? PROBLEMS[wrong] : '';
    if (wrong) return this.name.focus();
    this.former.delete(name);
    if (was && was !== name) {
      this.former.add(was);
      setTimeout(() => this.former.delete(was), 30_000);
    }
    this.name.blur();
    this.asking(false);
    await this.fill();
    this.top.querySelector('.you')?.scrollIntoView({ block: 'nearest' });
  }

  private row({ rank, name, count, you }: Row) {
    const li = document.createElement('li');
    if (you) li.className = 'you';
    const place = Object.assign(document.createElement('span'), { textContent: String(rank) });
    if (rank === 1) place.append(icon('i-fish'));
    li.append(place, who(name), Object.assign(document.createElement('span'), { textContent: figure(count) }));
    return li;
  }

  private async fill(): Promise<void> {
    if (!this.model) return;
    const { name } = this.model.me;
    $('who').textContent = name ? 'Your name' : 'Put your name on it';
    this.sheet.querySelector('button')!.textContent = name ? 'Change' : 'Add me';
    $('rename').setAttribute('aria-label', name ? 'Change your name' : 'Put your name on it');
    const board = await this.model.board();
    if (!board) {
      $('total').textContent = 'The pond is not answering right now.';
      return;
    }
    const { me, shown } = this.model;
    const rows = standings(board.top, me, shown, this.former);
    this.top.replaceChildren(...rows.map((row) => this.row(row)));
    // Whoever tapped without a name is not on it, and may not know why.
    $('nameless').hidden = me.name !== null || !shown;
    $('nameless-count').textContent = figure(shown);
    // A cached total can be smaller than the scores above it while a new name is being listed.
    const players = Math.max(board.players, rows.length);
    const total = Math.max(board.taps, rows.reduce((sum, row) => sum + row.count, 0));
    $('total').textContent = rows.length ? `${taps(total)} so far, by ${figure(players)} ${players === 1 ? 'person' : 'people'}.` : 'Nobody yet. It could be you.';
  }
}
