import type { XansqlCacheAdapter } from "../../types.js";

export type MemoryCacheOptions = {
  ttl?: number;
  maxEntries?: number;
};

type Entry = {
  value: unknown;
  expiresAt: number | null;
};

function cloneValue<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
}

export const MemoryCacheAdapter = (
  options: MemoryCacheOptions = {},
): XansqlCacheAdapter => {
  const maxEntries = Math.max(1, options.maxEntries ?? 500);
  const defaultTtl =
    typeof options.ttl === "number" && options.ttl > 0 ? options.ttl : undefined;
  const store = new Map<string, Entry>();

  return {
    get(key: string) {
      const entry = store.get(key);
      if (!entry) return undefined;

      if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
        store.delete(key);
        return undefined;
      }

      // Refresh LRU order
      store.delete(key);
      store.set(key, entry);
      return cloneValue(entry.value);
    },

    set(key: string, value: unknown, ttlMs?: number) {
      const ttl =
        typeof ttlMs === "number" && Number.isFinite(ttlMs) && ttlMs > 0
          ? ttlMs
          : defaultTtl;

      if (store.has(key)) {
        store.delete(key);
      } else if (store.size >= maxEntries) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) {
          store.delete(oldest);
        }
      }

      store.set(key, {
        value: cloneValue(value),
        expiresAt: ttl !== undefined ? Date.now() + ttl : null,
      });
    },

    delete(key: string) {
      store.delete(key);
    },

    clear() {
      store.clear();
    },
  };
};

export default MemoryCacheAdapter;
