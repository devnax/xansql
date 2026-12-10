import { enrichXansqlError } from "../XansqlError.js";
import {
  type RealtimeReadAction,
  stripRealtimeOption,
} from "../realtime/index.js";
import type {
  XansqlModelHookContext,
  XansqlQueryOptions,
  XansqlRealtimeQueryOption,
  XansqlShardKey,
} from "../types.js";
import AggregateExecutor from "./build/AggregateExecutor.js";
import CreateExecutor from "./build/CreateExecutor.js";
import DeleteExecutor from "./build/DeleteExecutor.js";
import ExportExecutor, {
  buildExportResponse,
  parseExportArgs,
  stripExportTriggerArgs,
  triggerBrowserDownload,
} from "./build/ExportExecutor.js";
import FindExecutor from "./build/FindExecutor.js";
import UpdateExecutor from "./build/UpdateExecutor.js";
import { runAfterModelHook, runBeforeModelHook } from "./hooks.js";
import {
  assertScalarColumn,
  cleanupFileRefs,
  uploadBridgeFiles,
  validateBridgeCreateData,
  validateBridgeUpdateArgs,
} from "./build/sqlUtils.js";
import { findPrimaryKeyColumn, getModelDb } from "./registry.js";
import type {
  AggregateArgs,
  AggregateResult,
  CreateArgs,
  DeleteArgs,
  ExportArgs,
  ExportPayload,
  FindArgs,
  FindByIdArgs,
  FindOneArgs,
  FindResult,
  PaginateArgs,
  PaginateResult,
  ScalarKeys,
  Schema,
  UpdateArgs,
  WhereArgs,
} from "./types.js";

abstract class Model {
  abstract schema: Schema;
  abstract table: string;

