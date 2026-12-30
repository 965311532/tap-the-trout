// The picture of the trout that is there from the first moment, until the trout itself is. It can be tapped too.
import { SKINS } from './skins';
import { homeOnScreen, STILL } from './view';

export function still(skin: number) {
  const box = document.getElementById('still')!;
  const image = box.querySelector('img')!;
  let pixels: Uint8ClampedArray | undefined;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.style.setProperty('--skin', SKINS[skin]!.still);
  /** On a phone held upright the style sheet has put it there already. */
  const place = () => {
    const { x, y, unit } = homeOnScreen(innerWidth, innerHeight);
    Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${STILL.wide * unit}px`, visibility: 'visible' });
  };
  place();
  const middle = () => homeOnScreen(innerWidth, innerHeight);
  return {
    place,
    middle,
    remove() {
      pixels = undefined;
      box.remove();
    },
    // The first image only. Its rectangle follows the squash animation, and the reflection never gets a vote.
    find(x: number, y: number) {
      const { left, top, width, height } = image.getBoundingClientRect();
      const u = (x - left) / width;
      const v = (y - top) / height;
      if (!(u >= 0 && u < 1 && v >= 0 && v < 1) || !image.complete || !image.naturalWidth) return null;
      const w = image.naturalWidth;
      const h = image.naturalHeight;
      if (!pixels) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        pixels = ctx.getImageData(0, 0, w, h).data;
      }
      const alpha = pixels[(Math.floor(v * h) * w + Math.floor(u * w)) * 4 + 3]!;
      return alpha < 128 ? null : { s: u, h: Math.max(-1, Math.min(1, (0.5 - v) * 4)) };
    },
    poke() {
      if (!calm) box.animate([{ scale: '1.05 0.88' }, { scale: '0.98 1.05', offset: 0.5 }, { scale: '1 1' }], { duration: 260, easing: 'ease-out' });
    },
  };
}
