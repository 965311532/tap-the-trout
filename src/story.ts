// The story, whole, in both languages, and who decides when the next line is said.
//
// The king has vanished. The only witness is a trout that fell from the sky. His chamberlain, a toad, has you question
// her by slaps, until it comes out that the king had invited her to dinner, that she was the dinner, and that she ate
// first. He is still in there, knocking.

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

/** The toad, the trout, the king, her mother. */
export type Who = 'toad' | 'trout' | 'king' | 'mother';
export const NAMES: Record<Who, readonly [it: string, en: string]> = {
  toad: ['Rospo', 'Toad'],
  trout: ['Trota', 'Trout'],
  king: ['Re', 'King'],
  mother: ['Madre', 'Mother'],
};
/** What happens as a line is said: a sound, something shown, somebody coming out. */
export type Cue = 'bell' | 'window' | 'knock' | 'letter' | 'lemon' | 'dark' | 'helmet' | 'code' | 'bottle' | 'fire' | 'rise' | 'out' | 'crown';

export interface Beat {
  /** Slaps it takes to hear it. */
  at: number;
  who?: Who;
  line?: readonly [it: string, en: string];
  cue?: Cue;
  /** Afterwards they go to this place. */
  to?: number;
  /** Only for whoever has not signed yet. */
  unsigned?: true;
}

const all: Beat[] = [];
const toad = (at: number, it: string, en: string, more: Partial<Beat> = {}) => void all.push({ at, who: 'toad', line: [it, en], ...more });
const trout = (at: number, it: string, en: string, more: Partial<Beat> = {}) => void all.push({ at, who: 'trout', line: [it, en], ...more });
const king = (at: number, it: string, en: string, more: Partial<Beat> = {}) => void all.push({ at, who: 'king', line: [it, en], ...more });
const go = (at: number, to: number, more: Partial<Beat> = {}) => void all.push({ at, to, ...more });

// ---- 0. Night. A lake with the tops of a castle sticking out of it ---------------------------------------------------
toad(-3, 'Stanotte è sparito il re.', 'The king vanished last night.');
toad(-2, 'L’unica testimone è questa trota.', 'The only witness is this trout.');
toad(-1, 'La interroghi. A sberle.', 'Question her. By slapping.');
trout(1, 'Ahi.', 'Ow.');
toad(6, 'Dov’è il re?', 'Where is the king?');
trout(13, 'Quale re?', 'What king?');
toad(19, 'Sotto il lago suona una campana.', 'A bell is ringing under the lake.', { cue: 'bell' });
// Her first two skins come as she lies. That is why they come.
trout(25, 'Sarà il vento.', 'Must be the wind.');
toad(33, 'Sott’acqua?', 'Underwater?');
trout(39, 'Vento bagnato.', 'Wet wind.');
toad(45, 'Lei cambia colore quando mente.', 'You change colour when you lie.');
trout(51, 'Mai successo.', 'Never happened.');
toad(57, 'Il castello è là sotto. Andiamo.', 'The castle is down there. Come.');
go(60, 1);

// ---- 1. The bell tower ---------------------------------------------------------------------------------------------
toad(66, 'Il campanile. È rimasta un po’ d’aria.', 'The bell tower. There is some air left.');
toad(82, 'Chi ha bussato?', 'Who knocked?', { cue: 'knock' });
trout(100, 'È la digestione.', 'That’s my digestion.');
toad(111, 'La digestione non bussa.', 'Digestion doesn’t knock.');
trout(122, 'La mia è educata.', 'Mine has manners.');
toad(134, 'Lei da dove viene?', 'Where are you from, madam?');
trout(146, 'Da un altro pianeta. Più umido.', 'Another planet. Damper.');
toad(158, 'Strano. Non ha cambiato colore.', 'Odd. You didn’t change colour.');
toad(170, 'E tutta quest’acqua?', 'And all this water?');
trout(181, 'Sono atterrata un po’ forte.', 'I landed rather hard.');
toad(193, 'Sul castello.', 'On the castle.');
trout(204, 'Era l’unico posto libero.', 'It was the only space free.');
toad(217, 'Una finestra accesa. La sala da pranzo.', 'A lit window. The dining hall.', { cue: 'window' });
toad(231, 'Il re cenava lì. Andiamo.', 'That is where the king was dining. Come.');
go(243, 2);