  beforeFind?(
    args: FindArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<FindArgs<this["schema"]> | void>
    | FindArgs<this["schema"]>
    | void;
  afterFind?(
    results: any[],
    args: FindArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ): Promise<any[] | void> | any[] | void;
  beforeAggregate?(
    args: AggregateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<AggregateArgs<this["schema"]> | void>
    | AggregateArgs<this["schema"]>
    | void;
  afterAggregate?(
    results: any[],
    args: AggregateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ): Promise<any[] | void> | any[] | void;
  beforeCreate?(
    args: CreateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<CreateArgs<this["schema"]> | void>
    | CreateArgs<this["schema"]>
    | void;
  afterCreate?(
    results: Record<string, unknown>[],
    args: CreateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<Record<string, unknown>[] | void>
    | Record<string, unknown>[]
    | void;
  beforeUpdate?(
    args: UpdateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<UpdateArgs<this["schema"]> | void>
    | UpdateArgs<this["schema"]>
    | void;
  afterUpdate?(
    results: Record<string, unknown>[],
    args: UpdateArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<Record<string, unknown>[] | void>
    | Record<string, unknown>[]
    | void;
  beforeDelete?(
    args: DeleteArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<DeleteArgs<this["schema"]> | void>
    | DeleteArgs<this["schema"]>
    | void;
  afterDelete?(
    results: Record<string, unknown>[],
    args: DeleteArgs<this["schema"]>,
    ctx: XansqlModelHookContext,
  ):
    | Promise<Record<string, unknown>[] | void>
    | Record<string, unknown>[]
    | void;

  private async runWithError<R>(
    action: string,
    fn: () => Promise<R>,
  ): Promise<R> {
    try {
      return await fn();
    } catch (err) {
      throw enrichXansqlError(err, {
        model: this.constructor.name,
        table: this.table,
        action,
      });
    }
  }

  private withBridgeShard<T extends Record<string, any>>(
    db: ReturnType<typeof getModelDb>,
    payload: T,
  ): T {
    if (payload.shard !== undefined) return payload;
    const active = db.getShard();
    return active !== undefined ? { ...payload, shard: active } : payload;
  }

  private withBridgeOptionsShard(
    db: ReturnType<typeof getModelDb>,
    options?: boolean | XansqlQueryOptions,
  ): boolean | XansqlQueryOptions | undefined {
    const active = db.getShard();
    if (active === undefined) return options;
    if (typeof options === "boolean") {
      return { debug: options, shard: active };
    }
    if (options && options.shard !== undefined) return options;
    return { ...(options ?? {}), shard: active };
  }

  private async attachRealtime(
    db: ReturnType<typeof getModelDb>,
    action: RealtimeReadAction,
    cleanArgs: Record<string, unknown>,
    realtimeOpt: XansqlRealtimeQueryOption<any> | undefined,
    id?: number | string,
  ): Promise<void> {
    if (!realtimeOpt) return;
    if (db.isBridgeClient) {
      await db.subscribeRealtimeClient(
        this.table,
        action,
        cleanArgs,
        id,
        realtimeOpt,
      );
      return;
    }
    db.subscribeRealtimeLocal(
      this,
      action,
      cleanArgs,
      id,
      cleanArgs.shard as XansqlShardKey | undefined,
      realtimeOpt,
    );
  }

  async find<const T extends FindArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return this.runWithError("find", async () => {
      const db = getModelDb(this);
      const realtimeOpt = args?.realtime;
      if (realtimeOpt) db.assertRealtimeEnabled();
      const cleanArgs = (stripRealtimeOption(args as Record<string, unknown>) ??
        {}) as T;

      if (db.isBridgeClient) {
        const res = await db.callBridge<FindResult<this["schema"], T>[]>(
          this.table,
          "find",
          this.withBridgeShard(db, cleanArgs),
        );
        await this.attachRealtime(
          db,
          "find",
          this.withBridgeShard(db, cleanArgs),
          realtimeOpt,
        );
        return res;
      }
      return db.runWithShard(cleanArgs.shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "find",
          "beforeFind",
          { ...cleanArgs } as FindArgs<any>,
        );
        const res = await db.runCachedModelRead(
          this,
          "find",
          activeArgs as Record<string, unknown>,
          activeArgs.cache,
          Boolean(activeArgs.primary),
          async () => {
            const rows = await new FindExecutor(activeArgs, this).execute();
            return (await runAfterModelHook(
              db,
              this,
              "find",
              "afterFind",
              rows,
              activeArgs,
            )) as FindResult<this["schema"], T>[];
          },
        );
        await this.attachRealtime(
          db,
          "find",
          cleanArgs as Record<string, unknown>,
          realtimeOpt,
        );
        return res;
      });
    });
  }

  async findOne<const T extends FindOneArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T> | null> {
    return this.runWithError("findOne", async () => {
      const db = getModelDb(this);
      const realtimeOpt = args?.realtime;
      if (realtimeOpt) db.assertRealtimeEnabled();
      const cleanArgs = (stripRealtimeOption(args as Record<string, unknown>) ??
        {}) as T;

      if (db.isBridgeClient) {
        const res = await db.callBridge<FindResult<this["schema"], T> | null>(
          this.table,
          "findOne",
          this.withBridgeShard(db, cleanArgs),
        );
        await this.attachRealtime(
          db,
          "findOne",
          this.withBridgeShard(db, cleanArgs),
          realtimeOpt,
        );
        return res;
      }
      return db.runWithShard(cleanArgs.shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "findOne",
          "beforeFind",
          { ...cleanArgs } as FindArgs<any>,
        );
        const res = await db.runCachedModelRead(
          this,
          "findOne",
          activeArgs as Record<string, unknown>,
          activeArgs.cache,
          Boolean(activeArgs.primary),
          async () => {
            const rows = await new FindExecutor(
              {
                ...activeArgs,
                limit: {
                  take: 1,
                  skip: activeArgs.limit?.skip ?? 0,
                },
              },
              this,
            ).execute();
            const transformed = await runAfterModelHook(
              db,
              this,
              "findOne",
              "afterFind",
              rows,
              activeArgs,
            );
            return (transformed[0] ?? null) as FindResult<
              this["schema"],
              T
            > | null;
          },
        );
        await this.attachRealtime(
          db,
          "findOne",
          cleanArgs as Record<string, unknown>,
          realtimeOpt,
        );
        return res;
      });
    });
  }

  async findById<const T extends FindByIdArgs<this["schema"]> = {}>(
    id: number | string,
    args?: T,
  ): Promise<FindResult<this["schema"], T> | null> {
    return this.runWithError("findById", async () => {
      const db = getModelDb(this);
      const realtimeOpt = args?.realtime;
      if (realtimeOpt) db.assertRealtimeEnabled();
      const cleanArgs = (stripRealtimeOption(args as Record<string, unknown>) ??
        {}) as T;

      if (db.isBridgeClient) {
        const res = await db.callBridge<FindResult<this["schema"], T> | null>(
          this.table,
          "findById",
          { id, options: this.withBridgeShard(db, cleanArgs) },
        );
        await this.attachRealtime(
          db,
          "findById",
          this.withBridgeShard(db, cleanArgs),
          realtimeOpt,
          id,
        );
        return res;
      }
      const pkCol = findPrimaryKeyColumn(this);
      return db.runWithShard(cleanArgs.shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "findById",
          "beforeFind",
          {
            ...cleanArgs,
            where: { [pkCol]: id },
          } as FindArgs<any>,
        );
        const res = await db.runCachedModelRead(
          this,
          "findById",
          { __id: id, ...(activeArgs as Record<string, unknown>) },
          activeArgs.cache,
          Boolean(activeArgs.primary),
          async () => {
            const rows = await new FindExecutor(
              {
                ...activeArgs,
                limit: { take: 1, skip: 0 },
              },
              this,
            ).execute();
            const transformed = await runAfterModelHook(
              db,
              this,
              "findById",
              "afterFind",
              rows,
              activeArgs,
            );
            return (transformed[0] ?? null) as FindResult<
              this["schema"],
              T
            > | null;
          },
        );
        await this.attachRealtime(
          db,
          "findById",
          cleanArgs as Record<string, unknown>,
          realtimeOpt,
          id,
        );
        return res;
      });
    });
  }

