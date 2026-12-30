// The words and numbers over the pool, and the panels over it.
import type { Count, Cup, CupAction, NameError } from './count';
import { Journal } from './journal';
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
  readonly journal = new Journal();
  private readonly book = $<HTMLDialogElement>('journal');
  private readonly board = $<HTMLDialogElement>('board');
  private readonly skins = $<HTMLDialogElement>('skins');
  private readonly sheet = $('sign');
  private readonly top = $<HTMLOListElement>('top');
  private readonly name = $<HTMLInputElement>('name');
  private readonly problem = $('problem');
  private bump: Animation | null = null;
  private said = { text: '', until: 0 };
  private refresh = 0;
  private view = 'all';
  private request = 0;
  private invite = '';
  private entering = false;
  private cups: Cup[] = [];
  private readonly picker = $<HTMLSelectElement>('cups');
  private readonly notice = $('notice');
  private readonly start = $<HTMLButtonElement>('start');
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
    $('open').addEventListener('click', () => this.open());
    for (const button of document.querySelectorAll<HTMLButtonElement>('#boards button')) {
      button.addEventListener('click', () => {
        this.view = button.dataset.view!;
        this.asking(false);
        void this.fill();
      });
    }
    $('first-tap').addEventListener('click', () => {
      this.entering = true;
      this.board.close();
      this.say('Tap the trout to enter the cup.', 5);
    });
    this.picker.addEventListener('change', () => this.showCup());
    this.start.addEventListener('click', () => void this.fill('create'));
    $('copy').addEventListener('click', () => void this.copyLink());
    $('leave').addEventListener('click', () => {
      if ($('leave').textContent === 'Leave cup') $('leave').textContent = 'Leave now?';
      else void this.fill('leave');
    });
    if (!model) {
      document.querySelector('h1')!.textContent = 'Preview · tap to advance';
      $('rename').hidden = $('board').querySelector('details')!.hidden = true;
      $('play').hidden = false;
    } else {
      const enter = async () => {
        const code = /^#cup=([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.exec(location.hash)?.[1];
        if (top !== self) return;
        this.invite = '';
        if (!code) return;
        await model.ready;
        if (location.hash !== '#cup=' + code) return;
        this.invite = code;
        this.view = 'cups';
        if (this.skins.open) this.skins.close();
        if (this.book.open) this.book.close();
        this.open();
      };
      void enter();
      addEventListener('hashchange', enter);
    }
    $('dress').addEventListener('click', () => this.wardrobeOpen());
    this.journal.start((line) => this.say(line, 4));
    $('today').addEventListener('click', () => {
      this.journal.read();
      this.book.showModal();
      this.book.scrollTop = 0;
    });
    for (const panel of [this.board, this.skins, this.book]) {
      panel.querySelector('.close')!.addEventListener('click', () => panel.close());
      panel.addEventListener('click', (e) => {
        if (e.target !== panel) return;
        const { left, right, top, bottom } = panel.getBoundingClientRect();
        if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) panel.close();
      });
      panel.addEventListener('close', () => {
        if (panel === this.board) {
          this.request++;
          clearInterval(this.refresh);
        }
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
        this.clearInvite();
        this.cups = [];
        this.picker.replaceChildren();
        this.journal.forget();
        this.said.until = 0;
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
    return this.board.open || this.skins.open || this.book.open;
  }

  /** Something to say for a few seconds, instead of the standing. */
  say(text: string, seconds = 3.5) {
    this.said = { text, until: performance.now() + seconds * 1000 };
    this.show();
    setTimeout(() => this.show(), seconds * 1000 + 20);
  }

  show(tapped = false) {
    const n = this.model?.shown ?? SKINS[this.wardrobe.worn]!.at;
    this.journal.show(n, this.model?.me.serial);
    const text = figure(n);
    const changed = this.count.textContent !== text;
    if (changed) {
      this.count.textContent = text;
      this.count.style.setProperty('--n', String(text.length));
    }
    if (tapped && !this.calm) {
      this.bump?.cancel();
      const lean = (Math.random() - 0.5) * 5;
      this.bump = this.count.animate([{ transform: `scale(1.13) rotate(${lean}deg)` }, { transform: `scale(0.985) rotate(${-lean * 0.3}deg)`, offset: 0.55 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
    if (tapped && changed && this.model) {
      const clue = this.journal.speak(n, performance.now() < this.said.until);
      if (clue) this.say(clue, 4);
    }
    const line = performance.now() < this.said.until ? [this.said.text] : this.standing(n);
    if (this.line.textContent !== line.map((part) => (typeof part === 'string' ? part : part.textContent)).join('')) this.line.replaceChildren(...line);
    this.reward(n);
    if (tapped && this.entering) {
      this.entering = false;
      this.view = 'cups';
      this.open();
      this.asking(true);
    }
    if (tapped) {
      // Read out once the tapping pauses.
      clearTimeout(this.speak);
      this.speak = window.setTimeout(() => (this.spoken.textContent = `${taps(n)}. ${this.line.textContent}`), 1400);
    }
  }

  private standing(n: number): (string | Node)[] {
    if (!this.model) return [SKINS[this.wardrobe.worn]!.line || 'Try every skin. Nothing counts here.'];
    const { ahead, rank, name } = this.model.me;
    if (!n) return ['Tap to score. Hold to grab. Flick to throw.'];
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
    if (!this.board.open) this.board.showModal();
    clearInterval(this.refresh);
    this.asking(false);
    $('forget').textContent = 'Forget me';
    delete $('forget').dataset.sure;
    void this.fill();
    if (this.model) this.refresh = window.setInterval(() => {
      if (!document.hidden && this.sheet.hidden && !this.start.disabled) void this.fill();
    }, 60_000);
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
    if (!this.model.shown) {
      this.problem.textContent = 'Tap the trout once before choosing a name.';
      return;
    }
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

  private clearInvite() {
    this.invite = '';
    this.entering = false;
    if (location.hash.startsWith('#cup=')) history.replaceState(null, '', location.pathname + location.search);
  }

  private showCup() {
    this.notice.textContent = '';
    $('link').hidden = true;
    $('leave').textContent = 'Leave cup';
    const cup = this.cups.find((cup) => cup.code === this.picker.value);
    this.picker.hidden = $('invites').hidden = !cup;
    if (!cup) {
      this.top.replaceChildren();
      $('total').textContent = 'Start a championship and send the link to your friends. Up to 24 players per cup.';
      return;
    }
    this.scores(cup.top);
    $('total').textContent = 'Your whole month counts. The same friends start again on the first, at midnight UTC.';
  }

  private async copyLink() {
    const link = $<HTMLInputElement>('link');
    link.value = location.origin + '/#cup=' + this.picker.value;
    try {
      await navigator.clipboard.writeText(link.value);
      this.notice.textContent = 'Link copied. Anyone with it can join.';
    } catch {
      link.hidden = false;
      link.select();
      this.notice.textContent = 'Copy this link to invite your friends.';
    }
  }

  private scores(top: [string, number][], count = 0, rank: number | null = null) {
    const name = this.model ? this.model.me.name : 'You';
    const listed = top.some(([player]) => player === name);
    const rows = standings(top, { name: count || listed ? name : null, rank }, count);
    this.top.replaceChildren(...rows.map((row) => this.row(row)));
  }

  private async fill(action: CupAction = 'list'): Promise<void> {
    const id = ++this.request;
    const friends = this.view === 'cups';
    for (const button of document.querySelectorAll<HTMLButtonElement>('#boards button'))
      button.setAttribute('aria-pressed', String(button.dataset.view === this.view));
    this.notice.textContent = '';
    this.top.replaceChildren();
    $('total').textContent = 'Checking the lake…';
    $('first-tap').hidden = $('friends').hidden = $('nameless').hidden = true;
    if (!this.model) {
      const mine = SKINS[this.wardrobe.worn]!.at;
      const example: [string, number][] = [['Minnow', 87], ['Pike', 42], ['You', mine]];
      if (friends) example.shift();
      else if (this.view === 'all') example[0]![1] = 8600;
      this.scores(example.sort((a, b) => b[1] - a[1]));
      $('total').textContent = friends ? 'Example cup. Start one in the game to invite friends.' : 'Example scores. Nothing counts in preview.';
      return;
    }
    const { name } = this.model.me;
    $('who').textContent = name ? 'Your name' : 'Put your name on it';
    this.sheet.querySelector('button')!.textContent = name ? 'Change' : 'Add me';
    $('rename').setAttribute('aria-label', name ? 'Change your name' : 'Put your name on it');
    const anonymous = (count: number) => {
      $('nameless').hidden = name !== null || !this.model!.shown;
      $('nameless-count').textContent = figure(count);
    };
    const total = $('total');
    if (friends) {
      if (!name) {
        anonymous(this.model.shown);
        $('first-tap').hidden = !!this.model.shown;
        const first = this.model.shown ? 'Choose a public name' : 'Tap the trout once and choose a public name';
        total.textContent = this.invite ? first + ' to join your friend’s cup.' : first + ' to start a championship with friends.';
        return;
      }
      const code = action === 'leave' ? this.picker.value : this.invite;
      if (this.invite && action === 'list') action = 'join';
      this.start.disabled = true;
      const result = await this.model.cups(action, code);
      this.start.disabled = false;
      if (id !== this.request) return;
      if (typeof result === 'string') {
        if (result === 'gone' || result === 'full' || result === 'limit') this.clearInvite();
        total.textContent = ({ gone: 'That cup has ended.', full: 'That cup is full.', limit: 'Leave a cup first. You can play in five at once.',
          name: 'Choose a public name to play with friends.' } as Record<string, string>)[result] ?? PROBLEMS.offline;
        return;
      }
      if (action === 'join') this.clearInvite();
      const selected = action === 'join' ? code : action === 'create' ? result.cups[0]?.code : this.picker.value;
      this.cups = result.cups;
      this.picker.replaceChildren(...this.cups.map(({ code, top }) =>
        new Option(`Cup ${code.slice(0, 4).toUpperCase()} · ${top.length}/24`, code, false, code === selected)));
      this.start.hidden = this.cups.length >= 5;
      $('friends').hidden = false;
      this.showCup();
      if (action === 'join') this.notice.textContent = 'You’re in. Every tap this month counts.';
      return;
    }
    if (this.view === 'month') {
      const result = await this.model.month();
      if (id !== this.request) return;
      if (typeof result === 'string') {
        total.textContent = PROBLEMS.offline;
        return;
      }
      this.scores(result.top, result.count, result.rank);
      anonymous(result.count);
      const month = new Date(result.month).toLocaleString('en', { month: 'long', timeZone: 'UTC' });
      total.textContent = `${month} · ${taps(result.count)} for you. Back to zero on the first at midnight UTC.`;
      return;
    }
    const board = await this.model.board();
    if (id !== this.request) return;
    if (!board) {
      total.textContent = 'The pond is not answering right now.';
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
    const sum = Math.max(board.taps, rows.reduce((sum, row) => sum + row.count, 0));
    $('total').textContent = rows.length ? `${taps(sum)} so far, by ${figure(players)} ${players === 1 ? 'person' : 'people'}.` : 'Nobody yet. It could be you.';
  }
}
