// The small print, and the way to be forgotten.
import { Count } from './count';
import { device } from './device';
import { Wardrobe } from './skins';
import { english, say, Tale } from './story';

document.documentElement.lang = english ? 'en' : 'it';
for (const text of document.querySelectorAll('main')) text.hidden = text.lang !== document.documentElement.lang;
if (english) document.title = 'The small print · Tap the Trout';
document.getElementById('back')!.textContent = say('Torna dalla trota', 'Back to the trout');

const forget = document.getElementById('forget') as HTMLButtonElement;
forget.textContent = say('Dimenticatemi', 'Forget me');
const count = new Count(import.meta.env.VITE_COUNT ?? 'https://trout-count.gabriele-armento.workers.dev', device);
let sure = false;
forget.addEventListener('click', async () => {
  if (!sure) {
    sure = true;
    forget.textContent = say('Davvero? Si torna a zero.', 'Really? Back to zero.');
    return;
  }
  forget.disabled = true;
  forget.textContent = say('Un attimo', 'One moment');
  const done = await count.forget();
  if (done) {
    new Wardrobe(device).forget();
    new Tale(device).forget();
    // What earlier editions kept.
    device.removeItem('lake');
    device.removeItem('viaggio');
  }
  sure = false;
  forget.disabled = done;
  forget.textContent = done ? say('Chi è lei?', 'Who are you?') : say('Non ha funzionato. Riprovi.', 'It did not work. Try again.');
});
