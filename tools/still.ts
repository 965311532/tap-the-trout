// Takes the picture of the trout that the page shows while the trout itself is on its way.
//   npm install && npm run still     writes ../src/trout/still.webp; needs Chromium (npx playwright-core install chromium-headless-shell)
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url).pathname;
const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e));
await page.goto('http://localhost:5199/tools/still.html');
const picture = await page.waitForFunction(() => (window as unknown as { picture?: string }).picture, null, { timeout: 45_000 });
const png = Buffer.from((await picture.jsonValue())!.split(',')[1]!, 'base64');
const done = await sharp(png).webp({ quality: 72, alphaQuality: 70, effort: 6 }).toFile(`${root}src/trout/still.webp`);
console.log(`still ${done.width} × ${done.height}, ${done.size} bytes`);
await browser.close();
await server.close();
