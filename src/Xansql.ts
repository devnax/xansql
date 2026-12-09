import type { Router as ClientRouter } from "httpseal/client";
import type { Router as ServerRouter } from "httpseal/server";
import type { Dialect, DialectResult, DialectRow } from "./dialect/types";
import Model from "./model/Model";
import { attachModelDb } from "./model/registry";
import type {
  XansqlConfig,
  XansqlHooks,
  XansqlMigrationsConfig,
  XansqlQueryLog,
} from "./types";

export type {
  XansqlConfig,
  XansqlHooks,
  XansqlMigrationsConfig,
  XansqlQueryLog,
};

export const XANSQL_INSTANCE = Symbol.for("xansql.instance");

async function loadServerHttpseal(): Promise<typeof import("httpseal/server")> {
  const pkg = "httpseal/server";
  try {
    return await import(/* @vite-ignore */ pkg);
  } catch (err: any) {
    if (err?.code !== "ERR_MODULE_NOT_FOUND") throw err;
    const jitiPkg = "jiti";
    const { createJiti } = await import(/* @vite-ignore */ jitiPkg);
    const jiti = createJiti(process.cwd());
    return (await jiti.import(pkg)) as typeof import("httpseal/server");
  }
}

class Xansql {
  readonly [XANSQL_INSTANCE] = true;
  #models = new Map<string, Model>();
  #config: XansqlConfig;
  #txDepth = 0;
  #bridge: {
    server: ServerRouter | null;
    client: ClientRouter | null;
    fileRunner: ServerRouter | null;
  } = {
    server: null,
    client: null,
    fileRunner: null,
  };

  constructor(config: XansqlConfig) {
    const isServer = typeof window === "undefined";
    if (isServer && !config.dialect) {
      throw new Error("Xansql dialect is required on the server.");
    }

    if (!isServer && !config.dialect) {
      if (!config.bridge?.basepath) {
        throw new Error(
          "Xansql requires either a dialect or bridge.basepath on the client.",
        );
      }

      this.#config = {
        ...config,
        dialect: {
          engine: config.bridge.engine ?? "mysql",
          supportsTransactions: false,
          execute: async (sql) => {
            const client = await this.#getBridgeClient();
            const raw = await client.post("/query", {
              body: { sql },
            });
            return JSON.parse(raw) as DialectResult;
          },
        },
      };
      return;
    }

    this.#config = { ...config };
  }

  async #getBridgeClient(): Promise<ClientRouter> {
    if (!this.#bridge.client) {
      const basepath = this.#config.bridge?.basepath;
      if (!basepath) {
        throw new Error("Xansql bridge.basepath is not configured.");
      }
      const { Router } = await import("httpseal/client");
      this.#bridge.client = new Router(basepath);
    }
    return this.#bridge.client;
  }

  async #getServerFileRouter(): Promise<ServerRouter> {
    if (this.#bridge.server) return this.#bridge.server;
    if (!this.#bridge.fileRunner) {
      if (!this.#config.file) {
        throw new Error("File config is not configured in Xansql config.");
      }
      const { Router } = await loadServerHttpseal();
      this.#bridge.fileRunner = new Router("/", { file: this.#config.file });
    }
    return this.#bridge.fileRunner!;
  }

  async uploadFile(file: File): Promise<string> {
    if (typeof window !== "undefined" && this.#config.bridge?.basepath) {
      const client = await this.#getBridgeClient();
      const meta = await client.uploadFile(file);
      return meta.id;
    }
    const router = await this.#getServerFileRouter();
    const meta = await router.uploadFile(file);
    return meta.id;
  }

  async deleteFile(id: string): Promise<void> {
    if (typeof window !== "undefined" && this.#config.bridge?.basepath) {
      const client = await this.#getBridgeClient();
      await client.deleteFile(id);
      return;
    }
    const router = await this.#getServerFileRouter();
    await router.deleteFile(id);
  }

  get config(): Readonly<XansqlConfig & { dialect: Dialect }> {
    return this.#config as any;
  }

  get models(): ReadonlyMap<string, Model> {
    return this.#models;
  }

  async serve(request: Request) {
    if (typeof window !== "undefined" || !this.#config.bridge?.basepath) {
      throw new Error(
        "Xansql.serve() requires a server environment and bridge.basepath.",
      );
    }

    if (!this.#bridge.server) {
      const { Router } = await loadServerHttpseal();
      const { basepath, authorized } = this.#config.bridge;
      const router: ServerRouter = new Router(basepath, {
        file: this.#config.file ?? "./uploads",
        secureCookies: request.url.startsWith("https://"),
      });

      if (authorized) {
        router.use(async (next) => {
          const ctx = router.context();
          if (!(await authorized(ctx))) {
            return ctx.error("Forbidden", 403);
          }
          return next();
        });
      }

      router.post("/query", async () => {
        const ctx = router.context();
        const { sql } = await ctx.body();
        const res = await this.query(sql);
        return ctx.send(res);
      });

      this.#bridge.server = router;
    }

    return await this.#bridge.server.fetch(request);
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
    debug?: boolean,
  ): Promise<DialectResult<R>> {
    const dialect = this.config.dialect;
    const { hooks, debug: configDebug } = this.#config;
    const activeDebug = debug ?? configDebug;
    const rewritten = await hooks?.beforeQuery?.(sql);
    const activeSql = typeof rewritten === "string" ? rewritten : sql;

    const start = performance.now();
    let result: DialectResult;
    try {
      result = await dialect.execute(activeSql);
    } catch (error) {
      await hooks?.onError?.(error, activeSql);
      throw error;
    }

    const afterResult = await hooks?.afterQuery?.(activeSql, result);
    const finalResult = afterResult ?? result;

    if (activeDebug) {
      const log: XansqlQueryLog = {
        sql: activeSql,
        durationMs: performance.now() - start,
        engine: dialect.engine,
      };
      if (typeof activeDebug === "function") {
        activeDebug(log);
      } else {
        console.log(
          `[xansql:${log.engine}] (${log.durationMs.toFixed(2)}ms) ${log.sql}`,
        );
      }
    }

    return finalResult as DialectResult<R>;
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.config.dialect.supportsTransactions === false) {
      return fn();
    }
    const isOuter = this.#txDepth === 0;
    this.#txDepth++;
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
      this.#txDepth--;
    }
  }
}

export default Xansql;