// ---- 2. The dining hall --------------------------------------------------------------------------------------------
toad(250, 'Quelli sono i colori del re.', 'Those are the king’s colours.');
trout(262, 'Me li ha prestati.', 'He lent them to me.');
toad(271, 'Quando?', 'When?');
trout(279, 'A cena.', 'Over dinner.');
toad(290, 'La tavola è apparecchiata per due.', 'The table is laid for two.');
toad(303, 'Ecco l’invito del re.', 'Here is the king’s invitation.', { cue: 'letter' });
toad(313, '«Stasera a cena. C’è la trota.»', '“Dinner tonight. There’s trout.”');
trout(326, 'Vede? Ero attesa.', 'See? I was expected.');
toad(338, 'Signora. Quello era il menù.', 'Madam. That was the menu.');
trout(351, 'L’ho capito dal limone.', 'The lemon gave it away.', { cue: 'lemon' });
toad(364, 'E lei che cosa ha fatto?', 'And what did you do?');
trout(377, 'Ho mangiato leggero.', 'I had something light.');
toad(390, 'Manca la forchetta del re.', 'The king’s fork is missing.');
trout(402, 'Non ho mani. Sono scagionata.', 'I have no hands. Case closed.');
toad(414, 'Manca anche il re.', 'The king is missing too.');
toad(428, 'Signora. Lei è accesa.', 'Madam. You are lit.', { cue: 'dark' });
trout(440, 'È la luna.', 'It’s the moon.');
toad(450, 'Da dentro.', 'From the inside.');
trout(461, 'Ho una bella luce interiore.', 'I have a lovely inner light.');
toad(474, 'Firmi il verbale. Tocchi il numero.', 'Sign the report. Touch the number.', { unsigned: true });
toad(488, 'Il re è scappato verso l’armeria.', 'The king ran for the armoury.');
trout(500, 'Correva forte, per la sua età.', 'Fast, too, for his age.');
toad(513, 'Lei come lo sa?', 'How would you know?');
trout(525, 'Intuito.', 'Intuition.');
go(538, 3);

// ---- 3. The armoury ------------------------------------------------------------------------------------------------
toad(548, 'L’armatura del re. Vuota.', 'The king’s armour. Empty.');
trout(564, 'È dimagrito.', 'He has lost weight.');
toad(582, 'C’è una squama nell’elmo.', 'There is a fish scale in the helmet.', { cue: 'helmet' });
trout(600, 'Ne perdo tante. È la stagione.', 'I shed. It’s the season.');
toad(620, 'Il re com’era, secondo lei?', 'What was the king like, would you say?');
trout(638, 'Tenero.', 'Tender.');
toad(654, 'Tenero?', 'Tender?');
trout(670, 'D’animo.', 'In spirit.');
toad(700, 'Le orme del re finiscono qui.', 'The king’s footprints end here.');
trout(720, 'Avrà preso il volo.', 'He must have taken off.');
toad(750, 'Con quella pancia?', 'With that belly?');
trout(772, 'Le pance non si commentano.', 'One doesn’t comment on bellies.');
toad(804, 'Anche la sua è cresciuta.', 'Yours has grown as well.');
trout(828, 'Ritenzione idrica.', 'Water retention.');
toad(960, 'Mi giro un attimo. Non tocchi niente.', 'I am turning my back. Touch nothing.');
toad(1000, 'Perché si è messa l’armatura?', 'Why are you wearing the armour?');
trout(1020, 'Ho paura delle sberle.', 'I’m afraid of slaps.');
toad(1050, 'Tre colpi lunghi, uno corto.', 'Three long knocks, one short.', { cue: 'code' });
toad(1070, 'È il codice segreto del re.', 'That is the king’s secret code.');
trout(1090, 'Che coincidenza.', 'What a coincidence.');
toad(1110, 'Vuol dire «aprite».', 'It means “open up”.');
toad(1136, 'Maestà? Dov’è?', 'Your Majesty? Where are you?');
king(1156, 'Al buio.', 'In the dark.', { cue: 'knock' });
king(1174, 'È umido.', 'It’s damp.');
toad(1198, 'La voce viene dalla trota.', 'The voice is coming from the trout.');
trout(1218, 'Faccio le imitazioni.', 'I do impressions.');
toad(1240, 'Mi rifaccia il re.', 'Do the king again.');
king(1262, 'Rospo, sono qui dentro.', 'Toad, I’m in here.');
trout(1284, 'Visto? Identico.', 'See? Uncanny.');
toad(1320, 'Torniamo dove è cominciato tutto.', 'Back to where it all began.');
go(1340, 4);

