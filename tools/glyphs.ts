// Cuts the poster letters: outlines for the solid ones (src/world/glyphs.json), a small web font for what is painted on
// plaques (public/ultra.woff2).   npm install && npm run glyphs
import { readFileSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import subset from 'subset-font';

const root = new URL('..', import.meta.url).pathname;
const file = readFileSync(`${root}tools/ultra.ttf`);
const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const SOLID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÈÉÌÒÙ0123456789.,:;!?’-«»()&%+/';
const scale = 1000 / font.unitsPerEm;
const n = (x: number) => Math.round(x * scale);
const glyphs: Record<string, [advance: number, path: string]> = {};
for (const c of SOLID) {
  const glyph = font.charToGlyph(c);
  if (!glyph.index) throw new Error(`no ${c}`);
  glyphs[c] = [
    n(glyph.advanceWidth!),
    glyph.path.commands
      .map((p) => (p.type === 'Z' ? 'Z' : p.type === 'Q' ? `Q${n(p.x1)},${n(p.y1)},${n(p.x)},${n(p.y)}` : p.type === 'C' ? `C${n(p.x1)},${n(p.y1)},${n(p.x2)},${n(p.y2)},${n(p.x)},${n(p.y)}` : `${p.type}${n(p.x)},${n(p.y)}`))
      .join(' '),
  ];
}
writeFileSync(`${root}src/world/glyphs.json`, JSON.stringify(glyphs));
const latin = Array.from({ length: 0x17f - 0x20 }, (_, i) => String.fromCodePoint(i + 0x20)).join('') + '’‘“”…–—';
const woff = await subset(file, latin, { targetFormat: 'woff2' });
writeFileSync(`${root}public/ultra.woff2`, woff);
console.log(Object.keys(glyphs).length, 'letters,', woff.length, 'bytes of font');
