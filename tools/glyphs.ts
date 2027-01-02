// Cuts the letters: outlines for the solid ones (src/world/glyphs.json), a small web font for what is carved on stones
// (public/grenze.woff2).   npm install && npm run glyphs
import { readFileSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import subset from 'subset-font';

const root = new URL('..', import.meta.url).pathname;
const latin = Array.from({ length: 0x17f - 0x20 }, (_, i) => String.fromCodePoint(i + 0x20)).join('') + '’‘“”…–—«»';
// One weight of it, and figures that all stand on the line.
const how = { variationAxes: { wght: 640 } };
const file = readFileSync(`${root}tools/GrenzeGotisch.ttf`);
const one = await subset(file, latin, { ...how, targetFormat: 'truetype' });
const font = opentype.parse(one.buffer.slice(one.byteOffset, one.byteOffset + one.byteLength));
const SOLID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzàèéìíòóùúÀÈÉÌÒÙ0123456789.,:;!?’-«»“”()';
const scale = 1000 / font.unitsPerEm;
const n = (x: number) => Math.round(x * scale);
const lining = new Map(font.substitution.getSingle('lnum', 'latn').map(({ sub, by }: { sub: number; by: number }) => [sub, by]));
const glyphs: Record<string, [advance: number, path: string]> = {};
for (const c of SOLID) {
  const plain = font.charToGlyph(c);
  if (!plain.index) throw new Error(`no ${c}`);
  const glyph = font.glyphs.get(lining.get(plain.index) ?? plain.index);
  glyphs[c] = [
    n(glyph.advanceWidth!),
    glyph.path.commands
      .map((p) => (p.type === 'Z' ? 'Z' : p.type === 'Q' ? `Q${n(p.x1)},${n(p.y1)},${n(p.x)},${n(p.y)}` : p.type === 'C' ? `C${n(p.x1)},${n(p.y1)},${n(p.x2)},${n(p.y2)},${n(p.x)},${n(p.y)}` : `${p.type}${n(p.x)},${n(p.y)}`))
      .join(' '),
  ];
}
writeFileSync(`${root}src/world/glyphs.json`, JSON.stringify(glyphs));
const woff = await subset(file, latin, { ...how, targetFormat: 'woff2' });
writeFileSync(`${root}public/grenze.woff2`, woff);
console.log(Object.keys(glyphs).length, 'letters,', lining.size, 'lining figures,', woff.length, 'bytes of font');
