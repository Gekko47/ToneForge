/**
 * Bounded in-memory LRU session cache.
 *
 * Values live only in this instance for the lifetime of the session: nothing
 * is persisted, logged, or copied into an error. `now` is injected for
 * deterministic tests and orders least-recently-used eviction, with a
 * monotonically increasing sequence breaking ties when the clock is frozen.
 */

export interface SessionCacheOptions {
  maxEntries: number;
  /** Clock used for recency; defaults to `Date.now`. */
  now?: () => number;
}

export interface SessionCache<K, V> {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  clear(): void;
  size(): number;
}

interface CacheEntry<V> {
  value: V;
  accessedAt: number;
  sequence: number;
}

export function createSessionCache<K, V>(options: SessionCacheOptions): SessionCache<K, V> {
  const { maxEntries } = options;
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError("createSessionCache maxEntries must be a positive integer");
  }
  const now = options.now ?? (() => Date.now());
  const entries = new Map<K, CacheEntry<V>>();
  let sequence = 0;

  const touch = (entry: CacheEntry<V>): void => {
    sequence += 1;
    entry.accessedAt = now();
    entry.sequence = sequence;
  };

  const evictLeastRecentlyUsed = (): void => {
    let oldest: { key: K; entry: CacheEntry<V> } | undefined;
    for (const [key, entry] of entries) {
      if (
        oldest === undefined ||
        entry.accessedAt < oldest.entry.accessedAt ||
        (entry.accessedAt === oldest.entry.accessedAt && entry.sequence < oldest.entry.sequence)
      ) {
        oldest = { key, entry };
      }
    }
    if (oldest !== undefined) entries.delete(oldest.key);
  };

  return {
    get(key: K): V | undefined {
      const entry = entries.get(key);
      if (entry === undefined) return undefined;
      touch(entry);
      return entry.value;
    },
    set(key: K, value: V): void {
      const existing = entries.get(key);
      if (existing !== undefined) {
        existing.value = value;
        touch(existing);
        return;
      }
      if (entries.size >= maxEntries) evictLeastRecentlyUsed();
      const entry: CacheEntry<V> = { value, accessedAt: 0, sequence: 0 };
      touch(entry);
      entries.set(key, entry);
    },
    clear(): void {
      entries.clear();
    },
    size(): number {
      return entries.size;
    },
  };
}