  async aggregate<const T extends AggregateArgs<this["schema"]>>(
    args: T,
  ): Promise<AggregateResult<this["schema"], T>[]> {
    return this.runWithError("aggregate", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<AggregateResult<this["schema"], T>[]>(
          this.table,
          "aggregate",
          this.withBridgeShard(db, args),
        );
      }
      return db.runWithShard(args.shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "aggregate",
          "beforeAggregate",
          { ...args } as AggregateArgs<any>,
        );
        return db.runCachedModelRead(
          this,
          "aggregate",
          activeArgs as Record<string, unknown>,
          activeArgs.cache,
          Boolean(activeArgs.primary),
          async () => {
            const rows = await new AggregateExecutor(
              activeArgs,
              this,
            ).execute();
            return (await runAfterModelHook(
              db,
              this,
              "aggregate",
              "afterAggregate",
              rows,
              activeArgs,
            )) as AggregateResult<this["schema"], T>[];
          },
        );
      });
    });
  }

  async paginate<const T extends PaginateArgs<this["schema"]>>(
    args: T,
  ): Promise<PaginateResult<this["schema"], T>> {
    return this.runWithError("paginate", async () => {
      const db = getModelDb(this);
      const realtimeOpt = args.realtime;
      if (realtimeOpt) db.assertRealtimeEnabled();
      const cleanArgs = stripRealtimeOption(args as Record<string, unknown>) as T;

      if (db.isBridgeClient) {
        const res = await db.callBridge<PaginateResult<this["schema"], T>>(
          this.table,
          "paginate",
          this.withBridgeShard(db, cleanArgs),
        );
        await this.attachRealtime(
          db,
          "paginate",
          this.withBridgeShard(db, cleanArgs),
          realtimeOpt,
        );
        return res;
      }
      return db.runWithShard(cleanArgs.shard, async () => {
        const activeFindArgs = await runBeforeModelHook(
          db,
          this,
          "paginate",
          "beforeFind",
          { ...(cleanArgs as Record<string, unknown>) } as FindArgs<any>,
        );
        const pkCol = findPrimaryKeyColumn(this);
        const activeCountArgs = await runBeforeModelHook(
          db,
          this,
          "paginate",
          "beforeAggregate",
          {
            where: cleanArgs.where,
            select: { [pkCol]: { count: true } },
            debug: cleanArgs.debug,
            primary: cleanArgs.primary,
          } as AggregateArgs<any>,
        );
        const res = await db.runCachedModelRead(
          this,
          "paginate",
          activeFindArgs as Record<string, unknown>,
          activeFindArgs.cache,
          Boolean(activeFindArgs.primary),
          async () => {
            const page = Math.max(1, cleanArgs.page);
            const perpage = cleanArgs.perpage ?? 20;
            const skip = (page - 1) * perpage;
            const [rawResults, rawCount] = await Promise.all([
              new FindExecutor(
                {
                  ...activeFindArgs,
                  limit: { take: perpage, skip },
                },
                this,
              ).execute(),
              new AggregateExecutor(activeCountArgs, this).execute(),
            ]);
            const [results, countRows] = await Promise.all([
              runAfterModelHook(
                db,
                this,
                "paginate",
                "afterFind",
                rawResults,
                activeFindArgs,
              ),
              runAfterModelHook(
                db,
                this,
                "paginate",
                "afterAggregate",
                rawCount,
                activeCountArgs,
              ),
            ]);
            const key = `count_${pkCol}`;
            const total = countRows.length
              ? Number((countRows[0] as Record<string, unknown>)[key] ?? 0)
              : 0;
            return {
              total,
              page,
              perpage,
              pages: Math.ceil(total / perpage),
              results: results as unknown as FindResult<this["schema"], T>[],
            };
          },
        );
        await this.attachRealtime(
          db,
          "paginate",
          cleanArgs as Record<string, unknown>,
          realtimeOpt,
        );
        return res;
      });
    });
  }

  async export<const T extends ExportArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<Response> {
    return this.runWithError("export", async () => {
      const db = getModelDb(this);
      const exportArgs = args as ExportArgs<any> | undefined;
      const { trigger, findArgs } = parseExportArgs(exportArgs);

      if (db.isBridgeClient) {
        const bridgeArgs = stripExportTriggerArgs(exportArgs);
        const payload = await db.callBridge<ExportPayload>(
          this.table,
          "export",
          this.withBridgeShard(db, bridgeArgs),
        );
        if (trigger) {
          triggerBrowserDownload(payload);
        }
        return buildExportResponse(payload, trigger);
      }

      const payload = await db.runWithShard(findArgs.shard, () =>
        new ExportExecutor(exportArgs, this).execute(),
      );
      return buildExportResponse(payload, trigger);
    });
  }

  private normalizeQueryOpts(
    options?: boolean | XansqlQueryOptions,
  ): XansqlQueryOptions {
    return typeof options === "boolean" ? { debug: options } : (options ?? {});
  }

  async exists(
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<boolean> {
    return this.runWithError("exists", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<boolean>(this.table, "exists", {
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      const { debug, primary, cache, shard } = this.normalizeQueryOpts(options);
      const pkCol = findPrimaryKeyColumn(this);
      return db.runWithShard(shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "exists",
          "beforeAggregate",
          {
            where,
            select: { [pkCol]: { count: true } },
            debug,
            primary,
          } as AggregateArgs<any>,
        );
        return db.runCachedModelRead(
          this,
          "exists",
          { where: activeArgs.where },
          cache,
          Boolean(activeArgs.primary),
          async () => {
            const raw = await new AggregateExecutor(activeArgs, this).execute();
            const res = await runAfterModelHook(
              db,
              this,
              "exists",
              "afterAggregate",
              raw,
              activeArgs,
            );
            const key = `count_${pkCol}`;
            const count = res.length
              ? Number((res[0] as Record<string, unknown>)[key] ?? 0)
              : 0;
            return count > 0;
          },
        );
      });
    });
  }

  async count(
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number> {
    return this.runWithError("count", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<number>(this.table, "count", {
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      const { debug, primary, cache, shard } = this.normalizeQueryOpts(options);
      const pkCol = findPrimaryKeyColumn(this);
      return db.runWithShard(shard, async () => {
        const activeArgs = await runBeforeModelHook(
          db,
          this,
          "count",
          "beforeAggregate",
          {
            where,
            select: { [pkCol]: { count: true } },
            debug,
            primary,
          } as AggregateArgs<any>,
        );
        return db.runCachedModelRead(
          this,
          "count",
          { where: activeArgs.where },
          cache,
          Boolean(activeArgs.primary),
          async () => {
            const raw = await new AggregateExecutor(activeArgs, this).execute();
            const res = await runAfterModelHook(
              db,
              this,
              "count",
              "afterAggregate",
              raw,
              activeArgs,
            );
            const key = `count_${pkCol}`;
            return res.length
              ? Number((res[0] as Record<string, unknown>)[key] ?? 0)
              : 0;
          },
        );
      });
    });
  }

  private async runColumnAggregate(
    fn: "min" | "max" | "sum" | "avg",
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    assertScalarColumn(this, column, fn);
    const db = getModelDb(this);
    const { debug, primary, cache, shard } = this.normalizeQueryOpts(options);
    return db.runWithShard(shard, async () => {
      const activeArgs = await runBeforeModelHook(
        db,
        this,
        fn,
        "beforeAggregate",
        {
          where,
          select: { [column]: { [fn]: true } },
          debug,
          primary,
        } as AggregateArgs<any>,
      );
      return db.runCachedModelRead(
        this,
        fn,
        { column, where: activeArgs.where },
        cache,
        Boolean(activeArgs.primary),
        async () => {
          const raw = await new AggregateExecutor(activeArgs, this).execute();
          const res = await runAfterModelHook(
            db,
            this,
            fn,
            "afterAggregate",
            raw,
            activeArgs,
          );
          const key = `${fn}_${column}`;
          if (!res.length) return null;
          const val = (res[0] as Record<string, unknown>)[key];
          return val === null || val === undefined ? null : Number(val);
        },
      );
    });
  }

  async clearCache(): Promise<void> {
    return this.runWithError("clearCache", async () => {
      const db = getModelDb(this);
      await db.clearCache(this.table);
    });
  }

  async min(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    return this.runWithError("min", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<number | null>(this.table, "min", {
          column,
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      return this.runColumnAggregate("min", column, where, options);
    });
  }

  async max(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    return this.runWithError("max", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<number | null>(this.table, "max", {
          column,
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      return this.runColumnAggregate("max", column, where, options);
    });
  }

  async sum(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    return this.runWithError("sum", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<number | null>(this.table, "sum", {
          column,
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      return this.runColumnAggregate("sum", column, where, options);
    });
  }

  async avg(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    return this.runWithError("avg", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<number | null>(this.table, "avg", {
          column,
          where,
          options: this.withBridgeOptionsShard(db, options),
        });
      }
      return this.runColumnAggregate("avg", column, where, options);
    });
  }

  async create<const T extends CreateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return this.runWithError("create", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        if (typeof this.beforeCreate !== "function") {
          validateBridgeCreateData(db, this, args.data);
        }
        const uploadedRefs: string[] = [];
        try {
          const preparedData = await uploadBridgeFiles(
            db,
            this,
            args.data,
            "create",
            uploadedRefs,
          );
          return await db.callBridge<FindResult<this["schema"], T>[]>(
            this.table,
            "create",
            this.withBridgeShard(db, { ...args, data: preparedData }),
          );
        } catch (error) {
          await cleanupFileRefs(db, uploadedRefs);
          throw error;
        }
      }
      return db.runWithShard(args.shard, () =>
        new CreateExecutor(
          args as CreateArgs<any>,
          this,
        ).execute() as Promise<FindResult<this["schema"], T>[]>,
      );
    });
  }

  async update<const T extends UpdateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return this.runWithError("update", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        if (typeof this.beforeUpdate !== "function") {
          validateBridgeUpdateArgs(this, args);
        }
        const uploadedRefs: string[] = [];
        try {
          const preparedData = await uploadBridgeFiles(
            db,
            this,
            args.data,
            "update",
            uploadedRefs,
          );
          return await db.callBridge<FindResult<this["schema"], T>[]>(
            this.table,
            "update",
            this.withBridgeShard(db, { ...args, data: preparedData }),
          );
        } catch (error) {
          await cleanupFileRefs(db, uploadedRefs);
          throw error;
        }
      }
      return db.runWithShard(args.shard, () =>
        new UpdateExecutor(
          args as UpdateArgs<any>,
          this,
        ).execute() as Promise<FindResult<this["schema"], T>[]>,
      );
    });
  }

  async delete<const T extends DeleteArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return this.runWithError("delete", async () => {
      const db = getModelDb(this);
      if (db.isBridgeClient) {
        return db.callBridge<FindResult<this["schema"], T>[]>(
          this.table,
          "delete",
          this.withBridgeShard(db, args),
        );
      }
      return db.runWithShard(args.shard, () =>
        new DeleteExecutor(
          args as DeleteArgs<any>,
          this,
        ).execute() as Promise<FindResult<this["schema"], T>[]>,
      );
    });
  }
}

export default Model;
