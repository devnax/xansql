import type { AsyncLocalStorage } from "node:async_hooks";
import { XansqlBridge } from "./bridge.js";
import { XansqlCache } from "./cache/index.js";
import { XansqlError } from "./XansqlError.js";
import {
  XansqlRealtime,
  type RealtimeReadAction,
  type RealtimeWriteAction,
} from "./realtime/index.js";
import { XansqlShards } from "./shard/index.js";
import {
  createTableStatements,
  dropTablesStatements,
  snapshotFromModels,
  sortTablesByDependency,
} from "./cli/sql/snapshot.js";
import type { Dialect, DialectResult, DialectRow } from "./dialect/types.js";
import Model from "./model/Model.js";
import {
  SqlParamBag,
  escapeStringLiteral,
  quoteIdent,
} from "./model/build/sqlUtils.js";
import { attachModelDb, findPrimaryKeyColumn } from "./model/registry.js";
import type {
  XansqlBridgeAction,
  XansqlCacheOption,
  XansqlCachePurgeOptions,
  XansqlConfig,
  XansqlQueryLog,
  XansqlQueryOptions,
  XansqlRealtimeQueryOption,
  XansqlReplicaStrategy,
  XansqlReplicaSyncOptions,
  XansqlShardKey,
  XansqlTransactionOptions,
} from "./types.js";
import { parseSqlMeta } from "./utils/sqlParser.js";
import { XansqlIdleManager } from "./utils/idleManager.js";

export type {
  XansqlAfterHook,
  XansqlBeforeHook,
  XansqlBridgeAction,
  XansqlBridgeAuthMeta,
  XansqlCacheAdapter,
  XansqlCacheConfig,
  XansqlCacheOption,
  XansqlCachePurgeOptions,
  XansqlCachePurgeTarget,
  XansqlConfig,
  XansqlHooks,
  XansqlMigrationsConfig,
  XansqlModelHookAction,
  XansqlModelHookContext,
  XansqlQueryLog,
  XansqlQueryOptions,
  XansqlRealtimeAdapter,
  XansqlRealtimeConfig,
  XansqlRealtimeEvent,
  XansqlRealtimeQueryOption,
  XansqlRealtimeTransport,
  XansqlReplicaConfig,
  XansqlReplicaStrategy,
  XansqlReplicaSyncOptions,
  XansqlShardKey,
  XansqlShardStrategy,
  XansqlShardsConfig,
  XansqlTransactionOptions,
} from "./types.js";

export const XANSQL_INSTANCE = Symbol.for("xansql.instance");

type PendingReplicaWrite = {
  sql: string;
  params?: unknown[];
};

type PendingRealtimeWrite = {
  table: string;
  action: RealtimeWriteAction;
};

type TxContext = {
  dialect: Dialect;
  shardId: string | null;
  depth: number;
  writes: PendingReplicaWrite[];
  cacheInvalidations: Set<string>;
  realtimeWrites: PendingRealtimeWrite[];
};

const REPLICABLE_ACTIONS = new Set([
  "INSERT",
  "UPDATE",
  "DELETE",
  "REPLACE",
  "CREATE",
  "ALTER",
  "DROP",
  "TRUNCATE",
]);

function isReadOnlySql(sql: string): boolean {
  const { action } = parseSqlMeta(sql);
  if (action !== "SELECT") return false;

  const stripped = sql.replace(/'(?:''|[^'])*'/g, "''");
  if (/\bFOR\s+(?:UPDATE|SHARE|NO\s+KEY\s+UPDATE|KEY\s+SHARE)\b/i.test(stripped)) {
    return false;
  }
  if (/\bLOCK\s+IN\s+SHARE\s+MODE\b/i.test(stripped)) {
    return false;
  }
  if (/^\s*WITH\b/i.test(stripped) && /\b(INSERT|UPDATE|DELETE|MERGE|REPLACE)\b/i.test(stripped)) {
    return false;
  }
  return true;
}

function isReplicableWriteSql(sql: string): boolean {
  const { action } = parseSqlMeta(sql);
  if (REPLICABLE_ACTIONS.has(action)) return true;
  if (action === "SELECT" && !isReadOnlySql(sql)) {
    const stripped = sql.replace(/'(?:''|[^'])*'/g, "''");
    return /^\s*WITH\b/i.test(stripped);
  }
  return false;
}

async function createTxStorage(): Promise<AsyncLocalStorage<TxContext> | null> {
  if (typeof window !== "undefined") return null;
  const hooksPkg = "node:async_hooks";
  const { AsyncLocalStorage: ALS } = (await import(
    /* @vite-ignore */ hooksPkg
  )) as typeof import("node:async_hooks");
  return new ALS<TxContext>();
}

