// The words and numbers over the pool, and the leaderboard.
import type { Count, NameError } from './count';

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

export class Page {
  private readonly count = $<HTMLOutputElement>('count');
  private readonly line = $('line');
  private readonly spoken = $('spoken');
  private readonly dialog = $<HTMLDialogElement>('board');
  private readonly top = $<HTMLOListElement>('top');
  private readonly name = $<HTMLInputElement>('name');
  private readonly problem = $('problem');
  private bump: Animation | null = null;
  private said = { text: '', until: 0 };
  private refresh = 0;
  private speak = 0;
  private secret: string | null = null;

  constructor(
    private readonly model: Count,
    private readonly calm: boolean,
  ) {
    // Gabriele's private link carries a key after the #. It stays in this tab and leaves the address bar at once.
    const key = /^#owner=(.+)$/.exec(location.hash)?.[1];
    if (key) {
      sessionStorage.setItem('trout-owner', key);
      history.replaceState(null, '', location.pathname);
    }
    this.secret = sessionStorage.getItem('trout-owner');

    $('open').addEventListener('click', () => this.open());
    $('close').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', (e) => e.target === this.dialog && this.dialog.close());
    this.dialog.addEventListener('close', () => clearInterval(this.refresh));
    $('sign').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.sign();
    });
    this.name.addEventListener('input', () => (this.problem.textContent = ''));
    const forget = $<HTMLButtonElement>('forget');
    forget.addEventListener('click', async () => {
      if (!forget.dataset.sure) {
        forget.dataset.sure = 'yes';
        forget.textContent = 'Really? Your count goes back to zero.';
        return;
      }
      forget.disabled = true;
      const done = await model.forget();
      forget.disabled = false;
      delete forget.dataset.sure;
      forget.textContent = done ? 'Forgotten.' : 'It did not work. Try again.';
      void this.fill();
    });
    this.show();
  }

  get reading() {
    return this.dialog.open;
  }

  /** Something to say for a few seconds, instead of the standing. */
  say(text: string, seconds = 3.5) {
    this.said = { text, until: performance.now() + seconds * 1000 };
    this.show();
    setTimeout(() => this.show(), seconds * 1000 + 20);
  }

  show(tapped = false) {
    const n = this.model.shown;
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
    const line = performance.now() < this.said.until ? this.said.text : this.standing(n);
    if (this.line.textContent !== line) this.line.textContent = line;
    if (tapped) {
      // Read out once the tapping pauses.
      clearTimeout(this.speak);
      this.speak = window.setTimeout(() => (this.spoken.textContent = `${taps(n)}. ${this.line.textContent}`), 1400);
    }
  }

  private standing(n: number): string {
    const { ahead, rank, name } = this.model.me;
    if (!n) return 'A simple game for simple people.';
    if (!this.model.online) return 'No connection. Your taps are safe here.';
    if (rank === null) return ' ';
    if (!ahead) return rank === 1 ? (name ? 'Nobody is ahead of you.' : 'You would be first. Put your name on it.') : `#${figure(rank)}`;
    const left = ahead.count - n + 1;
    return left > 0 ? `${taps(left)} to pass ${ahead.name}` : `You just passed ${ahead.name}!`;
  }

  private open() {
    this.dialog.showModal();
    this.problem.textContent = '';
    $('forget').textContent = 'Forget me';
    delete $('forget').dataset.sure;
    void this.fill();
    this.refresh = window.setInterval(() => void this.fill(), 20_000);
  }

  private async sign() {
    const name = this.name.value.trim();
    const send = $('sign').querySelector('button')!;
    send.disabled = true;
    const wrong = await this.model.name(name);
    send.disabled = false;
    this.problem.textContent = wrong ? PROBLEMS[wrong] : '';
    if (wrong) return this.name.focus();
    this.name.value = '';
    this.name.blur();
    await this.fill();
    this.top.querySelector('.you')?.scrollIntoView({ block: 'nearest' });
  }

  private row(rank: number, name: string, count: number, you: boolean) {
    const li = document.createElement('li');
    if (you) li.className = 'you';
    for (const text of [String(rank), name, figure(count)]) li.append(Object.assign(document.createElement('span'), { textContent: text }));
    return li;
  }

  private async fill(): Promise<void> {
    const { me } = this.model;
    $('who').textContent = me.name ? `You are ${me.name}. Another name?` : 'Put your name on it';
    $('sign').querySelector('button')!.textContent = me.name ? 'Change' : 'Add me';
    if (this.secret) return this.fillForOwner(this.secret);
    const board = await this.model.board();
    if (!board) {
      $('total').textContent = 'The pond is not answering right now.';
      return;
    }
    let mine = false;
    const rows = board.top.map(([name, count], i) => {
      const you = name === me.name;
      mine ||= you;
      return this.row(i + 1, name, you ? Math.max(count, this.model.shown) : count, you);
    });
    if (me.name && !mine && me.rank) rows.push(this.row(me.rank, me.name, this.model.shown, true));
    this.top.replaceChildren(...rows);
    $('total').textContent = board.top.length ? `${taps(board.taps)} so far, by ${figure(board.players)} ${board.players === 1 ? 'person' : 'people'}.` : 'Nobody yet. It could be you.';
  }

  /** The same list with a way to take a name off it, or to put it back. */
  private async fillForOwner(secret: string): Promise<void> {
    type Entry = { name: string; count: number; today: number; removed: boolean; suspected: boolean };
    const answer = (await this.model.owner(secret, { do: 'list' })) as { list?: Entry[] } | null;
    if (!answer?.list) {
      sessionStorage.removeItem('trout-owner');
      this.secret = null;
      return this.fill();
    }
    this.top.replaceChildren(
      ...answer.list.map((e, i) => {
        const li = this.row(i + 1, e.suspected ? `${e.name} (machine?)` : e.name, e.count, false);
        const act = Object.assign(document.createElement('button'), { type: 'button', textContent: e.removed ? 'Restore' : 'Remove' });
        act.addEventListener('click', async () => {
          act.disabled = true;
          await this.model.owner(secret, { do: e.removed ? 'restore' : 'remove', name: e.name });
          await this.fill();
        });
        li.append(act);
        return li;
      }),
    );
    $('total').textContent = 'Owner view: a removed name leaves the board for good, until you restore it.';
  }
}
