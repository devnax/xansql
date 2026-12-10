import type Model from "../model/Model.js";
import {
  isManyField,
  isOneField,
  isPlainObject,
} from "../model/build/sqlUtils.js";
import { resolveRelationModel } from "../model/registry.js";
import type {
  XansqlCacheAdapter,
  XansqlCacheConfig,
  XansqlCacheOption,
  XansqlCachePurgeOptions,
  XansqlCachePurgeTarget,
} from "../types.js";

const DEFAULT_CACHE_TTL_MS = 60_000;
const DEFAULT_MAX_ENTRIES = 500;

export type NormalizedCacheOption = {
  enabled: boolean;
  ttl?: number;
  key?: string;
  tags: string[];
};

export function normalizeCacheOption(
  option: XansqlCacheOption | undefined,
  config?: XansqlCacheConfig,
): NormalizedCacheOption | null {
  if (!config) return null;
  if (option === undefined || option === false) return null;

  if (option === true) {
    return {
      enabled: true,
      ttl: config.ttl ?? DEFAULT_CACHE_TTL_MS,
      tags: [],
    };
  }

  if (typeof option === "number") {
    return {
      enabled: true,
      ttl: option,
      tags: [],
    };
  }

  if (option.enabled === false) return null;

  return {
    enabled: true,
    ttl: option.ttl ?? config.ttl ?? DEFAULT_CACHE_TTL_MS,
    key: option.key,
    tags: Array.isArray(option.tags) ? [...option.tags] : [],
  };
}

export function stableSerialize(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "bigint") return `"bigint:${value.toString()}"`;
  if (value instanceof Date) return `"Date:${value.toISOString()}"`;
  if (value instanceof RegExp) return `"RegExp:${value.toString()}"`;
  if (value instanceof Uint8Array) {
    let hex = "";
    for (let i = 0; i < value.length; i++) {
      hex += value[i].toString(16).padStart(2, "0");
    }
    return `"Uint8Array:${hex}"`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value as Record<string, unknown>).sort();
    const entries: string[] = [];
    for (const key of keys) {
      const v = (value as Record<string, unknown>)[key];
      if (v === undefined) continue;
      entries.push(`${JSON.stringify(key)}:${stableSerialize(v)}`);
    }
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(String(value));
}

export function buildModelCacheKey(
  table: string,
  action: string,
  args: unknown,
  customKey?: string,
  shardId: string | null = null,
): string {
  if (customKey) {
    return shardId !== null ? `shard=${shardId}:${customKey}` : customKey;
  }
  const scope = shardId !== null ? `shard=${shardId}:` : "";
  return `xansql:${scope}${table}:${action}:${stableSerialize(args ?? {})}`;
}

function collectWhereTags(
  model: Model,
  where: unknown,
  tags: Set<string>,
  visited = new WeakSet<object>(),
): void {
  if (!where || typeof where !== "object") return;
  if (visited.has(where as object)) return;
  visited.add(where as object);

  if (Array.isArray(where)) {
    for (const item of where) {
      collectWhereTags(model, item, tags, visited);
    }
    return;
  }

  if (!isPlainObject(where)) return;

  for (const [key, val] of Object.entries(where)) {
    if (key === "OR" || key === "AND" || key === "NOT") {
      collectWhereTags(model, val, tags, visited);
      continue;
    }
    const field = model.schema[key];
    if (!field) continue;
    if (isOneField(field) || isManyField(field)) {
      const targetModel = resolveRelationModel(model, field.schema);
      tags.add(targetModel.table);
      collectWhereTags(targetModel, val, tags, visited);
    }
  }
}

function collectSelectTags(
  model: Model,
  select: unknown,
  tags: Set<string>,
  visited = new WeakSet<object>(),
): void {
  if (!isPlainObject(select)) return;
  if (visited.has(select)) return;
  visited.add(select);

  for (const [key, val] of Object.entries(select)) {
    if (!val) continue;
    const field = model.schema[key];
    if (!field) continue;
    if (isOneField(field) || isManyField(field)) {
      const targetModel = resolveRelationModel(model, field.schema);
      tags.add(targetModel.table);
      if (isPlainObject(val)) {
        collectSelectTags(targetModel, val, tags, visited);
      }
    }
  }
}

function collectOrderTags(
  model: Model,
  order: unknown,
  tags: Set<string>,
  visited = new WeakSet<object>(),
): void {
  if (!isPlainObject(order)) return;
  if (visited.has(order)) return;
  visited.add(order);

  for (const [key, val] of Object.entries(order)) {
    const field = model.schema[key];
    if (!field) continue;
    if (isOneField(field) && isPlainObject(val)) {
      const targetModel = resolveRelationModel(model, field.schema);
      tags.add(targetModel.table);
      collectOrderTags(targetModel, val, tags, visited);
    }
  }
}

export function collectModelTables(
  model: Model,
  args?: Record<string, unknown>,
): Set<string> {
  const rawTables = new Set<string>([model.table]);
  if (args) {
    collectWhereTags(model, args.where, rawTables);
    collectSelectTags(model, args.select, rawTables);
    collectOrderTags(model, args.order, rawTables);
  }
  return rawTables;
}

