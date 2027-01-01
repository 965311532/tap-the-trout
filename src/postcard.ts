// A postcard of where she is now, to send to somebody.
import { say } from './story';

const PLACES: [string, string][] = [
  ['dalla piazza', 'from the square'],
  ['dal bar', 'from the bar'],
  ['dall’ufficio', 'from the office'],
  ['dal mare', 'from the seaside'],
  ['dal condominio', 'from the flats'],
  ['dal festival', 'from the festival'],
  ['da casa mia', 'from my planet'],
];

/** Hands it to the phone’s own sheet; where there is none, saves it. Says which. */
export async function send(picture: HTMLCanvasElement, place: number): Promise<'sent' | 'saved' | 'no'> {
  await document.fonts.load('80px Ultra');
  const card = document.createElement('canvas');
  const [w, h] = [1080, 1350];
  [card.width, card.height] = [w, h];
  const pen = card.getContext('2d')!;
  pen.fillStyle = '#fffaf0';
  pen.fillRect(0, 0, w, h);
  const edge = 44;
  const [iw, ih] = [w - edge * 2, h - edge * 2];
  const k = Math.max(iw / picture.width, ih / picture.height);
  pen.save();
  pen.beginPath();
  pen.rect(edge, edge, iw, ih);
  pen.clip();
  pen.drawImage(picture, edge + (iw - picture.width * k) / 2, edge + (ih - picture.height * k) * 0.62, picture.width * k, picture.height * k);
  pen.restore();
  pen.textAlign = 'center';
  const write = (text: string, size: number, y: number, ink: string) => {
    pen.font = `${size}px Ultra, serif`;
    const fit = Math.min(1, (iw * 0.92) / pen.measureText(text).width);
    pen.font = `${size * fit}px Ultra, serif`;
    pen.lineJoin = 'round';
    pen.lineWidth = size * 0.2;
    pen.strokeStyle = '#fffaf0';
    pen.strokeText(text, w / 2, y);
    pen.fillStyle = ink;
    pen.fillText(text, w / 2, y);
  };
  write(say('Saluti', 'Greetings'), 150, h - 250, '#d2231a');
  write(say(...PLACES[place]!), 84, h - 145, '#1a1030');
  write('tapthetrout.com', 40, h - 78, '#1a1030');
  const blob = await new Promise<Blob | null>((done) => card.toBlob(done, 'image/jpeg', 0.9));
  if (!blob) return 'no';
  const file = new File([blob], 'trota.jpg', { type: 'image/jpeg' });
  const text = say('Tocca la trota.', 'Tap the trout.');
  const what = { files: [file], text: `${text} https://www.tapthetrout.com/` };
  if (navigator.canShare?.(what)) {
    try {
      await navigator.share(what);
      return 'sent';
    } catch (e) {
      // Thought better of it.
      if ((e as Error).name === 'AbortError') return 'no';
    }
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'trota.jpg' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return 'saved';
}
