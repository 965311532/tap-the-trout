// What is said on the way, by whom, and when. Italian is the original. English follows it at a distance.
//   t the trout · p an old man watching · l whoever works in the place
export type Voice = 't' | 'p' | 'l';
export type Line = readonly [who: Voice, it: string, en: string];

const abroad = () => {
  const asked = new URLSearchParams(location.search);
  if (asked.has('it')) return false;
  if (asked.has('en')) return true;
  const speaks = navigator.languages.some((l) => l.toLowerCase().startsWith('it'));
  return !speaks && !/^Europe\/(Rome|Vatican|San_Marino)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);
};
/** Whoever reads Italian, or is in Italy, gets Italian. */
export const english = typeof location !== 'undefined' && abroad();
export const say = (it: string, en: string) => (english ? en : it);
export const figure = (n: number) => n.toLocaleString(english ? 'en' : 'de');

/** {n}: the number of this trout. */
export const LINES: readonly (readonly Line[])[] = [
  [
    ['t', 'Scusi?', 'Excuse me?'],
    ['t', 'Ci conosciamo?', 'Have we met?'],
    ['p', 'La sta toccando male.', 'You’re doing it wrong.'],
    ['t', 'Vengo da molto lontano. Più di Bergamo.', 'I come from very far away. Past Bergamo.'],
    ['l', 'Trota in divieto di sosta.', 'You can’t park a trout here.'],
    ['t', 'Volevo solo un caffè.', 'I only wanted a coffee.'],
    ['p', 'Ai miei tempi si bussava.', 'In my day we knocked.'],
    ['l', 'Circolare! Anche il pesce!', 'Move along! The fish too!'],
  ],
  [
    ['t', 'Un caffè. Paga il dito.', 'One coffee. The finger’s paying.'],
    ['l', 'Prima lo scontrino.', 'Receipt first.'],
    ['t', 'Sono una trota. Non ho tasche.', 'I’m a trout. I have no pockets.'],
    ['p', 'Pago io.', 'I’ll get this.'],
    ['p', 'Non se ne parla. Pago io.', 'Out of the question. I’ll get this.'],
    ['p', 'Mi offendo.', 'Now I’m offended.'],
    ['l', 'Non ha pagato nessuno.', 'Nobody has paid.'],
    ['t', 'Macchiato. Ma non da me.', 'With a dash of milk. Not of me.'],
    ['l', 'Sta uscendo!', 'It’s coming up!'],
  ],
  [
    ['t', 'Buongiorno. Vorrei tornare sul mio pianeta.', 'Good morning. I’d like to go back to my planet.'],
    ['l', 'Le serve il modulo.', 'You need the form.'],
    ['t', 'Quale modulo?', 'Which form?'],
    ['l', 'Quello per chiedere il modulo.', 'The one to request the form.'],
    ['l', 'Serviamo il numero 4.', 'Now serving number 4.'],
    ['t', 'Io ho il {n}.', 'I have {n}.'],
    ['l', 'Firmi qui.', 'Sign here.'],
    ['t', 'Ho le pinne.', 'I have fins.'],
    ['l', 'Allora due firme.', 'Two signatures, then.'],
    ['l', 'Cittadinanza?', 'Citizenship?'],
    ['t', 'Acqua dolce.', 'Fresh water.'],
    ['p', 'C’ero prima io. Dal 1987.', 'I was first. Since 1987.'],
    ['l', 'Manca la marca da bollo.', 'The revenue stamp is missing.'],
    ['t', 'La lecco io.', 'I’ll lick it.'],
    ['l', 'Torni domani.', 'Come back tomorrow.'],
    ['t', 'È già domani.', 'It is tomorrow.'],
    ['l', 'Allora torni ieri.', 'Then come back yesterday.'],
  ],
  [
    ['t', 'Respinta. Vado al mare.', 'Rejected. I’m going to the beach.'],
    ['l', 'Prima fila solo dal 1974.', 'Front row: members since 1974.'],
    ['t', 'Faccio il bagno.', 'I’ll just go for a swim.'],
    ['l', 'Ha mangiato?', 'Have you eaten?'],
    ['t', 'Un moscerino.', 'One gnat.'],
    ['l', 'Tre ore.', 'Then you wait three hours.'],
    ['t', 'Ma sono una trota.', 'But I’m a trout.'],
    ['l', 'Due e mezza.', 'Two and a half.'],
    ['p', 'Scusi, è fresca?', 'Excuse me, is it fresh?'],
    ['t', 'Fresco sarà lei.', 'You’re no spring chicken.'],
    ['p', 'L’acqua una volta era più bagnata.', 'Water used to be wetter.'],
    ['t', 'La crema. Lì. No, quello è un occhio.', 'Sunscreen. There. No, that’s an eye.'],
    ['l', 'Vietato giocare a pallone.', 'No ball games.'],
    ['t', 'Ho la sabbia nelle branchie.', 'There’s sand in my gills.'],
    ['l', 'E quel pallone di chi è?', 'So whose ball is that?'],
  ],
  [
    ['l', 'Chi ha lasciato una trota nell’androne?', 'Who left a trout in the hallway?'],
    ['t', 'Sono in affitto.', 'I’m renting.'],
    ['l', 'Punto primo: la trota.', 'Item one: the trout.'],
    ['l', 'Punto secondo: l’umidità.', 'Item two: the damp.'],
    ['t', 'Sono sempre io.', 'Also me.'],
    ['p', 'Io sento dei tonfi. Dalle due alle quattro.', 'I hear thuds. From two to four.'],
    ['t', 'È il dito. Io sono la parte lesa.', 'That’s the finger. I’m the injured party.'],
    ['l', 'Dalle due alle quattro si tappa piano.', 'Quiet tapping between two and four.'],
    ['t', 'Qualcuno frigge. Non mi piace il tono.', 'Somebody’s frying. I don’t like the tone.'],
    ['l', 'Votiamo.', 'Let’s vote.'],
    ['l', 'Favorevoli?', 'In favour?'],
    ['l', 'Contrari?', 'Against?'],
    ['t', 'Non mi schiero. Ho clienti sulle due rive.', 'I don’t take sides. I have clients on both banks.'],
    ['l', 'Si rinvia.', 'Adjourned.'],
    ['p', 'L’ascensore l’ha rotto lei.', 'She broke the lift.'],
    ['l', 'Varie ed eventuali.', 'Any other business.'],
    ['t', 'L’eventuale sono io.', 'The other business is me.'],
    ['l', 'Terzo piano! Le mutande!', 'Third floor! Your pants!'],
  ],
  [
    ['l', 'E ora, in gara, una trota.', 'And now, competing tonight, a trout.'],
    ['t', 'Dal vivo. Senza rete, per favore.', 'Live. No safety net. No net at all, please.'],
    ['l', 'Dirige l’orchestra un merluzzo.', 'The orchestra is conducted by a cod.'],
    ['l', 'Di chi è l’abito?', 'Who are you wearing?'],
    ['t', 'Mio. Sono squame.', 'Me. They’re scales.'],
    ['t', 'Canto un pezzo sull’acqua. Dura nove minuti.', 'It’s a song about water. It lasts nine minutes.'],
    ['p', 'Ha già vinto quell’altro.', 'The other one’s already won.'],
    ['l', 'Linea alla pubblicità.', 'We’ll be right back.'],
    ['t', 'Sono le due di notte.', 'It’s two in the morning.'],
    ['l', 'Siamo appena a metà.', 'We’re barely halfway.'],
    ['t', 'Saluto mia madre. È una trota.', 'Hello to my mother. She’s a trout.'],
    ['l', 'Premio della critica!', 'The critics’ prize!'],
    ['t', 'Cioè niente.', 'So, nothing.'],
    ['l', 'Sipario!', 'Curtain!'],
  ],
  [
    ['t', 'Ecco. Casa mia.', 'Here we are. Home.'],
    ['l', 'Sei sciupata.', 'You look terrible.'],
    ['t', 'Mamma.', 'Mother.'],
    ['l', 'E questo dito chi è?', 'And who’s this finger?'],
    ['t', 'Un amico.', 'A friend.'],
    ['l', 'Che lavoro fa?', 'What does it do for a living?'],
    ['t', 'Tocca trote.', 'It taps trout.'],
    ['l', 'Poverino.', 'Poor thing.'],
    ['t', 'Qui le dita crescono nei campi.', 'Here, fingers grow in the fields.'],
    ['l', 'Quest’anno poche.', 'Bad harvest this year.'],
    ['t', 'Da noi si fa al contrario. Siete voi quelli da toccare.', 'We do it the other way round. You’re the ones who get tapped.'],
    ['l', 'Resti a cena?', 'Staying for dinner?'],
    ['l', 'C’è il dito al forno.', 'There’s roast finger.'],
    ['t', 'Non posso. Ho lasciato la piazza in doppia fila.', 'I can’t. I left the square double-parked.'],
  ],
];