class Xansql {
  readonly [XANSQL_INSTANCE] = true;
  #models = new Map<string, Model>();
  #config: XansqlConfig;
  #replicas: Dialect[] = [];
  #replicaStrategy: XansqlReplicaStrategy = "round-robin";
  #replicaFallback = true;
  #replicaSync = false;
  #replicaSyncRetries = 2;
  #replicaStrictSync = false;
  #replicaCursor = 0;
  #unhealthyReplicas = new Set<number>();
  #syncQueue: Promise<void> = Promise.resolve();
  #txStorage: AsyncLocalStorage<TxContext> | null = null;
  #txStoragePromise: Promise<AsyncLocalStorage<TxContext> | null> | null = null;
  #fallbackTxDepth = 0;
  #fallbackTxShardId: string | null = null;
  #fallbackTxWrites: PendingReplicaWrite[] = [];
  #fallbackCacheInvalidations = new Set<string>();
  #fallbackRealtimeWrites: PendingRealtimeWrite[] = [];
  #cache: XansqlCache;
  #shards: XansqlShards;
  #bridge: XansqlBridge;
  #idle: XansqlIdleManager;
  #realtime: XansqlRealtime;

  constructor(config: XansqlConfig) {
    const isServer = typeof window === "undefined";
    if (isServer && !config.dialect && !config.shards) {
      throw new XansqlError(
        "Xansql requires either dialect or shards on the server.",
        { code: "CONFIG_ERROR" },
      );
    }

    let isClientBridge = false;
    if (!isServer && !config.dialect && !config.shards) {
      if (!config.bridge?.basepath) {
        throw new Error(
          "Xansql requires either a dialect or bridge.basepath on the client.",
        );
      }

      isClientBridge = true;
      this.#config = {
        ...config,
        dialect: {
          engine: config.bridge.engine ?? "mysql",
          supportsTransactions: false,
          execute: async () => {
            throw new Error(
              "Raw SQL execution is disabled in the browser bridge. Use Model methods instead.",
            );
          },
        },
      };
    } else if (!isServer && !config.dialect && config.shards) {
      if (!config.bridge?.basepath) {
        throw new Error(
          "Xansql requires either a dialect or bridge.basepath on the client.",
        );
      }
      isClientBridge = true;
      this.#config = {
        ...config,
        dialect: {
          engine: config.bridge.engine ?? "mysql",
          supportsTransactions: false,
          execute: async () => {
            throw new Error(
              "Raw SQL execution is disabled in the browser bridge. Use Model methods instead.",
            );
          },
        },
      };
    } else {
      this.#config = { ...config };
    }

    if (config.replicas && this.#config.dialect && !isClientBridge) {
      const normalized = Array.isArray(config.replicas)
        ? { read: config.replicas }
        : config.replicas;

      const primaryEngine = this.#config.dialect.engine;
      for (const replica of normalized.read) {
        if (replica.engine !== primaryEngine) {
          throw new Error(
            `Replica engine "${replica.engine}" does not match primary dialect engine "${primaryEngine}".`,
          );
        }
      }

      this.#replicas = [...normalized.read];
      this.#replicaStrategy = normalized.strategy ?? "round-robin";
      this.#replicaFallback = normalized.fallbackToPrimary ?? true;
      this.#replicaSync = Boolean(normalized.sync);
      this.#replicaSyncRetries = Math.max(
        0,
        Math.floor(normalized.syncRetries ?? 2),
      );
      this.#replicaStrictSync = Boolean(normalized.strictSync);
    }

    this.#shards = new XansqlShards(
      config.shards,
      this.#config.dialect,
      isClientBridge,
    );

    this.#cache = new XansqlCache(config.cache, this.#models, isClientBridge);

    this.#realtime = new XansqlRealtime(
      config.realtime,
      this.#models,
      isClientBridge,
      (shard, fn) => this.runWithShard(shard, fn),
      () => Boolean(this.#config.bridge?.authorized),
      () => this.#config.bridge?.basepath,
    );

    this.#bridge = new XansqlBridge(
      () => this.#config,
      this.#models,
      isClientBridge,
      {
        getRealtime: () => this.#realtime,
        onSubscribe: async (modelName, args) => {
          const queryArgs = (args?.queryArgs ?? {}) as Record<string, unknown>;
          const shardArg = queryArgs.shard as XansqlShardKey | undefined;
          let shardId: string | null = null;
          if (shardArg !== undefined || this.#shards.hasShards) {
            const resolved = await this.#shards.resolve(shardArg);
            shardId = resolved.shardId;
          }
          return this.#realtime.registerRemoteSubscription({
            clientId: String(args?.clientId ?? ""),
            subscriptionId:
              typeof args?.subscriptionId === "string"
                ? args.subscriptionId
                : undefined,
            modelName,
            action: (args?.queryAction ?? "find") as RealtimeReadAction,
            queryArgs,
            id: args?.id as number | string | undefined,
            shardId,
            bucket: typeof args?.bucket === "string" ? args.bucket : undefined,
            transport:
              args?.transport === "ws" || args?.transport === "sse"
                ? args.transport
                : undefined,
          });
        },
        onUnsubscribe: (args) =>
          this.#realtime.unsubscribeById(String(args?.subscriptionId ?? "")),
      },
    );

    this.#idle = new XansqlIdleManager(
      isClientBridge ? undefined : config.idleTimeout,
    );

    if (
      !isClientBridge &&
      this.#realtime.enabled &&
      this.#realtime.transport === "ws" &&
      this.#realtime.config.port !== undefined
    ) {
      void this.#realtime.ensureAutoWsServer();
    }
  }

  get isBridgeClient(): boolean {
    return this.#bridge.isClientBridge;
  }

  get hasFileStorage(): boolean {
    return this.#bridge.hasFileStorage;
  }

  get hasRealtime(): boolean {
    return this.#realtime.enabled;
  }

  assertRealtimeEnabled(): void {
    this.#realtime.assertEnabled();
  }

  get inTransaction(): boolean {
    return Boolean(this.#txStorage?.getStore()) || this.#fallbackTxDepth > 0;
  }

  get hasReplicaSync(): boolean {
    return this.#replicaSync && this.#replicas.length > 0;
  }

  get replicaCount(): number {
    return this.#replicas.length;
  }

  get config(): Readonly<XansqlConfig & { dialect: Dialect }> {
    const activeDialect =
      this.#txStorage?.getStore()?.dialect ??
      this.#shards.getActiveDialect() ??
      this.#config.dialect;
    if (activeDialect === this.#config.dialect) {
      return this.#config as any;
    }
    return {
      ...this.#config,
      dialect: activeDialect,
    } as any;
  }

  get models(): ReadonlyMap<string, Model> {
    return this.#models;
  }

  async callBridge<R = unknown>(
    model: string,
    action: XansqlBridgeAction,
    args?: unknown,
  ): Promise<R> {
    return this.#bridge.call<R>(model, action, args);
  }

  async uploadFile(file: File): Promise<string> {
    return this.#bridge.uploadFile(file);
  }

  async deleteFile(id: string): Promise<void> {
    return this.#bridge.deleteFile(id);
  }

  async attachWebSocket(
    target: any,
    options?: { path?: string },
  ) {
    return this.#realtime.attachWebSocket(target, options);
  }

  async emitRealtime(
    bucketOrTable: string,
    shard?: XansqlShardKey,
  ): Promise<void> {
    let shardId = this.#shards.getActiveShardId();
    if (shard !== undefined) {
      const resolved = await this.#shards.resolve(shard);
      shardId = resolved.shardId;
    }
    await this.#realtime.emit(bucketOrTable, shardId);
  }

  unsubscribeRealtime(bucketOrAll?: string): number {
    return this.#realtime.unsubscribe(bucketOrAll);
  }

  subscribeRealtimeLocal(
    model: Model,
    action: RealtimeReadAction,
    queryArgs: Record<string, unknown>,
    id: number | string | undefined,
    shard: XansqlShardKey | undefined,
    option: XansqlRealtimeQueryOption<any>,
  ): () => void {
    const activeShardId =
      shard !== undefined
        ? this.#shards.getActiveShardId() ?? String(shard)
        : this.#shards.getActiveShardId();
    return this.#realtime.subscribeLocal({
      model,
      action,
      queryArgs,
      id,
      shardId: activeShardId,
      option,
    });
  }

  async subscribeRealtimeClient(
    modelName: string,
    queryAction: RealtimeReadAction,
    queryArgs: Record<string, unknown>,
    id: number | string | undefined,
    option: XansqlRealtimeQueryOption<any>,
  ): Promise<() => void> {
    return this.#realtime.subscribeClient(
      (model, action, args) => this.#bridge.call(model, action, args),
      {
        modelName,
        queryAction,
        queryArgs,
        id,
        option,
      },
    );
  }

  async notifyRealtimeWrite(
    table: string,
    action: "create" | "update" | "delete",
  ): Promise<void> {
    if (!this.#realtime.enabled) return;

    const store = this.#txStorage?.getStore();
    if (store) {
      store.realtimeWrites.push({ table, action });
      return;
    }

    if (this.#fallbackTxDepth > 0) {
      this.#fallbackRealtimeWrites.push({ table, action });
      return;
    }

    await this.#realtime.onTablesChanged(
      [{ table, action }],
      this.#shards.getActiveShardId(),
    );
  }

  async serve(request: Request) {
    return this.#bridge.serve(request);
  }

  withShard<T>(
    key: XansqlShardKey | null | undefined,
    fn: () => T,
  ): T {
    return this.#shards.withShard(key, fn);
  }

  getShard(): XansqlShardKey | undefined {
    const txShard = this.#txStorage?.getStore()?.shardId;
    if (txShard !== undefined && txShard !== null) return txShard;
    return this.#shards.getActiveShardKey();
  }

  async runWithShard<T>(
    shard: XansqlShardKey | undefined,
    fn: () => Promise<T>,
  ): Promise<T> {
    const txStore = this.#txStorage?.getStore();
    if (txStore) {
      if (shard !== undefined) {
        const resolved = await this.#shards.resolve(shard);
        if (resolved.shardId !== txStore.shardId) {
          throw new XansqlError(
            `Cannot switch to shard "${String(shard)}" inside a transaction pinned to shard "${txStore.shardId ?? "default"}".`,
            { code: "SHARD_ERROR" },
          );
        }
      }
      return fn();
    }

    if (shard === undefined && !this.#shards.hasShards) {
      return fn();
    }

    return this.#shards.runWithResolvedShard(shard, () => fn());
  }

  async clearCache(tagOrKey?: string): Promise<void> {
    return this.#cache.clearCache(tagOrKey, this.#shards.getActiveShardId());
  }

  async purgeCache(options?: XansqlCachePurgeOptions): Promise<number> {
    return this.#cache.purgeCache(options, async (key) => {
      const resolved = await this.#shards.resolve(key);
      return resolved.shardId;
    });
  }

  async invalidateCacheTags(tags: string[]): Promise<void> {
    if (!this.#cache.enabled || tags.length === 0) return;

    const store = this.#txStorage?.getStore();
    if (store) {
      for (const tag of tags) store.cacheInvalidations.add(tag);
      return;
    }

    if (this.#fallbackTxDepth > 0) {
      for (const tag of tags) this.#fallbackCacheInvalidations.add(tag);
      return;
    }

    await this.#cache.invalidateTableTags(tags, this.#shards.getActiveShardId());
  }

  async runCachedModelRead<R>(
    model: Model,
    action: string,
    args: Record<string, unknown> | undefined,
    cacheOption: XansqlCacheOption | undefined,
    bypassCache: boolean,
    execute: () => Promise<R>,
  ): Promise<R> {
    return this.#cache.runCachedModelRead(
      model,
      action,
      args,
      cacheOption,
      bypassCache || this.inTransaction,
      this.#shards.getActiveShardId(),
      execute,
    );
  }

  async #getTxStorage(): Promise<AsyncLocalStorage<TxContext> | null> {
    if (this.#txStorage) return this.#txStorage;
    if (typeof window !== "undefined") return null;
    if (!this.#txStoragePromise) {
      this.#txStoragePromise = createTxStorage().then((als) => {
        this.#txStorage = als;
        return als;
      });
    }
    return this.#txStoragePromise;
  }

  getReplicaStatus(): {
    index: number;
    engine: Dialect["engine"];
    healthy: boolean;
  }[] {
    return this.#replicas.map((replica, index) => ({
      index,
      engine: replica.engine,
      healthy: !this.#unhealthyReplicas.has(index),
    }));
  }

  #pickHealthyReplica(): {
    dialect: Dialect;
    index: number;
  } | null {
    const candidates: number[] = [];
    for (let i = 0; i < this.#replicas.length; i++) {
      if (!this.#unhealthyReplicas.has(i)) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) return null;

    if (this.#replicaStrategy === "random") {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      return { dialect: this.#replicas[pick], index: pick };
    }

    for (let offset = 0; offset < this.#replicas.length; offset++) {
      const idx = (this.#replicaCursor + offset) % this.#replicas.length;
      if (!this.#unhealthyReplicas.has(idx)) {
        this.#replicaCursor = (idx + 1) % this.#replicas.length;
        return { dialect: this.#replicas[idx], index: idx };
      }
    }
    return null;
  }

  async #executeReplicaWriteWithRetry(
    replica: Dialect,
    replicaIndex: number,
    sql: string,
    params?: unknown[],
  ): Promise<void> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.#replicaSyncRetries; attempt++) {
      try {
        await this.#idle.runWithDialect(replica, () =>
          replica.execute(sql, params),
        );
        return;
      } catch (err) {
        lastError = err;
        if (attempt < this.#replicaSyncRetries) {
          await new Promise((resolve) =>
            setTimeout(resolve, 15 * (attempt + 1)),
          );
        }
      }
    }
    throw lastError;
  }

  async #replayWritesToReplicas(writes: PendingReplicaWrite[]): Promise<void> {
    if (this.#replicas.length === 0 || writes.length === 0) return;

    const run = async (): Promise<void> => {
      let firstError: unknown;
      let hasFailure = false;

      await Promise.all(
        this.#replicas.map(async (replica, replicaIndex) => {
          if (this.#unhealthyReplicas.has(replicaIndex)) return;

          for (const write of writes) {
            try {
              await this.#executeReplicaWriteWithRetry(
                replica,
                replicaIndex,
                write.sql,
                write.params,
              );
            } catch (error) {
              this.#unhealthyReplicas.add(replicaIndex);
              if (!hasFailure) {
                hasFailure = true;
                firstError = error;
              }
              await this.#config.hooks?.onReplicaSyncError?.({
                error,
                sql: write.sql,
                params: write.params,
                replicaIndex,
              });
              break;
            }
          }
        }),
      );

      if (hasFailure && this.#replicaStrictSync) {
        throw firstError;
      }
    };

    const task = this.#syncQueue.then(run, run);
    this.#syncQueue = task.catch(() => {});
    await task;
  }

  async #replayToReplicas(sql: string, params?: unknown[]): Promise<void> {
    await this.#replayWritesToReplicas([{ sql, params }]);
  }

  async replicateWrite(sql: string, params?: unknown[]): Promise<void> {
    if (!this.hasReplicaSync) return;

    const store = this.#txStorage?.getStore();
    if (store) {
      store.writes.push({ sql, params });
      return;
    }

    if (this.#fallbackTxDepth > 0) {
      this.#fallbackTxWrites.push({ sql, params });
      return;
    }

    await this.#replayToReplicas(sql, params);
  }

  model<SClass extends Model>(Schema: new () => SClass): SClass {
    const model = new Schema();
    if (this.#config.tablePrefix) {
      model.table = `${this.#config.tablePrefix}${model.table}`;
    }
    attachModelDb(model, this);
    this.#models.set(model.table, model);
    return model;
  }

  async query<R = DialectRow>(
    sql: string,
    paramsOrOptions?: unknown[] | boolean | XansqlQueryOptions,
    debugOrOptions?: boolean | XansqlQueryOptions,
  ): Promise<DialectResult<R>> {
    const params = Array.isArray(paramsOrOptions) ? paramsOrOptions : undefined;
    const rawOpts = Array.isArray(paramsOrOptions)
      ? debugOrOptions
      : paramsOrOptions;

    const optDebug =
      typeof rawOpts === "boolean" ? rawOpts : rawOpts?.debug;
    const forcePrimary =
      typeof rawOpts === "object" && rawOpts !== null
        ? Boolean(rawOpts.primary)
        : false;
    const skipReplicaSync =
      typeof rawOpts === "object" && rawOpts !== null
        ? Boolean(rawOpts.skipReplicaSync)
        : false;
    const explicitShard =
      typeof rawOpts === "object" && rawOpts !== null
        ? rawOpts.shard
        : undefined;
    const activeDebug = optDebug ?? this.#config.debug;

    const { hooks } = this.#config;
    const rewritten = await hooks?.beforeQuery?.(sql, params);
    const activeSql = typeof rewritten === "string" ? rewritten : sql;

    const txStore = this.#txStorage?.getStore();
    const txDialect = txStore?.dialect;
    let activeShardId: string | null = txStore?.shardId ?? null;
    let baseDialect: Dialect;

    if (txDialect) {
      if (explicitShard !== undefined) {
        const requested = await this.#shards.resolve(explicitShard);
        if (requested.shardId !== txStore.shardId) {
          throw new XansqlError(
            `Cannot target shard "${String(explicitShard)}" inside a transaction pinned to shard "${txStore.shardId ?? "default"}".`,
            { code: "SHARD_ERROR" },
          );
        }
      }
      baseDialect = txDialect;
    } else if (explicitShard !== undefined || this.#shards.hasShards) {
      const resolved = await this.#shards.resolve(explicitShard);
      activeShardId = resolved.shardId;
      baseDialect = resolved.dialect;
    } else {
      baseDialect = this.config.dialect;
    }

    const pickedReplica =
      !txDialect &&
      !this.inTransaction &&
      activeShardId === null &&
      !forcePrimary &&
      this.#replicas.length > 0 &&
      isReadOnlySql(activeSql)
        ? this.#pickHealthyReplica()
        : null;

    let targetDialect = txDialect
      ? txDialect
      : pickedReplica
        ? pickedReplica.dialect
        : baseDialect;
    let role: "primary" | "replica" = pickedReplica ? "replica" : "primary";

    const start = performance.now();
    let result!: DialectResult;
    try {
      result = await this.#idle.runWithDialect(targetDialect, () =>
        targetDialect.execute(activeSql, params),
      );
    } catch (error) {
      if (role === "replica" && this.#replicaFallback) {
        try {
          role = "primary";
          targetDialect = baseDialect;
          result = await this.#idle.runWithDialect(baseDialect, () =>
            baseDialect.execute(activeSql, params),
          );
        } catch (primaryError) {
          await hooks?.onError?.(primaryError, activeSql, params);
          throw primaryError;
        }
      } else {
        await hooks?.onError?.(error, activeSql, params);
        throw error;
      }
    }

    if (
      role === "primary" &&
      this.hasReplicaSync &&
      activeShardId === null &&
      !skipReplicaSync &&
      isReplicableWriteSql(activeSql)
    ) {
      await this.replicateWrite(activeSql, params);
    }

    const afterResult = await hooks?.afterQuery?.(activeSql, result, params);
    const finalResult = afterResult ?? result;

    if (activeDebug) {
      const log: XansqlQueryLog = {
        sql: activeSql,
        ...(params && params.length > 0 ? { params } : {}),
        durationMs: performance.now() - start,
        engine: targetDialect.engine,
        role,
      };
      if (typeof activeDebug === "function") {
        activeDebug(log);
      } else {
        const paramSuffix =
          params && params.length > 0 ? ` ${JSON.stringify(params)}` : "";
        console.log(
          `[xansql:${log.engine}:${role}] (${log.durationMs.toFixed(2)}ms) ${log.sql}${paramSuffix}`,
        );
      }
    }

    return finalResult as DialectResult<R>;
  }

  async transaction<T>(
    fn: () => Promise<T>,
    options?: XansqlTransactionOptions,
  ): Promise<T> {
    const als = await this.#getTxStorage();
    const existing = als?.getStore();

    if (existing) {
      if (options?.shard !== undefined) {
        const requested = await this.#shards.resolve(options.shard);
        if (requested.shardId !== existing.shardId) {
          throw new XansqlError(
            `Cannot target shard "${String(options.shard)}" inside a transaction pinned to shard "${existing.shardId ?? "default"}".`,
            { code: "SHARD_ERROR" },
          );
        }
      }

      if (existing.dialect.supportsTransactions === false) {
        return fn();
      }

      const nextDepth = existing.depth + 1;
      const savepoint = `_xan_sp_${nextDepth}`;
      const childCtx: TxContext = {
        dialect: existing.dialect,
        shardId: existing.shardId,
        depth: nextDepth,
        writes: [],
        cacheInvalidations: new Set(),
        realtimeWrites: [],
      };
      await this.query(`SAVEPOINT ${savepoint}`);
      try {
        const result = await als!.run(childCtx, fn);
        await this.query(`RELEASE SAVEPOINT ${savepoint}`);
        existing.writes.push(...childCtx.writes);
        for (const tag of childCtx.cacheInvalidations) {
          existing.cacheInvalidations.add(tag);
        }
        existing.realtimeWrites.push(...childCtx.realtimeWrites);
        return result;
      } catch (error) {
        try {
          await this.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
          await this.query(`RELEASE SAVEPOINT ${savepoint}`);
        } catch {
          // ignore savepoint rollback failure when surfacing original error
        }
        throw error;
      }
    }

    return this.#shards.runWithResolvedShard(options?.shard, async (resolved) => {
      if (resolved.dialect.supportsTransactions === false) {
        return fn();
      }

      if (!als) {
        return this.#idle.runWithDialect(resolved.dialect, async () => {
          const isOuter = this.#fallbackTxDepth === 0;
          this.#fallbackTxDepth++;
          if (isOuter) {
            this.#fallbackTxShardId = resolved.shardId;
            this.#fallbackTxWrites = [];
            this.#fallbackCacheInvalidations.clear();
            this.#fallbackRealtimeWrites = [];
            await this.query("BEGIN");
          }
          try {
            const result = await fn();
            if (isOuter) {
              await this.query("COMMIT");
              const writes = this.#fallbackTxWrites;
              const invalidations = [...this.#fallbackCacheInvalidations];
              const rtWrites = this.#fallbackRealtimeWrites;
              const txShardId = this.#fallbackTxShardId;
              this.#fallbackTxWrites = [];
              this.#fallbackCacheInvalidations.clear();
              this.#fallbackRealtimeWrites = [];
              this.#fallbackTxShardId = null;
              if (txShardId === null) {
                await this.#replayWritesToReplicas(writes);
              }
              if (invalidations.length > 0) {
                await this.#cache.invalidateTableTags(invalidations, txShardId);
              }
              if (rtWrites.length > 0) {
                await this.#realtime.onTablesChanged(rtWrites, txShardId);
              }
            }
            return result;
          } catch (error) {
            if (isOuter) {
              this.#fallbackTxWrites = [];
              this.#fallbackCacheInvalidations.clear();
              this.#fallbackRealtimeWrites = [];
              this.#fallbackTxShardId = null;
              try {
                await this.query("ROLLBACK");
              } catch {
                // ignore rollback error when surfacing original failure
              }
            }
            throw error;
          } finally {
            this.#fallbackTxDepth--;
          }
        });
      }

      const runOuter = async (connDialect: Dialect): Promise<T> => {
        const outerCtx: TxContext = {
          dialect: connDialect,
          shardId: resolved.shardId,
          depth: 1,
          writes: [],
          cacheInvalidations: new Set(),
          realtimeWrites: [],
        };
        const result = await als.run(outerCtx, async () => {
          await this.query("BEGIN");
          try {
            const res = await fn();
            await this.query("COMMIT");
            return res;
          } catch (error) {
            outerCtx.writes = [];
            outerCtx.cacheInvalidations.clear();
            outerCtx.realtimeWrites = [];
            try {
              await this.query("ROLLBACK");
            } catch {
              // ignore rollback error when surfacing original failure
            }
            throw error;
          }
        });

        if (outerCtx.shardId === null) {
          await this.#replayWritesToReplicas(outerCtx.writes);
        }
        if (outerCtx.cacheInvalidations.size > 0) {
          await this.#cache.invalidateTableTags(
            [...outerCtx.cacheInvalidations],
            outerCtx.shardId,
          );
        }
        if (outerCtx.realtimeWrites.length > 0) {
          await this.#realtime.onTablesChanged(
            outerCtx.realtimeWrites,
            outerCtx.shardId,
          );
        }
        return result;
      };

      return this.#idle.runWithDialect(resolved.dialect, () => {
        if (resolved.dialect.withConnection) {
          return resolved.dialect.withConnection(runOuter);
        }

        return runOuter(resolved.dialect);
      });
    });
  }

  async syncReplicas(
    options: XansqlReplicaSyncOptions = {},
  ): Promise<{ synced: number; skipped: number; tables: number; rows: number }> {
    if (this.#replicas.length === 0) {
      return { synced: 0, skipped: 0, tables: 0, rows: 0 };
    }

    let targets: Array<{ index: number; replica: Dialect }>;
    if (options.index !== undefined) {
      if (
        !Number.isInteger(options.index) ||
        options.index < 0 ||
        options.index >= this.#replicas.length
      ) {
        throw new Error(
          `Invalid replica index ${options.index}. Available replicas: 0..${this.#replicas.length - 1}.`,
        );
      }
      targets = [{ index: options.index, replica: this.#replicas[options.index] }];
    } else {
      targets = this.#replicas.map((replica, index) => ({ index, replica }));
    }

    const primary = this.config.dialect;
    const engine = primary.engine;
    const snapshot = snapshotFromModels(this.#models, this.#config.tablePrefix);
    const orderedTables = sortTablesByDependency(
      Object.keys(snapshot),
      snapshot,
    );

    let synced = 0;
    let skipped = 0;
    let totalRowsCopied = 0;

    for (const { index: replicaIndex, replica } of targets) {
      // Fast SQLite online backup when both primary and replica are disk files
      if (
        primary.backupTo &&
        primary.filePath &&
        replica.filePath &&
        replica.filePath !== ":memory:"
      ) {
        const pathPkg = "node:path";
        const pathMod = await import(/* @vite-ignore */ pathPkg);
        const path = (pathMod.default ?? pathMod) as typeof import("node:path");
        const primaryAbs = path.resolve(primary.filePath);
        const replicaAbs = path.resolve(replica.filePath);
        if (primaryAbs === replicaAbs) {
          this.#unhealthyReplicas.delete(replicaIndex);
          skipped++;
          continue;
        }

        await this.#idle.closeDialect(replica);
        await this.#idle.runWithDialect(primary, () =>
          primary.backupTo!(replicaAbs),
        );
        this.#unhealthyReplicas.delete(replicaIndex);
        synced++;
        continue;
      }

      await this.#idle.runWithDialect(replica, async () => {
        if (orderedTables.length === 0) {
          this.#unhealthyReplicas.delete(replicaIndex);
          synced++;
          return;
        }

        const disableFkSql =
          engine === "mysql"
            ? "SET FOREIGN_KEY_CHECKS = 0;"
            : engine === "sqlite"
              ? "PRAGMA foreign_keys = OFF;"
              : null;
        const enableFkSql =
          engine === "mysql"
            ? "SET FOREIGN_KEY_CHECKS = 1;"
            : engine === "sqlite"
              ? "PRAGMA foreign_keys = ON;"
              : null;

        if (disableFkSql) await replica.execute(disableFkSql);
        try {
          if (options.force) {
            for (const sql of dropTablesStatements(
              orderedTables,
              snapshot,
              engine,
            )) {
              await replica.execute(sql);
            }
          }

          for (const table of orderedTables) {
            for (const sql of createTableStatements(
              table,
              snapshot[table],
              engine,
            )) {
              await replica.execute(sql);
            }
          }

          if (!options.force) {
            for (const table of [...orderedTables].reverse()) {
              await replica.execute(
                `DELETE FROM ${quoteIdent(table, engine)};`,
              );
            }
          }

          for (const table of orderedTables) {
            const cols = Object.keys(snapshot[table]);
            if (cols.length === 0) continue;

            const model = this.#models.get(table);
            const pkCol = model ? findPrimaryKeyColumn(model) : "id";
            const colIdents = cols
              .map((c) => quoteIdent(c, engine))
              .join(", ");
            const tableIdent = quoteIdent(table, engine);
            const pkIdent = quoteIdent(pkCol, engine);
            const batchSize = Math.max(1, Math.floor(500 / cols.length));

            let offset = 0;
            for (;;) {
              const readRes = await this.#idle.runWithDialect(primary, () =>
                primary.execute(
                  `SELECT ${colIdents} FROM ${tableIdent} ORDER BY ${pkIdent} ASC LIMIT ${batchSize} OFFSET ${offset}`,
                ),
              );
              const batch = readRes.results;
              if (batch.length === 0) break;

              const paramBag = new SqlParamBag(engine);
              const rowTuples = batch.map((row) => {
                const placeholders = cols.map((c) => paramBag.add(row[c]));
                return `(${placeholders.join(", ")})`;
              });
              await replica.execute(
                `INSERT INTO ${tableIdent} (${colIdents}) VALUES ${rowTuples.join(", ")}`,
                paramBag.values,
              );
              totalRowsCopied += batch.length;
              offset += batch.length;
              if (batch.length < batchSize) break;
            }

            if (engine === "postgres") {
              const tableLit = escapeStringLiteral(table);
              const pkLit = escapeStringLiteral(pkCol);
              try {
                await replica.execute(
                  `SELECT setval(pg_get_serial_sequence(${tableLit}, ${pkLit}), COALESCE((SELECT MAX(${pkIdent}) FROM ${tableIdent}), 1), (SELECT MAX(${pkIdent}) FROM ${tableIdent}) IS NOT NULL)`,
                );
              } catch {
                // Table may use a non-serial primary key (e.g. UUID/TEXT)
              }
            }
          }

          this.#unhealthyReplicas.delete(replicaIndex);
          synced++;
        } finally {
          if (enableFkSql) await replica.execute(enableFkSql);
        }
      });
    }

    return {
      synced,
      skipped,
      tables: orderedTables.length,
      rows: totalRowsCopied,
    };
  }

  async close(): Promise<void> {
    await this.#realtime.close();
    const dialects = new Set<Dialect>();
    if (this.#config.dialect) dialects.add(this.#config.dialect);
    for (const replica of this.#replicas) dialects.add(replica);
    for (const shardDialect of this.#shards.getAllDialects()) {
      dialects.add(shardDialect);
    }
    await this.#idle.closeAll(dialects);
  }
}

export default Xansql;
