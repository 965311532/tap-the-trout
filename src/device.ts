// What the browser keeps for this site. Where it keeps nothing, this lasts as long as the page is open.
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function memory(): Store {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (name) => map.get(name) ?? null,
    setItem: (name, value) => void map.set(name, value),
    removeItem: (name) => void map.delete(name),
  };
}

export const device = ((): Store => {
  try {
    // Missing inside some apps, and an error where the site may store nothing, or nothing more: at the latest when it tries.
    localStorage.setItem('trout?', ' '.repeat(10_000));
    localStorage.removeItem('trout?');
    return localStorage;
  } catch {
    return memory();
  }
})();

/** Where the sound switch is kept. (Not under "trout-…": those are the count's records, cleared when a page opens.) */
export const QUIET = 'quiet';
