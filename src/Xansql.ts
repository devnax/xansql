import type { AsyncLocalStorage } from "node:async_hooks";
import { XansqlBridge } from "./bridge.js";
import type { Dialect, DialectResult, DialectRow } from "./dialect/types.js";
import Model from "./model/Model.js";
import { attachModelDb } from "./model/registry.js";
import type {
  XansqlBridgeAction,
  XansqlConfig,
  XansqlQueryLog,
} from "./types.js";

export type {
  XansqlBridgeAction,
  XansqlBridgeAuthMeta,
  XansqlConfig,
  XansqlHooks,
  XansqlMigrationsConfig,
  XansqlQueryLog,
} from "./types.js";

export const XANSQL_INSTANCE = Symbol.for("xansql.instance");

type TxContext = {
  dialect: Dialect;
  depth: number;
};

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
  #txStorage: AsyncLocalStorage<TxContext> | null = null;
  #txStoragePromise: Promise<AsyncLocalStorage<TxContext> | null> | null = null;
  #fallbackTxDepth = 0;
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
    paramsOrDebug?: unknown[] | boolean,
    debug?: boolean,
  ): Promise<DialectResult<R>> {
    const params = Array.isArray(paramsOrDebug) ? paramsOrDebug : undefined;
    const activeDebug =
      typeof paramsOrDebug === "boolean"
        ? paramsOrDebug
        : (debug ?? this.#config.debug);

    const activeDialect =
      this.#txStorage?.getStore()?.dialect ?? this.config.dialect;
    const { hooks } = this.#config;
    const rewritten = await hooks?.beforeQuery?.(sql, params);
    const activeSql = typeof rewritten === "string" ? rewritten : sql;

    const start = performance.now();
    let result: DialectResult;
    try {
      result = await activeDialect.execute(activeSql, params);
    } catch (error) {
      await hooks?.onError?.(error, activeSql, params);
      throw error;
    }

    const afterResult = await hooks?.afterQuery?.(activeSql, result, params);
    const finalResult = afterResult ?? result;

    if (activeDebug) {
      const log: XansqlQueryLog = {
        sql: activeSql,
        ...(params && params.length > 0 ? { params } : {}),
        durationMs: performance.now() - start,
        engine: activeDialect.engine,
      };
      if (typeof activeDebug === "function") {
        activeDebug(log);
      } else {
        const paramSuffix =
          params && params.length > 0 ? ` ${JSON.stringify(params)}` : "";
        console.log(
          `[xansql:${log.engine}] (${log.durationMs.toFixed(2)}ms) ${log.sql}${paramSuffix}`,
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
        await this.query("BEGIN");
      }
      try {
        const result = await fn();
        if (isOuter) {
          await this.query("COMMIT");
        }
        return result;
      } catch (error) {
        if (isOuter) {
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
      await this.query(`SAVEPOINT ${savepoint}`);
      try {
        const result = await als.run(
          { dialect: existing.dialect, depth: nextDepth },
          fn,
        );
        await this.query(`RELEASE SAVEPOINT ${savepoint}`);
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
      return als.run({ dialect: connDialect, depth: 1 }, async () => {
        await this.query("BEGIN");
        try {
          const result = await fn();
          await this.query("COMMIT");
          return result;
        } catch (error) {
          try {
            await this.query("ROLLBACK");
          } catch {
            // ignore rollback error when surfacing original failure
          }
          throw error;
        }
      });
    };

    if (this.config.dialect.withConnection) {
      return this.config.dialect.withConnection(runOuter);
    }

    return runOuter(this.config.dialect);
  }

  async close(): Promise<void> {
    await this.#config.dialect?.close?.();
  }
}

export default Xansql;
