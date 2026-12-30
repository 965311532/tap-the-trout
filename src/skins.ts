// What tapping earns: skins for the trout. How each looks is in trout/dress.ts, which comes after the trout itself.
import type { device } from './device';

export type Skin = {
  name: string;
  /** Taps it takes. */
  at: number;
  /** Said when it is earned. */
  line: string;
  /** Colour of the water that flies off it, and how much of it. */
  drops: [string, number];
  /** Makes the still picture, shown until the trout is there, look roughly like it. */
  still: string;
};
export const PRO = 1_000_000;
export const SKINS: Skin[] = [
  { name: 'Original', at: 0, line: '', drops: ['#ffffff', 0], still: 'none' },
  { name: 'Briar', at: 25, line: 'A bell rings under the lake.', drops: ['#ff9db0', 0.55], still: 'sepia(1) hue-rotate(-55deg) saturate(2.4) brightness(0.95)' },
  { name: 'Lantern', at: 100, line: 'A window lights up in the drowned keep.', drops: ['#ffb27a', 0.45], still: 'sepia(0.7) hue-rotate(-22deg) saturate(2.6) brightness(1.15)' },
  { name: 'Warden', at: 250, line: 'They lost a king here.', drops: ['#ffa63d', 0.6], still: 'sepia(1) hue-rotate(-14deg) saturate(3.4)' },
  { name: 'Wisp', at: 500, line: 'His lanterns are still looking.', drops: ['#22e6ff', 0.75], still: 'brightness(0.22) saturate(0.6) hue-rotate(150deg)' },
  { name: 'Mail', at: 1000, line: 'You found his armour. Empty.', drops: ['#dfe8ee', 0.8], still: 'grayscale(1) contrast(1.2)' },
  { name: 'Cinder', at: 2500, line: 'The forge is still hot.', drops: ['#ff5a14', 0.95], still: 'brightness(0.28) sepia(1) hue-rotate(-40deg) saturate(3)' },
  { name: 'Astral', at: 5000, line: 'The stars remember his shape.', drops: ['#b48cff', 0.85], still: 'brightness(0.3) sepia(1) hue-rotate(210deg) saturate(3)' },
  { name: 'Crown', at: 10_000, line: 'There’s the crown. Bit small.', drops: ['#ffc93a', 0.95], still: 'sepia(1) saturate(3.2) brightness(1.05)' },
  { name: 'Monarch', at: 25_000, line: 'Long live the trout.', drops: ['#ff8ae0', 0.6], still: 'saturate(3) hue-rotate(40deg)' },
  { name: 'Orbit', at: 50_000, line: 'Something circles the crown.', drops: ['#9dfbff', 0.9], still: 'grayscale(1) brightness(0.65) sepia(1) hue-rotate(135deg)' },
  { name: 'Tide', at: 100_000, line: 'The stairs come up for air.', drops: ['#00efba', 0.9], still: 'sepia(1) hue-rotate(115deg) saturate(3)' },
  { name: 'Bloom', at: 250_000, line: 'Roses in the king’s boots. Still growing.', drops: ['#ff4a99', 0.9], still: 'sepia(1) hue-rotate(-65deg) saturate(4)' },
  { name: 'Comet', at: 500_000, line: 'Look up. Another one is falling.', drops: ['#c5adff', 0.95], still: 'sepia(1) hue-rotate(205deg) saturate(3)' },
  { name: 'Sun', at: PRO, line: 'Pro tapper. The king wants your autograph.', drops: ['#ffcf55', 1], still: 'sepia(1) saturate(5) brightness(1.3)' },
];

const KEPT = 'skin';

/** Which skins somebody has and which one the trout wears. Earned once, a skin stays, whatever happens to the count. */
export class Wardrobe {
  /** The best one earned, and the one worn. */
  best = 0;
  worn = 0;

  constructor(private readonly store: Pick<typeof device, 'getItem' | 'setItem' | 'removeItem'>) {
    try {
      const { best, worn } = JSON.parse(store.getItem(KEPT) ?? '{}');
      if (SKINS[best]) this.best = best;
      if (SKINS[worn] && worn <= this.best) this.worn = worn;
    } catch {
      // Unreadable: the count earns them again.
    }
  }

  /** Only on the preview page, whose store lives in memory. */
  preview(taps: number) {
    this.best = SKINS.length - 1;
    this.wear(Math.max(0, SKINS.findLastIndex(({ at }) => at <= taps)));
  }

  /** With this many taps: a skin just earned, which the trout puts on, or null. */
  reach(count: number): number | null {
    const best = SKINS.findLastIndex(({ at }) => at <= count);
    if (best <= this.best) return null;
    this.best = best;
    this.wear(best);
    return best;
  }

  wear(skin: number) {
    if (skin > this.best || !this.best) return;
    this.worn = skin;
    this.store.setItem(KEPT, JSON.stringify({ best: this.best, worn: skin }));
  }

  /** What comes next, how many taps away, and how far along the way (0…1). Null when there is nothing left to earn. */
  next(count: number) {
    const skin = SKINS[this.best + 1];
    if (!skin) return null;
    const from = SKINS[this.best]!.at;
    return { skin, left: Math.max(1, skin.at - count), part: Math.min(1, Math.max(0, (count - from) / (skin.at - from))) };
  }

  forget() {
    this.best = this.worn = 0;
    this.store.removeItem(KEPT);
  }
}
