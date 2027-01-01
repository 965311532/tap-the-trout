// A walk down the avenue: who is there, your own stone and the name on it, the letter box and the small print.
import type { Count, NameError } from './count';
import type { Stage } from './stage';
import { standings, type Row } from './standings';
import { send } from './postcard';
import { say } from './story';
import { Avenue } from './world/avenue';

const PROBLEMS: Record<NameError, string> = {
  taken: say('c’è già qualcuno con questo nome', 'somebody already has that name'),
  length: say('da 2 a 16 lettere', 'between 2 and 16 letters'),
  letters: say('solo lettere, numeri, spazi e - _ . ’', 'only letters, numbers, spaces and - _ . ’'),
  word: say('questo no', 'not that one'),
  later: say('quanti nomi: riprovi più tardi', 'that’s a lot of names: try later'),
  offline: say('non c’è linea: riprovi fra poco', 'no signal: try again in a moment'),
};
type Way = { place: () => number; pop: () => void; taps: () => number };

export class Visit {
  private readonly avenue: Avenue;
  private readonly form = document.getElementById('sign') as HTMLFormElement;
  private readonly field = document.getElementById('name') as HTMLInputElement;
  private from: { x: number; y: number; moved: boolean; last: number; at: number } | null = null;
  /** Names given up a moment ago: the server's list may still have them. */
  private readonly former = new Set<string>();
  private busy = false;

  constructor(private readonly stage: Stage, private readonly count: Count | null, private readonly way: Way) {
    this.avenue = new Avenue(stage.renderer, stage.motion.calm);
    this.field.addEventListener('input', () => this.avenue.label(this.field.value, say('invio per scolpire', 'enter to carve it')));
    this.field.addEventListener('blur', () => {
      if (!this.busy) this.stop();
    });
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.carve();
    });
  }
  private get name() {
    return this.count ? this.count.me.name : null;
  }

  open() {
    this.avenue.fill([], [], this.name);
    this.stage.visit(this.avenue);
    void this.fill();
  }
  close() {
    if (!this.stage.away) return;
    this.field.blur();
    this.stage.visit(null);
  }

  private async fill() {
    if (!this.count) {
      const you: Row = { rank: 2, name: say('Lei', 'You'), count: this.way.taps(), you: true };
      const row = (rank: number, name: string, count: number): Row => ({ rank, name, count, you: false });
      return this.avenue.fill([row(1, 'Luccio', you.count + 412), you, row(3, 'Cozza', 87)], [{ ...you, rank: 1 }, row(2, 'Alice', 42)], null);
    }
    const [board, month] = await Promise.all([this.count.board(), this.count.month()]);
    const { me, shown } = this.count;
    const all = board ? standings(board.top, me, shown, this.former) : [];
    const now = typeof month === 'string' ? [] : standings(month.top, { name: month.count ? me.name : null, rank: month.rank }, month.count, this.former);
    if (!this.avenue.writing) this.avenue.fill(all, now, me.name);
  }

  // ---- Your name -----------------------------------------------------------------------------------------------------
  private write() {
    if (!this.count) return;
    if (!this.count.shown) return this.avenue.label(null, say('prima tocchi la trota', 'tap the trout first'));
    this.field.value = this.name ?? '';
    // Within the touch, or a phone keeps its keyboard to itself.
    this.field.focus({ preventScroll: true });
    this.avenue.writing = true;
    this.avenue.label(this.field.value, say('invio per scolpire', 'enter to carve it'));
  }
  private stop() {
    this.avenue.writing = false;
    this.avenue.label(this.name);
  }
  private async carve() {
    if (!this.count || this.busy) return;
    const name = this.field.value.trim();
    const was = this.name;
    if (name === was) return this.field.blur();
    this.busy = true;
    this.avenue.label(name, say('un attimo', 'one moment'));
    const wrong = await this.count.name(name);
    this.busy = false;
    if (wrong) {
      this.avenue.label(name, PROBLEMS[wrong]);
      return this.field.focus({ preventScroll: true });
    }
    this.former.delete(name);
    if (was) {
      this.former.add(was);
      setTimeout(() => this.former.delete(was), 30_000);
    }
    this.way.pop();
    this.field.blur();
    this.stop();
    await this.fill();
  }

  // ---- Walking about -------------------------------------------------------------------------------------------------
  down(e: PointerEvent) {
    // A touch on the page would take the keyboard away from the field.
    e.preventDefault();
    this.avenue.hold();
    this.from = { x: e.clientX, y: e.clientY, moved: false, last: e.clientY, at: e.timeStamp };
  }
  move(e: PointerEvent) {
    const { from } = this;
    if (!from) return;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) from.moved = true;
    if (from.moved) this.avenue.drag(e.clientY - from.last, (e.timeStamp - from.at) / 1000);
    from.last = e.clientY;
    from.at = e.timeStamp;
  }
  walk(wheel: number) {
    if (this.stage.away) this.avenue.drag(wheel, 0.1);
  }
  lost() {
    this.from = null;
    this.avenue.release();
  }
  up(e: PointerEvent) {
    const { from } = this;
    this.lost();
    if (!from || from.moved) return;
    const what = this.avenue.find(e.clientX, e.clientY);
    if (this.avenue.writing && what !== 'name') return this.field.blur();
    if (!what) return;
    this.way.pop();
    if (what === 'name') this.write();
    else if (what === 'privacy') location.href = '/privacy.html';
    else if (what === 'post') void send(this.stage.picture(), this.way.place());
    else {
      this.avenue.poke();
      this.close();
    }
  }
}