/** Between one thing and the next. */
export const REMARKS: readonly Line[] = [
  ['t', 'Porca trota.', 'Porca trota.'],
  ['t', 'Più a destra. No, l’altra destra.', 'Right a bit. No, the other right.'],
  ['t', 'Mio cugino è un sushi. Non ne parliamo.', 'My cousin is a sushi. We don’t talk about it.'],
  ['t', 'Il salmone risale e lo dice a tutti.', 'Salmon swim upstream and never shut up about it.'],
  ['t', 'Al telefono dico che sono un branzino.', 'On the phone I say I’m a sea bass.'],
  ['t', 'Con le mandorle ci vada lei.', 'You go with almonds.'],
  ['p', 'Io l’avrei toccata prima.', 'I’d have tapped her sooner.'],
  ['t', 'Non sono offesa. Sono umida.', 'I’m not upset. I’m wet.'],
  ['t', 'Ho un piano. Il cavallo di Trota.', 'I have a plan. The Trojan trout.'],
  ['t', 'Diamoci del tu. Anzi, no.', 'Call me by my first name. Actually, don’t.'],
  ['p', 'Qui ci va una rotonda.', 'What this needs is a roundabout.'],
  ['t', 'Un’altra sberla e chiamo il lago.', 'One more slap and I’m calling the lake.'],
  ['t', 'Lei non ha un lavoro?', 'Don’t you have a job?'],
  ['t', 'Le farfalle si posano. Lei no.', 'Butterflies land. You don’t.'],
  ['t', 'Questa l’ha sentita anche mia madre.', 'My mother felt that one.'],
  ['p', 'Si tocca solo la trota?', 'Is it just the trout?'],
  ['t', 'Oggi non firmo autografi. Oggi sguscio.', 'No autographs today. Today I slither.'],
  ['t', 'Non tocchi la pinna. È di marca.', 'Mind the fin. It’s designer.'],
  ['t', 'Conti lei. Io mi sono persa.', 'You count. I’ve lost track.'],
  ['p', 'È il dito che è storto.', 'It’s the finger that’s crooked.'],
  ['t', 'La padella? Mai sentita nominare.', 'Frying pan? Never heard of it.'],
  ['t', 'Ancora uno e smetto. Lo dicevo anch’io.', 'Just one more. I used to say that too.'],
];