export function collectModelCacheTags(
  model: Model,
  args: Record<string, unknown> | undefined,
  extraTags: string[] = [],
  shardId: string | null = null,
): string[] {
  const rawTables = collectModelTables(model, args);

  const tags = new Set<string>();
  if (shardId !== null) {
    tags.add(`shard:${shardId}`);
  }

  for (const t of rawTables) {
    tags.add(t);
    if (shardId !== null) {
      tags.add(`shard:${shardId}:${t}`);
    }
  }

  for (const tag of extraTags) {
    tags.add(tag);
    if (shardId !== null) {
      tags.add(`shard:${shardId}:${tag}`);
    }
  }

  return [...tags];
}

function cloneCacheValue<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
}

type MemoryEntry = {
  value: unknown;
  expiresAt: number | null;
  tags: string[];
};

export class XansqlCache {
  #memory = new Map<string, MemoryEntry>();
  #tagKeys = new Map<string, Set<string>>();
  #keyTags = new Map<string, string[]>();
  #config?: XansqlCacheConfig;
  #models: ReadonlyMap<string, Model>;
  #maxEntries: number;
  #adapter?: XansqlCacheAdapter;

  constructor(
    config?: XansqlCacheConfig,
    models: ReadonlyMap<string, Model> = new Map(),
    isClientBridge = false,
  ) {
    this.#models = models;
    if (config && !isClientBridge) {
      this.#config = config;
    }
    this.#maxEntries = Math.max(1, config?.maxEntries ?? DEFAULT_MAX_ENTRIES);
    this.#adapter = config?.adapter;
  }

  get enabled(): boolean {
    return Boolean(this.#config);
  }

  #linkTags(key: string, tags: string[]): void {
    this.#unlinkTags(key);
    this.#keyTags.set(key, tags);
    for (const tag of tags) {
      let set = this.#tagKeys.get(tag);
      if (!set) {
        set = new Set();
        this.#tagKeys.set(tag, set);
      }
      set.add(key);
    }
  }

