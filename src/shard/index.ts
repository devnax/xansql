import type { AsyncLocalStorage } from "node:async_hooks";
import { XansqlError } from "../XansqlError.js";
import type { Dialect, DialectEngine } from "../dialect/types.js";
import type {
  XansqlShardKey,
  XansqlShardStrategy,
  XansqlShardsConfig,
} from "../types.js";

export type ResolvedShard = {
  shardId: string | null;
  dialect: Dialect;
};

type ShardScope = {
  key?: XansqlShardKey;
  shardId?: string | null;
  dialect?: Dialect;
  explicitNull?: boolean;
};

type NormalizedShardsConfig = {
  arrayNodes: Dialect[] | null;
  mapNodes: Record<string, Dialect> | null;
  mapKeys: string[];
  strategy: XansqlShardStrategy;
  engine?: DialectEngine;
  resolve?: (key: XansqlShardKey) => Dialect | Promise<Dialect>;
};

function hashShardKey(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function isNodesConfigObject(
  config: XansqlShardsConfig,
): config is {
  nodes?: Dialect[] | Record<string, Dialect>;
  strategy?: XansqlShardStrategy;
  engine?: DialectEngine;
  resolve?: (key: XansqlShardKey) => Dialect | Promise<Dialect>;
} {
  if (Array.isArray(config)) return false;
  const rec = config as Record<string, unknown>;
  return (
    "nodes" in rec ||
    "strategy" in rec ||
    "engine" in rec ||
    "resolve" in rec
  );
}

function normalizeShardsConfig(
  config?: XansqlShardsConfig,
): NormalizedShardsConfig | null {
  if (!config) return null;

  let rawNodes: Dialect[] | Record<string, Dialect> | undefined;
  let strategy: XansqlShardStrategy | undefined;
  let engine: DialectEngine | undefined;
  let resolve:
    | ((key: XansqlShardKey) => Dialect | Promise<Dialect>)
    | undefined;

  if (Array.isArray(config)) {
    rawNodes = config;
  } else if (isNodesConfigObject(config)) {
    rawNodes = config.nodes;
    strategy = config.strategy;
    engine = config.engine;
    resolve = config.resolve;
  } else {
    rawNodes = config;
  }

  const arrayNodes = Array.isArray(rawNodes) ? [...rawNodes] : null;
  const mapNodes =
    rawNodes && !Array.isArray(rawNodes) ? { ...rawNodes } : null;
  const mapKeys = mapNodes ? Object.keys(mapNodes) : [];

  return {
    arrayNodes,
    mapNodes,
    mapKeys,
    strategy: strategy ?? "exact",
    engine,
    resolve,
  };
}

async function createShardStorage(): Promise<AsyncLocalStorage<ShardScope> | null> {
  if (typeof window !== "undefined") return null;
  const hooksPkg = "node:async_hooks";
  const { AsyncLocalStorage: ALS } = (await import(
    /* @vite-ignore */ hooksPkg
  )) as typeof import("node:async_hooks");
  return new ALS<ShardScope>();
}

export class XansqlShards {
  #normalized: NormalizedShardsConfig | null;
  #fallbackDialect?: Dialect;
  #isClientBridge: boolean;
  #storage: AsyncLocalStorage<ShardScope> | null = null;
  #storagePromise: Promise<AsyncLocalStorage<ShardScope> | null> | null = null;
  #fallbackStack: ShardScope[] = [];
  #resolvedCache = new Map<string, Dialect>();
  #inflightResolves = new Map<string, Promise<Dialect>>();

  constructor(
    config?: XansqlShardsConfig,
    fallbackDialect?: Dialect,
    isClientBridge = false,
  ) {
    this.#normalized = isClientBridge ? null : normalizeShardsConfig(config);
    this.#fallbackDialect = fallbackDialect;
    this.#isClientBridge = isClientBridge;

    if (!isClientBridge && typeof window === "undefined") {
      void this.#getStorage();
    }
  }

  get hasShards(): boolean {
    return this.#normalized !== null;
  }

  async #getStorage(): Promise<AsyncLocalStorage<ShardScope> | null> {
    if (this.#storage) return this.#storage;
    if (typeof window !== "undefined") return null;
    if (!this.#storagePromise) {
      this.#storagePromise = createShardStorage().then((als) => {
        this.#storage = als;
        return als;
      });
    }
    return this.#storagePromise;
  }

  #getScope(): ShardScope | undefined {
    const alsStore = this.#storage?.getStore();
    if (alsStore) return alsStore;
    if (this.#fallbackStack.length > 0) {
      return this.#fallbackStack[this.#fallbackStack.length - 1];
    }
    return undefined;
  }

  getActiveShardKey(): XansqlShardKey | undefined {
    const scope = this.#getScope();
    if (scope?.explicitNull) return undefined;
    return scope?.key;
  }

  getActiveShardId(): string | null {
    const scope = this.#getScope();
    if (scope?.shardId !== undefined) return scope.shardId;
    const key = this.getActiveShardKey();
    if (key === undefined) return null;
    return this.#peekStaticShardId(key);
  }

  #peekStaticShardId(key: XansqlShardKey): string | null {
    const norm = this.#normalized;
    if (!norm) return null;

    if (norm.arrayNodes && norm.arrayNodes.length > 0) {
      if (norm.strategy === "hash") {
        const idx = hashShardKey(String(key)) % norm.arrayNodes.length;
        return String(idx);
      }
      const num = typeof key === "number" ? key : Number(key);
      if (Number.isInteger(num) && num >= 0 && num < norm.arrayNodes.length) {
        return String(num);
      }
    }

    if (norm.mapNodes && norm.mapKeys.length > 0) {
      if (norm.strategy === "hash") {
        const idx = hashShardKey(String(key)) % norm.mapKeys.length;
        return norm.mapKeys[idx];
      }
      const strKey = String(key);
      if (Object.prototype.hasOwnProperty.call(norm.mapNodes, strKey)) {
        return strKey;
      }
    }

    return String(key);
  }

  getActiveDialect(): Dialect | undefined {
    const scope = this.#getScope();
    if (scope?.dialect) return scope.dialect;

    const key = this.getActiveShardKey();
    if (key !== undefined && this.#normalized) {
      const cached = this.#resolveStaticSync(key);
      if (cached) return cached.dialect;
      const dynamicCached = this.#resolvedCache.get(String(key));
      if (dynamicCached) return dynamicCached;
    }

    if (this.#fallbackDialect) return this.#fallbackDialect;

    if (this.#normalized) {
      if (this.#normalized.arrayNodes?.length) {
        return this.#normalized.arrayNodes[0];
      }
      if (this.#normalized.mapKeys.length && this.#normalized.mapNodes) {
        return this.#normalized.mapNodes[this.#normalized.mapKeys[0]];
      }
      const stubEngine: DialectEngine = this.#normalized.engine ?? "sqlite";
      return {
        engine: stubEngine,
        supportsTransactions: true,
        execute: async () => {
          throw new XansqlError(
            "No active shard selected. Pass { shard } or run inside db.withShard(key, fn).",
            { code: "SHARD_NOT_FOUND" },
          );
        },
      };
    }

    return undefined;
  }

  #resolveStaticSync(key: XansqlShardKey): ResolvedShard | null {
    const norm = this.#normalized;
    if (!norm) return null;

    if (norm.arrayNodes && norm.arrayNodes.length > 0) {
      if (norm.strategy === "hash") {
        const idx = hashShardKey(String(key)) % norm.arrayNodes.length;
        return { shardId: String(idx), dialect: norm.arrayNodes[idx] };
      }
      const num = typeof key === "number" ? key : Number(key);
      if (
        String(key).trim() !== "" &&
        Number.isInteger(num) &&
        num >= 0 &&
        num < norm.arrayNodes.length
      ) {
        return { shardId: String(num), dialect: norm.arrayNodes[num] };
      }
    }

    if (norm.mapNodes && norm.mapKeys.length > 0) {
      if (norm.strategy === "hash") {
        const idx = hashShardKey(String(key)) % norm.mapKeys.length;
        const chosen = norm.mapKeys[idx];
        return { shardId: chosen, dialect: norm.mapNodes[chosen] };
      }
      const strKey = String(key);
      if (Object.prototype.hasOwnProperty.call(norm.mapNodes, strKey)) {
        return { shardId: strKey, dialect: norm.mapNodes[strKey] };
      }
    }

    return null;
  }

  async resolve(explicitKey?: XansqlShardKey): Promise<ResolvedShard> {
    const targetKey = explicitKey ?? this.getActiveShardKey();

    if (targetKey === undefined) {
      if (this.#fallbackDialect) {
        return { shardId: null, dialect: this.#fallbackDialect };
      }
      throw new XansqlError(
        "No active shard selected and no default dialect configured.",
        { code: "SHARD_NOT_FOUND" },
      );
    }

    if (!this.#normalized) {
      throw new XansqlError(
        `Shard "${String(targetKey)}" requested, but shards are not configured.`,
        { code: "SHARD_NOT_FOUND" },
      );
    }

    const staticHit = this.#resolveStaticSync(targetKey);
    if (staticHit) {
      return staticHit;
    }

    const cacheKey = String(targetKey);
    const cached = this.#resolvedCache.get(cacheKey);
    if (cached) {
      return { shardId: cacheKey, dialect: cached };
    }

    if (this.#normalized.resolve) {
      let inflight = this.#inflightResolves.get(cacheKey);
      if (!inflight) {
        inflight = Promise.resolve(this.#normalized.resolve(targetKey))
          .then((dialect) => {
            if (!dialect || typeof dialect.execute !== "function") {
              throw new XansqlError(
                `Shard resolver for "${cacheKey}" did not return a valid Dialect.`,
                { code: "SHARD_ERROR" },
              );
            }
            this.#resolvedCache.set(cacheKey, dialect);
            this.#inflightResolves.delete(cacheKey);
            return dialect;
          })
          .catch((err) => {
            this.#inflightResolves.delete(cacheKey);
            throw err;
          });
        this.#inflightResolves.set(cacheKey, inflight);
      }
      const dialect = await inflight;
      return { shardId: cacheKey, dialect };
    }

    throw new XansqlError(`Shard "${cacheKey}" not found.`, {
      code: "SHARD_NOT_FOUND",
    });
  }

  withShard<T>(
    key: XansqlShardKey | null | undefined,
    fn: () => T,
  ): T {
    const scope: ShardScope =
      key === null || key === undefined
        ? { explicitNull: true, shardId: null, dialect: this.#fallbackDialect }
        : { key };

    const runOnFallbackStack = (): T => {
      this.#fallbackStack.push(scope);
      let isAsync = false;
      try {
        const res = fn();
        if (res && typeof (res as unknown as Promise<unknown>).then === "function") {
          isAsync = true;
          return (res as unknown as Promise<unknown>).finally(() => {
            this.#fallbackStack.pop();
          }) as T;
        }
        return res;
      } finally {
        if (!isAsync) {
          this.#fallbackStack.pop();
        }
      }
    };

    if (this.#isClientBridge) {
      return runOnFallbackStack();
    }

    if (this.#storage) {
      return this.#storage.run(scope, fn);
    }

    return (async () => {
      const als = await this.#getStorage();
      if (!als) {
        return await runOnFallbackStack();
      }
      return await als.run(scope, fn);
    })() as T;
  }

  async runWithResolvedShard<T>(
    explicitKey: XansqlShardKey | undefined,
    fn: (resolved: ResolvedShard) => Promise<T>,
  ): Promise<T> {
    if (!this.#normalized && explicitKey === undefined) {
      if (!this.#fallbackDialect) {
        throw new XansqlError("No dialect configured.", {
          code: "CONFIG_ERROR",
        });
      }
      return fn({ shardId: null, dialect: this.#fallbackDialect });
    }

    const resolved = await this.resolve(explicitKey);
    const scopeKey = explicitKey ?? this.getActiveShardKey();
    const scope: ShardScope = {
      key: scopeKey,
      shardId: resolved.shardId,
      dialect: resolved.dialect,
    };

    const als = await this.#getStorage();
    if (!als) {
      this.#fallbackStack.push(scope);
      try {
        return await fn(resolved);
      } finally {
        this.#fallbackStack.pop();
      }
    }

    return als.run(scope, () => fn(resolved));
  }

  getAllDialects(): Dialect[] {
    const out = new Set<Dialect>();
    if (this.#normalized?.arrayNodes) {
      for (const d of this.#normalized.arrayNodes) out.add(d);
    }
    if (this.#normalized?.mapNodes) {
      for (const d of Object.values(this.#normalized.mapNodes)) out.add(d);
    }
    for (const d of this.#resolvedCache.values()) {
      out.add(d);
    }
    return [...out];
  }
}

export default XansqlShards;