// ---- 4. The bottom, where she fell -----------------------------------------------------------------------------------
toad(1356, 'Lei è caduta qui.', 'This is where you fell.');
trout(1384, 'Venivo a cena. Con una bottiglia.', 'I was coming to dinner. I brought a bottle.', { cue: 'bottle' });
trout(1414, 'Lui aveva il coltello. E il limone.', 'He had the knife. And the lemon.');
toad(1444, 'E poi?', 'And then?');
trout(1466, 'Uno dei due doveva cenare.', 'One of us had to have dinner.');
toad(1500, 'Signora. Ha mangiato il re.', 'Madam. You ate the king.');
trout(1530, 'Un boccone.', 'One bite.');
toad(1560, 'Con la corona?', 'Crown and all?');
trout(1586, 'Era la parte croccante.', 'That was the crunchy bit.');
toad(1620, 'Lo restituisca.', 'Give him back.');
trout(1650, 'Ormai siamo affezionati.', 'We’ve grown attached.');
king(1700, 'Rospo, com’è il tempo?', 'Toad, how is the weather?');
toad(1726, 'Umido, Maestà.', 'Damp, Your Majesty.');
king(1752, 'Anche qui.', 'Here too.');
king(1800, 'Ho ritrovato la forchetta.', 'I have found my fork.');
trout(1870, 'Ho mangiato il re. Quindi regno io?', 'I ate the king. So do I reign?');
toad(1900, 'Non ci provi.', 'Don’t even try.');
king(1960, 'Qui ci starebbe un camino.', 'A fireplace would be nice in here.');
toad(2000, 'Maestà, non si sistemi.', 'Your Majesty, don’t settle in.');
king(2040, 'Ho già scelto le tende.', 'I’ve already picked the curtains.');
trout(2100, 'A me nessuno chiede niente.', 'Nobody asks me anything.');
toad(2134, 'Lei è la scena del delitto.', 'You are the scene of the crime.');
toad(2200, 'Maestà, il regno la aspetta.', 'Your Majesty, the kingdom awaits.');
king(2234, 'Che aspetti.', 'Let it.');
king(2320, 'Qualcuno ha un fiammifero?', 'Has anybody got a match?');
toad(2350, 'Maestà, no.', 'Your Majesty, no.');
king(2410, 'Trovato.', 'Found one.');
trout(2500, 'Ho un bruciore.', 'I have heartburn.', { cue: 'fire' });
king(2526, 'Scusate. Ho acceso il camino.', 'Sorry. I lit the fire.');
toad(2560, 'Basta. Facciamolo uscire.', 'Enough. Let us get him out.');
toad(2590, 'Continui con le sberle. Sulla schiena.', 'Keep slapping. On the back.');
king(2660, 'Chi bussa?', 'Who is knocking?');
toad(2690, 'Siamo noi, Maestà.', 'It is us, Your Majesty.');
king(2720, 'Non compro niente.', 'I’m not buying anything.');
toad(2800, 'Più forte. Si è seduto.', 'Harder. He has sat down.');
trout(2860, 'Si sta aggrappando.', 'He is holding on to something.');
trout(2940, 'Sta salendo qualcosa.', 'Something is coming up.');
go(3000, 5, { cue: 'rise' });

// ---- 5. Dawn, and the castle out of the water ------------------------------------------------------------------------
king(3002, 'Buongiorno.', 'Good morning.', { cue: 'out' });
toad(3005, 'Maestà! Tremila sberle e nemmeno un graffio.', 'Your Majesty! Three thousand slaps and not a scratch.');
king(3008, 'Sberle? Io sentivo applaudire.', 'Slaps? I heard applause.');
toad(3011, 'Il trono la aspetta.', 'The throne awaits you.');
king(3014, 'È asciutto?', 'Is it dry?');
toad(3017, 'No.', 'No.');
king(3020, 'Là dentro nessuno chiede udienza.', 'In there nobody asks for an audience.');
king(3023, 'E si mangia bene.', 'And the food is good.');
toad(3026, 'E il regno?', 'And the kingdom?');
king(3029, 'Faccia lei.', 'You do it.', { cue: 'crown' });
trout(3034, 'Allora basta sberle.', 'Then no more slapping.');
toad(3038, 'Impossibile. È l’unico modo di parlare col re.', 'Impossible. It is the only way to talk to the king.');
trout(3043, 'Porca trota.', 'Holy mackerel.', { cue: 'bell' });

