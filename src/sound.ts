// Every sound is made on the spot: a soft squeeze and a little pocket of air escaping.
import { device, QUIET } from './device';
import { TUNES, type Tune } from './tune';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/** What some skins (their place in SKINS) add to a slap: tones from … to … Hz, how loud, how long, and how late. */
const VOICES: Record<number, [from: number, to: number, loud: number, fade: number, late: number, kind?: OscillatorType][]> = {
  3: [[285, 420, 0.13, 0.12, 0.014, 'triangle']],
  4: [[830, 970, 0.065, 0.28, 0.02]],
  5: [[1100, 1180, 0.071, 0.23, 0], [2240, 2360, 0.025, 0.16, 0]],
  6: [[240, 485, 0.14, 0.135, 0.012, 'triangle']],
  7: [[1568, 1575, 0.038, 0.25, 0.03], [2349, 2360, 0.027, 0.26, 0.09], [3136, 3150, 0.018, 0.2, 0.15]],
  8: [[1760, 1758, 0.055, 0.13, 0.012], [2637, 2634, 0.035, 0.22, 0.06]],
  9: [[784, 786, 0.055, 0.2, 0.02], [988, 990, 0.055, 0.2, 0.06], [1175, 1177, 0.045, 0.22, 0.1]],
};
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Sound {
  quiet: boolean;
  /** The skin the trout wears. */
  skin = 0;
  private context: AudioContext | null = null;
  private out!: AudioNode;
  private noise!: AudioBuffer;
  private tune: Tune = 'barber';
  private note = 0;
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

  private hiss(at: number, type: BiquadFilterType, from: number, to: number, q: number, loud: number, fade: number, rise = 0.0015) {
    const c = this.context!;
    const source = new AudioBufferSourceNode(c, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(c, { type, frequency: from, Q: q });
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + fade);
    const gain = new GainNode(c, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + rise);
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

  /** The belly gives a rounder sound, the snout and tail a brighter one. */
  slap(s: number, h: number) {
    if (!this.ready) return;
    const c = this.context!;
    const t = c.currentTime;
    // Asleep, one tap may wait; more would all burst out together.
    if (c.state !== 'running' && this.last === t) return;
    this.streak = t - this.last < 0.45 ? this.streak + 1 : 0;
    this.last = t;
    const off = between(0.9, 1.12);
    const head = Math.exp(-(((s - 0.05) / 0.13) ** 2));
    const tail = Math.exp(-(((s - 1.02) / 0.16) ** 2));
    const f = (390 + 70 * head + 105 * tail - 37 * h) * off;
    // A flurry gets a little higher and quieter, then settles there.
    const run = Math.min(1, this.streak / 10);
    const level = 1 - 0.4 * run;
    const bubble = f * (1 + 0.24 * run);
    const release = t + between(0.026, 0.045);
    // Let the wet skin give first. The bubble follows in the range small speakers can play.
    this.hiss(t, 'bandpass', f * 3.7, 510, 1.8, 1.05 * level, 0.085, 0.009);
    this.hiss(t + 0.017, 'lowpass', 1150 * off, 450, 1, 0.72 * level, 0.09, 0.012);
    this.hiss(release, 'bandpass', 680 * off, 2400, 4, 1.1 * level, 0.1, 0.019);
    this.tone(t, f * 1.26, f * 0.74, 0.245 * level, 0.083, 0.01);
    this.tone(release, bubble * 0.8, bubble * 2.55, 0.31 * level, 0.105, 0.014);
    if (Math.random() < 0.6 - 0.3 * run) this.tone(release + between(0.025, 0.058), bubble * 1.45, bubble * 3.45, 0.105 * level, 0.07, 0.009);
    for (const [from, to, loud, fade, late, kind] of VOICES[this.skin] ?? []) this.tone(t + late, from * off, to * off, loud * level, fade, 0.011, kind);
    if (this.skin === 6) this.hiss(t + 0.035, 'bandpass', 2400, 4100, 1.8, 0.18 * level, 0.12, 0.014);
  }

  /** The music of a place, from the top. */
  play(tune: Tune) {
    if (this.tune === tune) return;
    this.tune = tune;
    this.note = 0;
  }
  /** The next note, plucked. Somebody who slaps in time is playing the tune. */
  pluck() {
    const c = this.context;
    if (!this.ready || c!.state !== 'running') return;
    const notes = TUNES[this.tune];
    const f = 440 * 2 ** ((notes[this.note++ % notes.length]! - 69) / 12);
    const t = c!.currentTime + 0.012;
    this.tone(t, f, f, 0.2, 0.34, 0.006, 'triangle');
    this.tone(t, f * 2, f * 2, 0.07, 0.2, 0.004, 'square');
    this.tone(t, f / 2, f / 2, 0.13, 0.24, 0.006, 'triangle');
  }

  /** A solid letter lands. */
  clack(size: number, speed: number) {
    if (!this.ready || Math.random() > 0.3 + size * 0.4) return;
    const t = this.context!.currentTime;
    const f = between(150, 260) / Math.max(0.5, size);
    const loud = Math.min(0.2, 0.012 * speed * (0.5 + size * 0.5));
    this.tone(t, f * 1.5, f, loud, 0.06, 0.002, 'triangle');
    this.hiss(t, 'bandpass', f * 9, f * 4, 1.4, loud, 0.035);
  }

  /** What ends each place: a bell, steam, a stamp, a ball, washing, a curtain, a tap. */
  blow(place: number) {
    if (!this.ready) return;
    const t = this.context!.currentTime;
    this.tone(t, 130, 38, 0.8, 0.5);
    this.hiss(t, 'lowpass', 2600, 200, 0.6, 1.6, 0.3);
    if (place === 0) this.bell();
    else if (place === 1) this.hiss(t, 'bandpass', 2200, 6400, 0.8, 1.5, 1.3, 0.05);
    else if (place === 3) this.tone(t, 90, 420, 0.5, 0.35, 0.01, 'triangle');
    else if (place === 4) this.hiss(t + 0.1, 'bandpass', 900, 300, 0.7, 1.4, 0.6, 0.08);
    else if (place === 5) for (let i = 0; i < 22; i++) this.hiss(t + 0.3 + Math.random() * 1.2, 'bandpass', between(900, 1900), 800, 1.6, 0.5, 0.05);
  }

  /** Something wooden drops on a wet head. */
  tonk() {
    if (!this.ready) return;
    const t = this.context!.currentTime;
    this.tone(t, 610, 520, 0.5, 0.16, 0.002, 'triangle');
    this.tone(t, 1480, 1390, 0.2, 0.3);
  }

  /** The toad, who has nothing to add. */
  croak() {
    if (!this.ready) return;
    const t = this.context!.currentTime;
    for (let i = 0; i < 6; i++) this.tone(t + i * 0.034, 118 - i * 4, 86, 0.3, 0.032, 0.004, 'square');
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

  /** One big bell, with the upper partials dying away first. */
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