/** Said once, when the way has come this far: what there is to do besides tapping. */
export const HINTS: Record<number, Line> = {
  64: ['t', 'La classifica? Tocchi il numero.', 'The rankings? Tap the number.'],
  110: ['t', 'Mi prenda e mi lanci. Tanto torno.', 'Pick me up and throw me. I always come back.'],
};

/** One a day, the same for everybody. */
export const PEARLS: readonly (readonly [it: string, en: string])[] = [
  ['Chi dorme non piglia pesci. Dormite.', 'The early bird catches the worm. Good. Keep it busy.'],
  ['Il mattino ha l’oro in bocca. Io l’amo.', 'Every cloud has a silver lining. Every worm has a hook.'],
  ['Tutti mi vogliono bene. Infarinata.', 'Everybody loves me. In breadcrumbs.'],
  ['Acqua passata. L’ho vista.', 'Water under the bridge. I saw it.'],
  ['Chi va piano va sano. Chi va in padella no.', 'Slow and steady wins the race. Stay out of the pan.'],
  ['L’ospite è come il pesce. Io sono qui da una vita.', 'Guests, like fish, smell after three days. I’ve been here for years.'],
  ['Santi, poeti, navigatori. Io li guardo da sotto.', 'Saints, poets, sailors. I see them from below.'],
  ['Non tutte le ciambelle escono col bagnino.', 'Not every lifebelt comes with a lifeguard.'],
  ['Sono nata sotto il segno dei Pesci. Che fantasia.', 'I’m a Pisces. How original.'],
  ['Chi non risica non risotta.', 'No risk, no risotto.'],
  ['«Ti amo» è una parola grossa. Ha la punta.', '“Hooked on you” is not a compliment.'],
  ['L’acqua cheta rovina i ponti. Ho un alibi.', 'Still waters run deep. I have an alibi.'],
  ['Mi sento un pesce fuor d’acqua. Infatti.', 'I feel like a fish out of water. Well, yes.'],
  ['Se son rose fioriranno. Se son trote, scivolano.', 'If it’s a rose, it will bloom. If it’s a trout, it will slip.'],
  ['In bocca al luccio.', 'Break a fin.'],
  ['Una mosca col filo non è una mosca.', 'A fly with a string attached is not a fly.'],
  ['Ho fatto un bagno di folla. Meglio l’altro.', 'I went crowd surfing. I prefer the other kind.'],
];