// ---- After that she reigns, and her family is coming to dinner -------------------------------------------------------
toad(3600, 'Primo giorno di regno. Abbiamo una trota.', 'First day of the reign. We have a trout.');
king(3640, 'Io ne parlo benissimo.', 'I speak very highly of her.');
trout(5000, 'Hanno scritto da casa. Vengono a cena.', 'A letter from home. They’re coming to dinner.');
toad(5040, 'In quanti?', 'How many?');
trout(5080, 'Siamo una famiglia numerosa.', 'We’re a big family.');
toad(7500, 'Per la cena ho ordinato i limoni.', 'I have ordered lemons for the dinner.');
trout(7540, 'Li rimandi indietro.', 'Send them back.');
toad(10_000, 'Sua Maestà è d’oro.', 'Your Majesty is made of gold.');
trout(10_050, 'Ricevo gente.', 'I’m having people over.');
toad(25_000, 'Ha messo tutti i colori del regno.', 'You are wearing every colour in the kingdom.');
trout(25_050, 'Non mi schiero. Ho amici su tutte le rive.', 'I don’t take sides. I have friends on every bank.');
toad(50_000, 'Porta un anello, Maestà?', 'Is that a ring, Your Majesty?');
trout(50_050, 'È di Saturno. Non si monti la testa.', 'It’s Saturn’s. Don’t flatter yourself.');
toad(100_000, 'L’acqua scende. Riecco le scale.', 'The water is going down. The stairs are back.');
trout(100_050, 'Faccio posto agli ospiti.', 'I’m making room for the guests.');
toad(250_000, 'Sua Maestà è fiorita.', 'Your Majesty has blossomed.');
trout(250_050, 'È per mia madre.', 'It’s for my mother.');
toad(500_000, 'Maestà, una cometa.', 'Your Majesty, a comet.');
trout(500_050, 'No. È mia madre.', 'No. That’s my mother.');
trout(1_000_000, 'Mamma, questo è il dito.', 'Mum, this is the finger.');
all.push({ at: 1_000_050, who: 'mother', line: ['Poverino.', 'Poor thing.'] });
export const BEATS: readonly Beat[] = all;
/** From here on she reigns. */
export const END = 3043;

