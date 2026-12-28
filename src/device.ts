// What the browser keeps for this site. Where it keeps nothing, this lasts as long as the page is open.
function memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> {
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

export const device = (() => {
  try {
    return localStorage ?? memory(); // null inside some apps, an error where the site may store nothing
  } catch {
    return memory();
  }
})();
