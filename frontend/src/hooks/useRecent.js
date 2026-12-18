import { readStore, writeStore } from '../utils/helpers';

const remember = (key, item, same, max) => {
  const rest = readStore(key, []).filter((other) => !same(other, item));
  writeStore(key, [item, ...rest].slice(0, max));
};

export const recentlyViewed = {
  list: () => readStore('recentlyViewed', []),
  add: (id) => remember('recentlyViewed', id, (a, b) => a === b, 12),
};

export const recentSearches = {
  list: () => readStore('recentSearches', []),
  add: (term) => remember('recentSearches', term, (a, b) => a.toLowerCase() === b.toLowerCase(), 5),
  clear: () => writeStore('recentSearches', []),
};
