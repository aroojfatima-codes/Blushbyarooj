// Short-lived in-page cache: going back to a page shows the products straight away
// while the request that refreshes them runs in the background.
const TTL = 60 * 1000;
const entries = new Map();
const inflight = new Map();

export const cached = (key, load) => {
  const hit = entries.get(key);
  if (hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.value);
  if (inflight.has(key)) return inflight.get(key);
  const pending = load()
    .then((value) => {
      entries.set(key, { value, at: Date.now() });
      return value;
    })
    .catch((error) => {
      entries.delete(key);
      throw error;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, pending);
  return pending;
};

// Called after an admin change or a new review so the next visit asks again
export const clearCache = () => entries.clear();
