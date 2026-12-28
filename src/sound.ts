// Every sound is made on the spot: a wet slap, a thud under it, and a bubble that climbs while you keep going.
import { device, QUIET } from './device';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/** What each skin (its place in SKINS) adds to a slap: tones from … to … Hz, how loud, how long, and how late. */
const VOICES: Record<number, [from: number, to: number, loud: number, fade: number, late: number, kind?: OscillatorType][]> = {
  3: [[130, 62, 0.16, 0.16, 0, 'sawtooth']],
  4: [[930, 905, 0.16, 0.6, 0.02]],
  5: [[1180, 1176, 0.13, 0.5, 0], [2790, 2780, 0.08, 0.32, 0], [4320, 4310, 0.04, 0.2, 0]],
  6: [[90, 44, 0.4, 0.2, 0, 'triangle']],
  7: [[1568, 1575, 0.05, 0.5, 0.03], [2349, 2360, 0.05, 0.55, 0.09], [3136, 3150, 0.035, 0.6, 0.15]],
  8: [[1760, 1758, 0.12, 0.16, 0], [2637, 2634, 0.12, 0.5, 0.07]],
  9: [[784, 786, 0.08, 0.3, 0.02], [988, 990, 0.08, 0.3, 0.06], [1175, 1177, 0.08, 0.35, 0.1]],
};
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Sound {
  quiet: boolean;
  /** The skin the trout wears. */
  skin = 0;
  private context: AudioContext | null = null;
  private out!: AudioNode;
  private noise!: AudioBuffer;
  private streak = 0;
  private last = -1;

  constructor() {
    this.quiet = device.getItem(QUIET) === '1';
    // Starting the sound takes a moment that the first tap should not have to pay for.
    if (!this.quiet) this.start();
  }

  toggle() {
    this.quiet = !this.quiet;
    device.setItem(QUIET, this.quiet ? '1' : '0');
    if (!this.quiet) this.wake();
    return this.quiet;
  }

  /**
   * Browsers only allow sound from a touch, and phones only once the finger lifts, so this runs at both ends of every
   * one. What was asked for before that waits in the sleeping context and is heard as soon as it wakes.
   */
  wake() {
    if (this.quiet) return;
    if (!this.context) this.start();
    // (Without a loudspeaker it does not wake.)
    if (this.context!.state !== 'running') this.context!.resume().catch(() => {});
  }

  private start() {
    const c = (this.context = new AudioContext({ latencyHint: 'interactive' }));
    const limit = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 6, attack: 0.002, release: 0.12 });
    const volume = new GainNode(c, { gain: 0.72 });
    limit.connect(volume).connect(c.destination);
    this.out = limit;
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  private get ready() {
    return !this.quiet && this.context?.state !== 'closed' && this.context !== null;
  }

  private hiss(at: number, type: BiquadFilterType, from: number, to: number, q: number, loud: number, fade: number) {
    const c = this.context!;
    const source = new AudioBufferSourceNode(c, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(c, { type, frequency: from, Q: q });
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + fade);
    const gain = new GainNode(c, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + fade);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + fade + 0.02);
  }

  private tone(at: number, from: number, to: number, loud: number, fade: number, rise = 0.002, type: OscillatorType = 'sine') {
    const c = this.context!;
    const o = new OscillatorNode(c, { type, frequency: from });
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + fade * 0.7);
    const gain = new GainNode(c, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + fade);
    o.connect(gain).connect(this.out);
    o.start(at);
    o.stop(at + fade + 0.02);
  }

  /** s: 0 the snout, 1 the tail; a head knocks, a belly thuds, a tail slaps. */
  slap(s: number, h: number) {
    if (!this.ready) return;
    const c = this.context!;
    const t = c.currentTime;
    // Asleep, one slap may wait; more would all burst out together.
    if (c.state !== 'running' && this.last === t) return;
    this.streak = t - this.last < 0.45 ? this.streak + 1 : 0;
    this.last = t;
    const off = between(0.9, 1.12);
    const head = Math.exp(-(((s - 0.05) / 0.13) ** 2));
    const tail = Math.exp(-(((s - 1.02) / 0.16) ** 2));
    // The smack, the flesh behind it, and a moment later the wet skin leaving the finger. Phones cannot play the thud,
    // so the knock an octave and more above it carries it there.
    this.hiss(t, 'bandpass', (2100 + 1200 * tail - 500 * head) * off, 900 * off, 0.55, 2.1 + 0.4 * tail, 0.05 + 0.02 * tail);
    this.hiss(t + 0.003, 'lowpass', 1300 * off, 300, 0.5, 1.5 * (1 - 0.5 * tail), 0.1);
    this.hiss(t + between(0.02, 0.034), 'bandpass', 560 * off, between(1300, 2300), 3.5, 1.5, 0.075);
    this.tone(t, (190 + 90 * head - 20 * h) * off, 58, 0.55 * (1 - 0.45 * tail), 0.13);
    this.tone(t, (760 + 380 * head - 90 * h) * off, 260, 0.5 - 0.2 * tail, 0.06, 0.001, 'triangle');
    for (const [from, to, loud, fade, late, kind] of VOICES[this.skin] ?? []) this.tone(t + late, from * off, to * off, loud, fade, 0.002, kind);
    if (this.skin === 6) this.hiss(t + 0.04, 'highpass', 5200, 7800, 0.6, 0.35, 0.3);
    // Water squeezed out: a rising blip, higher the longer the streak.
    const step = SCALE[Math.min(SCALE.length - 1, Math.floor(this.streak / 6))]!;
    const note = 440 * 2 ** (step / 12) * between(0.98, 1.02);
    this.tone(t + 0.028, note * 0.62, note * 1.55, 0.2, 0.085, 0.012);
    if (Math.random() < 0.4) this.tone(t + between(0.07, 0.13), note * 1.1, note * 2.1, 0.08, 0.05, 0.008);
  }

  /** The finger lets go after a squeeze. */
  pop() {
    if (this.ready) this.tone(this.context!.currentTime, 380, 1100, 0.24, 0.08, 0.006);
  }

  drop(size: number) {
    if (!this.ready || Math.random() > 0.35) return;
    const f = between(900, 1500) * (0.05 / Math.max(0.03, size));
    this.tone(this.context!.currentTime, f, f * 1.7, 0.018, 0.04, 0.004);
  }

  miss() {
    if (!this.ready) return;
    this.tone(this.context!.currentTime, 420, 900, 0.1, 0.09, 0.01);
  }

  splash(power: number) {
    if (!this.ready) return;
    const t = this.context!.currentTime;
    this.hiss(t, 'lowpass', 4200, 500, 0.4, 1.3 * power, 0.55);
    this.hiss(t + 0.03, 'bandpass', 1700, 700, 0.6, 1.1 * power, 0.85);
    this.tone(t, 120, 42, 0.6 * power, 0.28);
    this.tone(t, 420, 130, 0.35 * power, 0.12, 0.002, 'triangle');
    for (let i = 0; i < 7; i++) {
      const f = between(380, 1200);
      this.tone(t + between(0.12, 0.7), f, f * 1.8, 0.07, 0.07, 0.01);
    }
  }

  /** One submerged bell, with the upper partials dying away first. */
  bell() {
    if (!this.ready) return;
    const t = this.context!.currentTime + 0.1;
    this.tone(t, 251, 246, 0.32, 2.3, 0.018);
    this.tone(t, 506, 494, 0.15, 1.8);
    this.tone(t, 676, 667, 0.13, 1.5);
    this.tone(t, 1052, 1026, 0.07, 0.8);
  }

  /** A little run of bubbles; longer for bigger milestones. */
  cheer(notes: number) {
    if (!this.ready) return;
    const t = this.context!.currentTime + 0.05;
    for (let i = 0; i < notes; i++) {
      const f = 392 * 2 ** (SCALE[i % SCALE.length]! / 12);
      this.tone(t + i * 0.075, f, f * 1.01, 0.2, 0.32, 0.006, 'triangle');
      this.tone(t + i * 0.075, f * 2, f * 2.6, 0.06, 0.09, 0.01);
    }
  }
}
