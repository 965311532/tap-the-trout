// What tapping earns: skins for the trout. How each looks is in trout/dress.ts, which comes after the trout itself.
import type { device } from './device';

export type Skin = {
  /** Taps it takes. */
  at: number;
  /** Said when it is earned. */
  line: readonly [it: string, en: string];
  /** Colour of the water that flies off it, and how much of it. */
  drops: [string, number];
  /** Makes the still picture, shown until the trout is there, look roughly like it. */
  still: string;
};
export const PRO = 1_000_000;
export const SKINS: Skin[] = [
  { at: 0, line: ['', ''], drops: ['#ffffff', 0], still: 'none' },
  { at: 25, line: ['Cambio d’abito. Era ora.', 'Costume change. About time.'], drops: ['#ff9db0', 0.55], still: 'sepia(1) hue-rotate(-55deg) saturate(2.4) brightness(0.95)' },
  { at: 100, line: ['Carpa? Carpa a chi?', 'Koi? Who are you calling koi?'], drops: ['#ffb27a', 0.45], still: 'sepia(0.7) hue-rotate(-22deg) saturate(2.6) brightness(1.15)' },
  { at: 250, line: ['Tigrata. Come il divano di mia zia.', 'Tiger print. Like my aunt’s sofa.'], drops: ['#ffa63d', 0.6], still: 'sepia(1) hue-rotate(-14deg) saturate(3.4)' },
  { at: 500, line: ['Spenga la luce. Faccio da sola.', 'Get the lights. I’ve got my own.'], drops: ['#22e6ff', 0.75], still: 'brightness(0.22) saturate(0.6) hue-rotate(150deg)' },
  { at: 1000, line: ['Cromata. E passo la revisione.', 'Chrome. And still road legal.'], drops: ['#dfe8ee', 0.8], still: 'grayscale(1) contrast(1.2)' },
  { at: 2500, line: ['Scotto. Chi ha lasciato il forno acceso?', 'I’m boiling. Who left the oven on?'], drops: ['#ff5a14', 0.95], still: 'brightness(0.28) sepia(1) hue-rotate(-40deg) saturate(3)' },
  { at: 5000, line: ['Oggi mi sento un po’ universo.', 'I’m feeling a bit cosmic today.'], drops: ['#b48cff', 0.85], still: 'brightness(0.3) sepia(1) hue-rotate(210deg) saturate(3)' },
  { at: 10_000, line: ['Oro. Non mi venda.', 'Gold. Don’t pawn me.'], drops: ['#ffc93a', 0.95], still: 'sepia(1) saturate(3.2) brightness(1.05)' },
  { at: 25_000, line: ['Tutti i colori. Così non mi schiero.', 'Every colour. That way I don’t take sides.'], drops: ['#ff8ae0', 0.6], still: 'saturate(3) hue-rotate(40deg)' },
  { at: 50_000, line: ['Ho un anello. Non è un fidanzamento.', 'I have a ring. We are not engaged.'], drops: ['#9dfbff', 0.9], still: 'grayscale(1) brightness(0.65) sepia(1) hue-rotate(135deg)' },
  { at: 100_000, line: ['Centomila. Chiami qualcuno.', 'A hundred thousand. Call somebody.'], drops: ['#00efba', 0.9], still: 'sepia(1) hue-rotate(115deg) saturate(3)' },
  { at: 250_000, line: ['Sono fiorita. Lei sta bene?', 'I’ve blossomed. Are you all right?'], drops: ['#ff4a99', 0.9], still: 'sepia(1) hue-rotate(-65deg) saturate(4)' },
  { at: 500_000, line: ['Mezzo milione. Io mi siederei.', 'Half a million. I’d sit down.'], drops: ['#c5adff', 0.95], still: 'sepia(1) hue-rotate(205deg) saturate(3)' },
  { at: PRO, line: ['Tappatore pro. Lo scriva sul curriculum.', 'Pro tapper. Put it on your CV.'], drops: ['#ffcf55', 1], still: 'sepia(1) saturate(5) brightness(1.3)' },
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

  /** Another of those it has: she changes when she is thrown. */
  another(): number | null {
    if (this.best < 1) return null;
    this.wear((this.worn + 1) % (this.best + 1));
    return this.worn;
  }

  forget() {
    this.best = this.worn = 0;
    this.store.removeItem(KEPT);
  }
}