export const TOAD: readonly (readonly [it: string, en: string])[] = [
  ['Io non conto.', 'I don’t count.'],
  ['Le ho detto che non conto.', 'I told you. I don’t count.'],
  ['Un bacio e divento ragioniere.', 'One kiss and I turn into an accountant.'],
  ['Non sono una rana. È un altro sindacato.', 'I’m not a frog. Different union.'],
  ['Questa non va a verbale.', 'That one’s off the record.'],
  ['Ho fatto il DAMS.', 'I went to drama school.'],
  ['Gra.', 'Ribbit.'],
];

/** The noise a slap makes, now and then. */
export const NOISES = ['CIAF', 'SCIAF', 'PACIÀ', 'SPLAT', 'TÀC', 'PLOF', 'SBAM', 'CIACK'];

// ---- The way ---------------------------------------------------------------------------------------------------------
/** Slaps it takes to get to each place, and to come round to the first again. After that each takes LAP. */
export const WAY = [0, 50, 140, 320, 700, 1500, 2500, 4000] as const;
const LAP = 1000;
const ROUND = WAY.length - 1;

/** Where somebody is after this many slaps. */
export function whereabouts(taps: number) {
  const end = WAY[ROUND]!;
  if (taps < end) {
    const place = WAY.findLastIndex((at) => at <= taps);
    return { place, round: 0, from: WAY[place]!, to: WAY[place + 1]! };
  }
  const beyond = Math.floor((taps - end) / LAP);
  return { place: beyond % ROUND, round: 1 + Math.floor(beyond / ROUND), from: end + beyond * LAP, to: end + (beyond + 1) * LAP };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEPT = 'viaggio';

/** How far this trout has been slapped. The server’s count is another matter: whoever had thousands of taps before there
 *  was a way starts from the piazza like everybody else. */
export class Journey {
  taps = 0;
  /** Day of the last hat. */
  day = -1;
  constructor(private readonly store: Store) {
    try {
      const { taps, day } = JSON.parse(store.getItem(KEPT) ?? '{}');
      if (Number.isInteger(taps) && taps >= 0) this.taps = taps;
      if (Number.isInteger(day)) this.day = day;
    } catch {
      // Back to the piazza.
    }
  }
  go(taps = 1) {
    this.taps += taps;
    this.save();
  }
  /** True the first time on this day. */
  visit(day: number) {
    if (this.day === day) return false;
    this.day = day;
    this.save();
    return true;
  }
  private save() {
    try {
      this.store.setItem(KEPT, JSON.stringify({ taps: this.taps, day: this.day }));
    } catch {
      // No room: it lasts as long as the page.
    }
  }
  forget() {
    this.taps = 0;
    this.day = -1;
    this.store.removeItem(KEPT);
  }
}

/** Decides who speaks next. One at a time, and never before the last has been read. */
export class Script {
  private place = -1;
  private line = 0;
  private remark = Math.floor(Math.random() * REMARKS.length);
  private since = 0;
  /** Begins a place, `part` of the way through it. */
  enter(place: number, part = 0) {
    if (this.place === place) return;
    this.place = place;
    this.line = Math.floor(part * LINES[place]!.length);
    this.since = 99;
  }
  /** One more slap, `part` of the way through the place. `quiet`: seconds since somebody last finished speaking. */
  next(part: number, length: number, quiet: number, taps: number): Line | null {
    this.since++;
    if (quiet < 0) return null;
    const hint = HINTS[taps] ?? HINTS[taps - 1] ?? HINTS[taps - 2];
    if (hint && this.since > 2) return this.out(hint);
    const lines = LINES[this.place]!;
    // In a short place they talk over each other; in a long one they leave room.
    const due = this.line / lines.length;
    if (this.line < lines.length && part >= Math.min(due, 0.97) && this.since >= 4) return this.out(lines[this.line++]!);
    if (length > 300 && this.since > 26 && quiet > 1.5) return this.out(REMARKS[this.remark++ % REMARKS.length]!);
    return null;
  }
  private out(line: Line) {
    this.since = 0;
    return line;
  }
}

export const DAY = 86_400_000;
export const today = (now: number) => Math.floor(now / DAY);
