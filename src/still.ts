// The picture of the trout that is there from the first moment, until the trout itself is. It can be tapped too.
import { SKINS } from './skins';
import { homeOnScreen, STILL } from './view';

export function still(skin: number) {
  const box = document.getElementById('still')!;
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
    remove: () => box.remove(),
    /** What a point touches, if that is the trout: near enough an ellipse. */
    find(x: number, y: number) {
      const { x: cx, y: cy, unit } = middle();
      const [dx, dy] = [(x - cx) / (3.7 * unit), (y - cy) / (1.25 * unit)];
      return dx * dx + dy * dy < 1 ? { s: Math.min(1.1, Math.max(0, (dx + 1) / 2)), h: Math.max(-1, Math.min(1, -dy)) } : null;
    },
    poke() {
      if (!calm) box.animate([{ scale: '1.05 0.88' }, { scale: '0.98 1.05', offset: 0.5 }, { scale: '1 1' }], { duration: 260, easing: 'ease-out' });
      return -1;
    },
  };
}
