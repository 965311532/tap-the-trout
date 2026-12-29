// Where things are on the screen: how much of the world a window shows, and where the trout floats in it. The still picture
// in the page uses the same numbers, so the trout takes its place unseen.
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const DISTANCE = 17;
export const PITCH = 0.15;
/** Where the trout is when the page opens. */
export const HOME = -0.3;
/** The still picture, in units of the world: tools/still.ts draws this much around the trout's home. */
export const STILL = { wide: 7.6, high: 3.6 };

export function view(width: number, height: number) {
  const aspect = width / height;
  // On a phone the trout spans the screen; on a wide one it keeps some water around it.
  const across = Math.max(7.35 / clamp(1.28 - aspect * 0.5, 0.56, 0.95), 5.4 * aspect);
  const tall = across / aspect;
  const upright = tall > 9;
  const phone = width <= 560 && width < height;
  return {
    across,
    tall,
    /** Held in a hand: the trout floats below the middle, where the thumb is. */
    upright,
    /** The height the camera looks at. */
    aim: tall * (phone ? 0.125 : upright ? 0.085 : 0.025),
    // Keep the reflection in view when the browser toolbar leaves less water below the fish.
    water: phone ? -clamp(tall * 0.14, 1.55, 2.35) : upright ? -2.35 : -1.95,
    /** Where it swims to, from its lowest to its highest. */
    range: upright ? [-0.35, Math.min(1.9, tall * 0.12)] : [-0.35, Math.max(0.2, tall * 0.1)],
    /** Pixels to a unit, at the trout. */
    unit: width / across,
  };
}
export type View = ReturnType<typeof view>;

/** The middle of the trout's home on the screen, in CSS pixels. */
export function homeOnScreen(width: number, height: number) {
  const { aim, unit } = view(width, height);
  // Seen a little from above.
  const [up, away] = [-aim * Math.cos(PITCH), DISTANCE + aim * Math.sin(PITCH)];
  return { x: width / 2 + (HOME * unit * DISTANCE) / away, y: height / 2 - (up * unit * DISTANCE) / away, unit: (unit * DISTANCE) / away };
}