  #unlinkTags(key: string): void {
    const oldTags = this.#keyTags.get(key);
    if (!oldTags) return;
    for (const tag of oldTags) {
      const set = this.#tagKeys.get(tag);
      if (set) {
        set.delete(key);
        if (set.size === 0) {
          this.#tagKeys.delete(tag);
        }
      }
    }
    this.#keyTags.delete(key);
  }

  async get<T = unknown>(
    key: string,
  ): Promise<{ hit: true; value: T } | { hit: false }> {
    if (this.#adapter) {
      const raw = await this.#adapter.get(key);
      if (raw === undefined || raw === null) {
        return { hit: false };
      }
      const unwrapped =
        typeof raw === "object" &&
        raw !== null &&
        (raw as { __xanCache?: unknown }).__xanCache === true
          ? (raw as { value: T }).value
          : (raw as T);
      return { hit: true, value: cloneCacheValue(unwrapped) };
    }

    const entry = this.#memory.get(key);
    if (!entry) {
      return { hit: false };
    }
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      this.#memory.delete(key);
      this.#unlinkTags(key);
      return { hit: false };
    }

    // Refresh LRU order
    this.#memory.delete(key);
    this.#memory.set(key, entry);
    return { hit: true, value: cloneCacheValue(entry.value as T) };
  }

  async set(
    key: string,
    value: unknown,
    ttlMs: number | undefined,
    tags: string[],
  ): Promise<void> {
    const cloned = cloneCacheValue(value);
    const normalizedTtl =
      typeof ttlMs === "number" && Number.isFinite(ttlMs) && ttlMs > 0
        ? ttlMs
        : undefined;

    this.#linkTags(key, tags);

    if (this.#adapter) {
      await this.#adapter.set(
        key,
        { __xanCache: true, value: cloned },
        normalizedTtl,
      );
      return;
    }

    if (this.#memory.has(key)) {
      this.#memory.delete(key);
    } else if (this.#memory.size >= this.#maxEntries) {
      const oldestKey = this.#memory.keys().next().value;
      if (oldestKey !== undefined) {
        this.#memory.delete(oldestKey);
        this.#unlinkTags(oldestKey);
      }
    }

    const expiresAt =
      normalizedTtl !== undefined ? Date.now() + normalizedTtl : null;
    this.#memory.set(key, { value: cloned, expiresAt, tags });
  }

  async delete(key: string): Promise<boolean> {
    const hadKey = this.#keyTags.has(key) || this.#memory.has(key);
    this.#unlinkTags(key);
    if (this.#adapter) {
      await this.#adapter.delete?.(key);
      return hadKey;
    }
    return this.#memory.delete(key) || hadKey;
  }

  async invalidateTags(tags: string[]): Promise<number> {
    const keysToDelete = new Set<string>();
    for (const tag of tags) {
      const keys = this.#tagKeys.get(tag);
      if (!keys) continue;
      for (const k of keys) {
        keysToDelete.add(k);
      }
    }

    let deleted = 0;
    for (const key of keysToDelete) {
      if (await this.delete(key)) {
        deleted++;
      }
    }
    return deleted;
  }

  purgeExpired(): number {
    if (this.#adapter) return 0;
    const now = Date.now();
    let purged = 0;
    for (const [key, entry] of this.#memory.entries()) {
      if (entry.expiresAt !== null && now >= entry.expiresAt) {
        this.#memory.delete(key);
        this.#unlinkTags(key);
        purged++;
      }
    }
    return purged;
  }

  async clear(tagOrKey?: string): Promise<number> {
    if (tagOrKey !== undefined) {
      if (this.#tagKeys.has(tagOrKey)) {
        return this.invalidateTags([tagOrKey]);
      }
      return (await this.delete(tagOrKey)) ? 1 : 0;
    }

    const count = Math.max(this.#memory.size, this.#keyTags.size);
    this.#memory.clear();
    this.#tagKeys.clear();
    this.#keyTags.clear();
    await this.#adapter?.clear?.();
    return count;
  }

  #resolveCacheModelTable(
    target: XansqlCachePurgeTarget | (new () => XansqlCachePurgeTarget),
  ): string | null {
    if (typeof target === "function") {
      for (const model of this.#models.values()) {
        if (model instanceof target) {
          return model.table;
        }
      }
      const instance = new target();
      return typeof instance.table === "string" ? instance.table : null;
    }
    return typeof target.table === "string" ? target.table : null;
  }

  async clearCache(
    tagOrKey?: string,
    shardId: string | null = null,
  ): Promise<void> {
    if (!this.enabled) return;
    if (tagOrKey !== undefined && shardId !== null) {
      await this.clear(`shard:${shardId}:${tagOrKey}`);
      return;
    }
    await this.clear(tagOrKey);
  }

  async invalidateTableTags(
    tables: string[],
    shardId: string | null = null,
  ): Promise<number> {
    if (!this.enabled || tables.length === 0) return 0;
    const scoped =
      shardId !== null
        ? tables.map((t) => `shard:${shardId}:${t}`)
        : tables;
    return this.invalidateTags(scoped);
  }

  async purgeCache(
    options?: XansqlCachePurgeOptions,
    resolveShardId?: (key: string | number) => Promise<string | null>,
  ): Promise<number> {
    if (!this.enabled) return 0;

    if (!options || options.all) {
      return this.clear();
    }

    let purged = 0;

    if (options.expiredOnly) {
      purged += this.purgeExpired();
    }

    let targetShardId: string | null = null;
    if (options.shard !== undefined) {
      targetShardId = resolveShardId
        ? await resolveShardId(options.shard)
        : String(options.shard);
    }

    const keys = [
      ...(options.key ? [options.key] : []),
      ...(options.keys ?? []),
    ];
    for (const key of keys) {
      if (targetShardId !== null) {
        if (await this.delete(`shard=${targetShardId}:${key}`)) {
          purged++;
        }
      } else {
        if (await this.delete(key)) {
          purged++;
        }
        purged += await this.invalidateTags([`__key:${key}`]);
      }
    }

    const rawTags = new Set<string>([
      ...(options.tag ? [options.tag] : []),
      ...(options.tags ?? []),
      ...(options.table ? [options.table] : []),
      ...(options.tables ?? []),
    ]);

    const modelTargets = [
      ...(options.model ? [options.model] : []),
      ...(options.models ?? []),
    ];
    for (const target of modelTargets) {
      const table = this.#resolveCacheModelTable(target);
      if (table) rawTags.add(table);
    }

    const tags = new Set<string>();
    if (targetShardId !== null) {
      if (rawTags.size === 0 && keys.length === 0 && !options.expiredOnly) {
        tags.add(`shard:${targetShardId}`);
      } else {
        for (const t of rawTags) {
          tags.add(`shard:${targetShardId}:${t}`);
        }
      }
    } else {
      for (const t of rawTags) {
        tags.add(t);
      }
    }

    if (tags.size > 0) {
      purged += await this.invalidateTags([...tags]);
    }

    return purged;
  }

  async runCachedModelRead<R>(
    model: Model,
    action: string,
    args: Record<string, unknown> | undefined,
    cacheOption: XansqlCacheOption | undefined,
    bypassCache: boolean,
    shardId: string | null,
    execute: () => Promise<R>,
  ): Promise<R> {
    if (!this.enabled) {
      return execute();
    }

    const normalized = normalizeCacheOption(cacheOption, this.#config);
    if (!normalized || bypassCache) {
      return execute();
    }

    const keyArgs = args ? { ...args } : {};
    delete keyArgs.cache;
    delete keyArgs.debug;
    delete keyArgs.shard;

    const key = buildModelCacheKey(
      model.table,
      action,
      keyArgs,
      normalized.key,
      shardId,
    );
    const hit = await this.get<R>(key);
    if (hit.hit) {
      return hit.value;
    }

    const result = await execute();
    const extraTags = normalized.key
      ? [...normalized.tags, `__key:${normalized.key}`]
      : normalized.tags;
    const tags = collectModelCacheTags(model, args, extraTags, shardId);
    await this.set(key, result, normalized.ttl, tags);
    return result;
  }
}