/** What is known so far, in a line each, for whoever comes back or asks the toad: from this beat, and until that one. */
export const FACTS: readonly { at: number; till?: number; who: Who; line: readonly [string, string] }[] = [
  { at: -1, who: 'toad', line: ['Il re è sparito stanotte.', 'The king vanished last night.'] },
  { at: 204, who: 'toad', line: ['La trota è caduta sul castello. È tutto allagato.', 'The trout fell on the castle. Everything is flooded.'] },
  { at: 351, who: 'toad', line: ['Il re l’aveva invitata a cena. Come cena.', 'The king had asked her to dinner. As dinner.'] },
  { at: 500, till: 1262, who: 'toad', line: ['Lei dice che non c’entra.', 'She says she had nothing to do with it.'] },
  { at: 1262, till: END, who: 'toad', line: ['Il re è dentro la trota.', 'The king is inside the trout.'] },
  { at: 1650, till: END, who: 'trout', line: ['Ormai siamo affezionati.', 'We’ve grown attached.'] },
  { at: END, who: 'toad', line: ['Il re è uscito. Non gli è piaciuto. È rientrato.', 'The king came out. He didn’t like it. He went back in.'] },
  { at: END, who: 'toad', line: ['Adesso regna la trota.', 'Now the trout reigns.'] },
];
/** One a day, once she reigns. */
export const EDICTS: readonly (readonly [string, string])[] = [
  ['Editto: il limone è fuorilegge.', 'By royal decree, lemons are illegal.'],
  ['Editto: il venerdì si mangia carne.', 'By royal decree, Fridays are for meat.'],
  ['Editto: le tasse si pagano in mosche. Senza filo.', 'By royal decree, taxes are due in flies. No strings.'],
  ['Editto: chi dorme piglia pesci. Arrestatelo.', 'By royal decree, sleeping with the fishes needs a permit.'],
  ['Editto: i pescatori paghino l’affitto.', 'By royal decree, anglers shall pay rent.'],
  ['Editto: la padella è un’arma.', 'By royal decree, a frying pan is a weapon.'],
  ['Editto: il re è dentro. Ripassate.', 'By royal decree, the king is in. Come back later.'],
  ['Editto: i ponti si passano da sotto.', 'By royal decree, bridges are to be crossed from below.'],
  ['Editto: chi ha sete, è casa sua.', 'By royal decree, whoever is thirsty is home.'],
  ['Editto: i gatti entrano solo se accompagnati.', 'By royal decree, cats must be accompanied.'],
  ['Editto: l’acqua alta è l’altezza giusta.', 'By royal decree, high tide is the right tide.'],
  ['Editto: il prezzemolo resti dov’è.', 'By royal decree, parsley shall stay where it is.'],
  ['Editto: le sberle si danno in fila.', 'By royal decree, slaps shall form an orderly queue.'],
  ['Editto: il silenzio è d’oro. Chiedete a lei.', 'By royal decree, silence is golden. So is she.'],
];
/** What they say when something happens that is not in the story. */
export const ASIDES = {
  slow: ['Coraggio. Col dito.', 'Go on. With a finger.'],
  thrown: ['Voglio un avvocato.', 'I want a lawyer.'],
  follow: ['È andata di là.', 'She went that way.'],
  rest: ['Una pausa. Lo dice il regolamento.', 'A short break. It’s in the rules.'],
  full: ['Per oggi basta. L’interrogatorio riprende domani.', 'Enough for today. The questioning resumes tomorrow.'],
  offline: ['Il messaggero non passa. I colpi li segno io.', 'The messenger can’t get through. I’ll keep count.'],
  mute: ['Silenzio in aula.', 'Silence in court.'],
  loud: ['Si sente tutto.', 'I can hear everything.'],
} as const satisfies Record<string, readonly [string, string]>;

/** Seconds somebody tapping away needs to read it. */
export const reading = (text: string) => 0.85 + text.length * 0.05;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEPT = 'storia';

/** How far the story has got. It waits for the slaps, and the slaps never make it skip: whoever is ahead of it hears the
 *  lines one after the other, each for as long as it takes to read. */
export class Tale {
  /** The next beat. */
  private i = 0;
  /** Somebody this story has not been told to. */
  readonly fresh: boolean;
  /** The last fact the toad has repeated. */
  private told = 0;

  constructor(private readonly store: Store) {
    const kept = Number(store.getItem(KEPT) ?? NaN);
    this.fresh = !Number.isInteger(kept);
    if (!this.fresh) this.i = after(kept);
  }
  /** Whoever had taps before there was a story starts where it has got to by then. */
  join(taps: number) {
    this.i = taps > 0 ? after(taps) : 0;
    if (this.i) this.save();
  }
  /** Where the last thing said belongs; -4 before the first. */
  get at() {
    return this.i ? BEATS[this.i - 1]!.at : -4;
  }
  get next(): Beat | undefined {
    return BEATS[this.i];
  }
  get place() {
    return BEATS.slice(0, this.i).findLast(({ to }) => to !== undefined)?.to ?? 0;
  }
  /** Whether this has already happened. */
  had(cue: Cue) {
    return BEATS.slice(0, this.i).some((beat) => beat.cue === cue);
  }
  /** What comes next, if that many slaps are enough for it. */
  go(taps: number, signed: boolean): Beat | null {
    let beat = this.next;
    while (beat?.unsigned && signed) beat = BEATS[++this.i];
    if (!beat || beat.at > taps) return null;
    this.i++;
    this.save();
    return beat;
  }
  /** What is known by now. */
  get facts() {
    return FACTS.filter(({ at, till = Infinity }) => at <= this.at && this.at < till);
  }
  /** One more of them, for whoever asks. */
  remind() {
    const { facts } = this;
    return facts.length ? facts[this.told++ % facts.length]! : null;
  }
  private save() {
    try {
      this.store.setItem(KEPT, String(this.at));
    } catch {
      // No room: it lasts as long as the page.
    }
  }
  forget() {
    this.i = 0;
    this.store.removeItem(KEPT);
  }
}
const after = (at: number) => BEATS.filter((beat) => beat.at <= at).length;

export const DAY = 86_400_000;
export const today = (now: number) => Math.floor(now / DAY);
