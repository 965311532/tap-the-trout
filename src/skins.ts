// What tapping earns: skins for the trout. How each looks is in trout/dress.ts, which comes after the trout itself.
import type { device } from './device';

export type Skin = {
  /** Taps it takes. */
  at: number;
  /** Colour of the water that flies off it, and how much of it. */
  drops: [string, number];
  /** Makes the still picture, shown until the trout is there, look roughly like it. */
  still: string;
};
export const PRO = 1_000_000;
export const SKINS: Skin[] = [
  { at: 0, drops: ['#ffffff', 0], still: 'none' },
  { at: 25, drops: ['#ff9db0', 0.55], still: 'sepia(1) hue-rotate(-55deg) saturate(2.4) brightness(0.95)' },
  { at: 100, drops: ['#ffb27a', 0.45], still: 'sepia(0.7) hue-rotate(-22deg) saturate(2.6) brightness(1.15)' },
  { at: 250, drops: ['#ffa63d', 0.6], still: 'sepia(1) hue-rotate(-14deg) saturate(3.4)' },
  { at: 500, drops: ['#22e6ff', 0.75], still: 'brightness(0.22) saturate(0.6) hue-rotate(150deg)' },
  { at: 1000, drops: ['#dfe8ee', 0.8], still: 'grayscale(1) contrast(1.2)' },
  { at: 2500, drops: ['#ff5a14', 0.95], still: 'brightness(0.28) sepia(1) hue-rotate(-40deg) saturate(3)' },
  { at: 5000, drops: ['#b48cff', 0.85], still: 'brightness(0.3) sepia(1) hue-rotate(210deg) saturate(3)' },
  { at: 10_000, drops: ['#ffc93a', 0.95], still: 'sepia(1) saturate(3.2) brightness(1.05)' },
  { at: 25_000, drops: ['#ff8ae0', 0.6], still: 'saturate(3) hue-rotate(40deg)' },
  { at: 50_000, drops: ['#9dfbff', 0.9], still: 'grayscale(1) brightness(0.65) sepia(1) hue-rotate(135deg)' },
  { at: 100_000, drops: ['#00efba', 0.9], still: 'sepia(1) hue-rotate(115deg) saturate(3)' },
  { at: 250_000, drops: ['#ff4a99', 0.9], still: 'sepia(1) hue-rotate(-65deg) saturate(4)' },
  { at: 500_000, drops: ['#c5adff', 0.95], still: 'sepia(1) hue-rotate(205deg) saturate(3)' },
  { at: PRO, drops: ['#ffcf55', 1], still: 'sepia(1) saturate(5) brightness(1.3)' },
];

const KEPT = 'skin';

/** The best skin somebody has earned, which is the one she wears. It stays, whatever happens to the count. */
export class Wardrobe {
  worn = 0;

  constructor(private readonly store: Pick<typeof device, 'getItem' | 'setItem' | 'removeItem'>) {
    try {
      const { best } = JSON.parse(store.getItem(KEPT) ?? '{}');
      if (SKINS[best]) this.worn = best;
    } catch {
      // Unreadable: the count earns them again.
    }
  }

  /** With this many taps: a skin just earned, which the trout puts on, or null. */
  reach(count: number): number | null {
    const best = SKINS.findLastIndex(({ at }) => at <= count);
    if (best <= this.worn) return null;
    this.worn = best;
    this.store.setItem(KEPT, JSON.stringify({ best }));
    return best;
  }

  forget() {
    this.worn = 0;
    this.store.removeItem(KEPT);
  }
}
