/**
 * At most `limit` tries per key within a window. Kept in process memory: it
 * resets on restart and is per instance, which is enough to stop guessing and
 * flooding without another service to run.
 */
export const createLimiter = (limit: number, windowMs: number) => {
  const tries = new Map<string, number[]>();
  let sweptAt = Date.now();

  const recent = (key: string, now: number) => (tries.get(key) ?? []).filter((at) => now - at < windowMs);

  // Keys nobody comes back to would otherwise stay for good.
  const sweep = (now: number) => {
    if (now - sweptAt < windowMs) return;
    sweptAt = now;
    for (const key of [...tries.keys()]) if (recent(key, now).length === 0) tries.delete(key);
  };

  return {
    minutes: Math.ceil(windowMs / 60_000),
    /** Counts one try. False when the key has used up its tries. */
    take(key: string, now = Date.now()): boolean {
      sweep(now);
      const used = recent(key, now);
      if (used.length >= limit) return false;
      tries.set(key, [...used, now]);
      return true;
    },
    /** Takes the last try back: it turned out not to be one that counts. */
    giveBack(key: string): void {
      tries.get(key)?.pop();
    },
    forget(key: string): void {
      tries.delete(key);
    },
    reset(): void {
      tries.clear();
    },
  };
};
