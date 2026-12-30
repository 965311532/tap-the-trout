export type Point = { x: number; y: number; at: number };
export const QUICK = 260;

/** Once a finger has travelled, coming back to the same pixel never makes it a tap again. */
export class Gesture {
  private moved = false;
  last: Point;
  private samples: Point[];

  constructor(readonly start: Point, private readonly slop: number) {
    this.last = start;
    this.samples = [start];
  }

  move(p: Point) {
    if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > this.slop) this.moved = true;
    this.last = p;
    this.samples.push(p);
    while (this.samples.length > 2 && this.samples[1]!.at <= p.at - 85) this.samples.shift();
  }

  get quick() {
    return !this.moved && this.last.at - this.start.at <= QUICK;
  }

  /** CSS pixels per second. A pause before letting go puts the trout down gently. */
  velocity() {
    const { x, y, at } = this.last;
    const first = this.samples[0]!;
    const dt = at - first.at;
    if (!this.moved) return { x: 0, y: 0 };
    // A flick after a still hold can have just one movement sample.
    const seconds = Math.max(16, Math.min(85, dt)) / 1000;
    return { x: (x - first.x) / seconds, y: (y - first.y) / seconds };
  }
}

/** Count expects landing times in order. Fingers can lift in either order, and pixel reads can finish later still. */
export class Landings {
  private queue: { run?: () => void }[] = [];

  reserve() {
    const entry: { run?: () => void } = {};
    this.queue.push(entry);
    return (run: () => void = () => {}) => {
      if (entry.run) return;
      entry.run = run;
      while (this.queue[0]?.run) this.queue.shift()!.run!();
    };
  }
}
