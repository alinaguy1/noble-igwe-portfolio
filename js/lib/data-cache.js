/*
 * Tiny request de-duplication layer for public pages.
 *
 * Several scripts on one page used to ask Supabase for the same rows (site_settings, skills,
 * tools). `sharedQuery` makes the first caller start the request and everybody else await the
 * same promise. Successful results are kept for `ttlMs`; failed results are dropped immediately
 * so a retry can reach the network.
 */
const entries = new Map();

export function sharedQuery(key, run, ttlMs = 60_000) {
  const hit = entries.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise;

  const promise = Promise.resolve()
    .then(run)
    .then((result) => {
      // Supabase resolves with { data, error } instead of throwing.
      if (result?.error) entries.delete(key);
      return result;
    })
    .catch((error) => {
      entries.delete(key);
      throw error;
    });
  entries.set(key, { promise, at: Date.now() });
  return promise;
}

export function clearSharedQuery(key) {
  if (key === undefined) entries.clear();
  else entries.delete(key);
}
