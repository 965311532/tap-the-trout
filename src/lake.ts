// The lake leaves one gift at midnight UTC. Keeping the colours, not a calendar of visits,
// lets somebody put an old favourite back on. No part of this needs a player key.
const DAY = 86_400_000;
export const LAKE = 'lake';
const colours = [
  ['Honey', '#ffb52e'], ['Glacier', '#4ad8ff'], ['Rose', '#ff527f'], ['Jade', '#1de7a3'],
  ['Violet', '#b08bff'], ['Apricot', '#ff803a'], ['Moon', '#e1efff'], ['Lagoon', '#25a9ff'],
  ['Cherry', '#ea2848'], ['Mint', '#acff78'], ['Orchid', '#ff81ee'],
] as const;
const shapes = ['pearls', 'stars', 'rings', 'diamonds'];
const gifts = colours.length * shapes.length;
export function gift(id: number) {
  const [name, colour] = colours[id % colours.length]!;
  const shape = id % shapes.length;
  return { name: name + ' ' + shapes[shape], colour, shape };
}

const pearls = [
  'I never drink water. I know who lives in it.',
  'Every bridge has a good side. Underneath.',
  'I saw a shooting star once. From inside.',
  'The lake is full of very bad fishermen. Bless them.',
  'A little more rain and I can visit the church.',
  'I used to have a desk. Then the tide came in.',
  'I only go upstream to see who’s coming down.',
  'A crown is a very poor umbrella.',
  'Quiet, please. My reflection is asleep.',
  'The moon owes me a favour. A large one.',
  'My first word was “again”. Yours?',
  'I had a pond of my own once. In the sky.',
  'If a fly comes with string, send it back.',
  'I can keep a secret. The bubbles can’t.',
  'Do you ever get out of the air?',
  'The king taught me to read. Mostly menus.',
  'I miss the other moon.',
  'We have a saying here. Glub.',
  'You can tell a lot about a person by their thumb.',
  'I’ve seen the bottom. It goes on.',
  'I count the ripples. We rarely agree.',
  'A worm with a hat on is still a worm.',
  'I sleep with my eyes open. Someone has to.',
  'Never trust a lake you can see through.',
  'My mother wanted me to be a fountain.',
  'You brought the same finger as yesterday.',
  'Ice is just a lake with the lid on.',
  'I’d invite you in, but the stairs are missing.',
  'Once a year the bell rings up instead of down.',
  'I like your planet. A little dry in places.',
  'There’s a fork in the river. I keep well away.',
  'I know a shortcut to the sea. Through the attic.',
  'I’m not late. Your river is fast.',
  'My favourite part of a boat is when it leaves.',
  'This is my good side. So is the other one.',
  'Do the stars look like little lakes to you?',
  'Please don’t feed the king.',
];

export function today(now: number) {
  const day = Math.floor(now / DAY);
  return { day, id: day % gifts, pearl: pearls[day % pearls.length]!, until: (day + 1) * DAY - now };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const valid = (id: number) => Number.isInteger(id) && id >= 0 && id < gifts;
const provisional = () => 1 + crypto.getRandomValues(new Uint32Array(1))[0]!;
const numbered = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n < 1e12;

export class Lake {
  number: number;
  kept: number[] = [];
  worn = -1;
  day = -1;

  constructor(private readonly store: Store, tour = false) {
    // A provisional number until the first tap comes back. The tour always shows the same fish.
    this.number = tour ? 1847 : provisional();
    try {
      const { number, day, kept, worn } = JSON.parse(store.getItem(LAKE) ?? '{}');
      if (numbered(number)) this.number = number;
      if (Number.isInteger(day) && Array.isArray(kept) && kept.length <= gifts && kept.every(valid)) {
        this.kept = kept;
        this.day = day;
        if (kept.includes(worn)) this.worn = worn;
      }
    } catch {
      // A damaged record costs at most the old gifts.
    }
  }

  visit({ day, id }: ReturnType<typeof today>, remember = true) {
    if (day === this.day && this.kept[0] === id) return false;
    this.day = day;
    this.kept = [id, ...this.kept.filter((other) => other !== id)];
    this.worn = id;
    if (remember) this.save();
    return true;
  }

  identify(serial: unknown) {
    if (!numbered(serial) || serial === this.number) return false;
    this.number = serial;
    this.save();
    return true;
  }

  wear(id: number) {
    if (id !== -1 && !this.kept.includes(id)) return;
    this.worn = id;
    this.save();
  }

  private save() {
    const { number, day, kept, worn } = this;
    try {
      this.store.setItem(LAKE, JSON.stringify({ number, day, kept, worn }));
    } catch {
      // If the device filled up, keep playing with this page’s copy.
    }
  }

  forget() {
    this.store.removeItem(LAKE);
    this.number = provisional();
    this.day = -1;
    this.kept = [];
    this.worn = -1;
  }
}
