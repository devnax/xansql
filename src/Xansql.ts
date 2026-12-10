import type { AsyncLocalStorage } from "node:async_hooks";
import { XansqlBridge } from "./bridge.js";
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
  XansqlConfig,
  XansqlQueryLog,
  XansqlQueryOptions,
  XansqlReplicaStrategy,
  XansqlReplicaSyncOptions,
} from "./types.js";
import { parseSqlMeta } from "./utils/sqlParser.js";

export type {
  XansqlBridgeAction,
  XansqlBridgeAuthMeta,
  XansqlConfig,
  XansqlHooks,
  XansqlMigrationsConfig,
  XansqlQueryLog,
  XansqlQueryOptions,
  XansqlReplicaConfig,
  XansqlReplicaStrategy,
  XansqlReplicaSyncOptions,
} from "./types.js";

export const XANSQL_INSTANCE = Symbol.for("xansql.instance");

type PendingReplicaWrite = {
  sql: string;
  params?: unknown[];
};

type TxContext = {
  dialect: Dialect;
  depth: number;
  writes: PendingReplicaWrite[];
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
  #fallbackTxWrites: PendingReplicaWrite[] = [];
  #bridge: XansqlBridge;

  constructor(config: XansqlConfig) {
    const isServer = typeof window === "undefined";
    if (isServer && !config.dialect) {
      throw new Error("Xansql dialect is required on the server.");
    }

    let isClientBridge = false;
    if (!isServer && !config.dialect) {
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

    this.#bridge = new XansqlBridge(
      () => this.#config,
      this.#models,
      isClientBridge,
    );
  }

  get isBridgeClient(): boolean {
    return this.#bridge.isClientBridge;
  }

  get hasFileStorage(): boolean {
    return this.#bridge.hasFileStorage;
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
    return this.#config as any;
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

  async serve(request: Request) {
    return this.#bridge.serve(request);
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
        await replica.execute(sql, params);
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
    const activeDebug = optDebug ?? this.#config.debug;

    const { hooks } = this.#config;
    const rewritten = await hooks?.beforeQuery?.(sql, params);
    const activeSql = typeof rewritten === "string" ? rewritten : sql;

    const txDialect = this.#txStorage?.getStore()?.dialect;
    const pickedReplica =
      !txDialect &&
      !this.inTransaction &&
      !forcePrimary &&
      this.#replicas.length > 0 &&
      isReadOnlySql(activeSql)
        ? this.#pickHealthyReplica()
        : null;

    let targetDialect = txDialect
      ? txDialect
      : pickedReplica
        ? pickedReplica.dialect
        : this.config.dialect;
    let role: "primary" | "replica" = pickedReplica ? "replica" : "primary";

    const start = performance.now();
    let result!: DialectResult;
    try {
      result = await targetDialect.execute(activeSql, params);
    } catch (error) {
      if (role === "replica" && this.#replicaFallback) {
        try {
          role = "primary";
          targetDialect = this.config.dialect;
          result = await this.config.dialect.execute(activeSql, params);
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

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.config.dialect.supportsTransactions === false) {
      return fn();
    }

    const als = await this.#getTxStorage();
    if (!als) {
      const isOuter = this.#fallbackTxDepth === 0;
      this.#fallbackTxDepth++;
      if (isOuter) {
        this.#fallbackTxWrites = [];
        await this.query("BEGIN");
      }
      try {
        const result = await fn();
        if (isOuter) {
          await this.query("COMMIT");
          const writes = this.#fallbackTxWrites;
          this.#fallbackTxWrites = [];
          await this.#replayWritesToReplicas(writes);
        }
        return result;
      } catch (error) {
        if (isOuter) {
          this.#fallbackTxWrites = [];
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
    }

    const existing = als.getStore();
    if (existing) {
      const nextDepth = existing.depth + 1;
      const savepoint = `_xan_sp_${nextDepth}`;
      const childCtx: TxContext = {
        dialect: existing.dialect,
        depth: nextDepth,
        writes: [],
      };
      await this.query(`SAVEPOINT ${savepoint}`);
      try {
        const result = await als.run(childCtx, fn);
        await this.query(`RELEASE SAVEPOINT ${savepoint}`);
        existing.writes.push(...childCtx.writes);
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

    const runOuter = async (connDialect: Dialect): Promise<T> => {
      const outerCtx: TxContext = {
        dialect: connDialect,
        depth: 1,
        writes: [],
      };
      const result = await als.run(outerCtx, async () => {
        await this.query("BEGIN");
        try {
          const res = await fn();
          await this.query("COMMIT");
          return res;
        } catch (error) {
          outerCtx.writes = [];
          try {
            await this.query("ROLLBACK");
          } catch {
            // ignore rollback error when surfacing original failure
          }
          throw error;
        }
      });

      await this.#replayWritesToReplicas(outerCtx.writes);
      return result;
    };

    if (this.config.dialect.withConnection) {
      return this.config.dialect.withConnection(runOuter);
    }

    return runOuter(this.config.dialect);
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

        await replica.close?.();
        await primary.backupTo(replicaAbs);
        this.#unhealthyReplicas.delete(replicaIndex);
        synced++;
        continue;
      }

      if (orderedTables.length === 0) {
        this.#unhealthyReplicas.delete(replicaIndex);
        synced++;
        continue;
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
          const colIdents = cols.map((c) => quoteIdent(c, engine)).join(", ");
          const tableIdent = quoteIdent(table, engine);
          const pkIdent = quoteIdent(pkCol, engine);
          const batchSize = Math.max(1, Math.floor(500 / cols.length));

          let offset = 0;
          for (;;) {
            const readRes = await primary.execute(
              `SELECT ${colIdents} FROM ${tableIdent} ORDER BY ${pkIdent} ASC LIMIT ${batchSize} OFFSET ${offset}`,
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
    }

    return {
      synced,
      skipped,
      tables: orderedTables.length,
      rows: totalRowsCopied,
    };
  }

  async close(): Promise<void> {
    await Promise.all([
      this.#config.dialect?.close?.(),
      ...this.#replicas.map((replica) => replica.close?.()),
    ]);
  }
}

export default Xansql;
