import type { XansqlQueryOptions } from "../types.js";
import AggregateExecutor from "./build/AggregateExecutor.js";
import CreateExecutor from "./build/CreateExecutor.js";
import DeleteExecutor from "./build/DeleteExecutor.js";
import FindExecutor from "./build/FindExecutor.js";
import UpdateExecutor from "./build/UpdateExecutor.js";
import {
  assertScalarColumn,
  cleanupFileRefs,
  uploadBridgeFiles,
} from "./build/sqlUtils.js";
import { findPrimaryKeyColumn, getModelDb } from "./registry.js";
import type {
  AggregateArgs,
  AggregateResult,
  CreateArgs,
  DeleteArgs,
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

  async find<const T extends FindArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<FindResult<this["schema"], T>[]>(
        this.table,
        "find",
        args ?? {},
      );
    }
    return (await new FindExecutor(
      (args ?? {}) as FindArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async findOne<const T extends FindOneArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T> | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<FindResult<this["schema"], T> | null>(
        this.table,
        "findOne",
        args ?? {},
      );
    }
    const results = await this.find({
      ...(args ?? {}),
      limit: {
        take: 1,
        skip: args?.limit?.skip ?? 0,
      },
    } as FindArgs<this["schema"]>);
    return (results[0] ?? null) as FindResult<this["schema"], T> | null;
  }

  async findById<const T extends FindByIdArgs<this["schema"]> = {}>(
    id: number | string,
    args?: T,
  ): Promise<FindResult<this["schema"], T> | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<FindResult<this["schema"], T> | null>(
        this.table,
        "findById",
        { id, options: args },
      );
    }
    const pkCol = findPrimaryKeyColumn(this);
    return this.findOne({
      ...(args ?? {}),
      where: { [pkCol]: id } as WhereArgs<this["schema"]>,
    } as FindOneArgs<this["schema"]>) as Promise<FindResult<
      this["schema"],
      T
    > | null>;
  }

  async aggregate<const T extends AggregateArgs<this["schema"]>>(
    args: T,
  ): Promise<AggregateResult<this["schema"], T>[]> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<AggregateResult<this["schema"], T>[]>(
        this.table,
        "aggregate",
        args,
      );
    }
    return (await new AggregateExecutor(
      args as AggregateArgs<any>,
      this,
    ).execute()) as AggregateResult<this["schema"], T>[];
  }

  async paginate<const T extends PaginateArgs<this["schema"]>>(
    args: T,
  ): Promise<PaginateResult<this["schema"], T>> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<PaginateResult<this["schema"], T>>(
        this.table,
        "paginate",
        args,
      );
    }
    const page = Math.max(1, args.page);
    const perpage = args.perpage ?? 20;
    const skip = (page - 1) * perpage;
    const [results, total] = await Promise.all([
      this.find({
        ...(args as FindArgs<this["schema"]>),
        limit: { take: perpage, skip },
      }),
      this.count(args.where, {
        debug: args.debug,
        primary: args.primary,
      }),
    ]);
    return {
      total,
      page,
      perpage,
      pages: Math.ceil(total / perpage),
      results: results as unknown as FindResult<this["schema"], T>[],
    };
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
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<boolean>(this.table, "exists", {
        where,
        options,
      });
    }
    return (await this.count(where, options)) > 0;
  }

  async count(
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<number>(this.table, "count", {
        where,
        options,
      });
    }
    const { debug, primary } = this.normalizeQueryOpts(options);
    const pkCol = findPrimaryKeyColumn(this);
    const res = await this.aggregate({
      where,
      select: {
        [pkCol]: { count: true },
      } as AggregateArgs<this["schema"]>["select"],
      debug,
      primary,
    });
    const key = `count_${pkCol}`;
    return res.length ? Number((res[0] as Record<string, unknown>)[key] ?? 0) : 0;
  }

  private async runColumnAggregate(
    fn: "min" | "max" | "sum" | "avg",
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    assertScalarColumn(this, column, fn);
    const { debug, primary } = this.normalizeQueryOpts(options);
    const res = await this.aggregate({
      where,
      select: {
        [column]: { [fn]: true },
      } as AggregateArgs<this["schema"]>["select"],
      debug,
      primary,
    });
    const key = `${fn}_${column}`;
    if (!res.length) return null;
    const val = (res[0] as Record<string, unknown>)[key];
    return val === null || val === undefined ? null : Number(val);
  }

  async min(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<number | null>(this.table, "min", {
        column,
        where,
        options,
      });
    }
    return this.runColumnAggregate("min", column, where, options);
  }

  async max(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<number | null>(this.table, "max", {
        column,
        where,
        options,
      });
    }
    return this.runColumnAggregate("max", column, where, options);
  }

  async sum(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<number | null>(this.table, "sum", {
        column,
        where,
        options,
      });
    }
    return this.runColumnAggregate("sum", column, where, options);
  }

  async avg(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    options?: boolean | XansqlQueryOptions,
  ): Promise<number | null> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<number | null>(this.table, "avg", {
        column,
        where,
        options,
      });
    }
    return this.runColumnAggregate("avg", column, where, options);
  }

  async create<const T extends CreateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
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
          { ...args, data: preparedData },
        );
      } catch (error) {
        await cleanupFileRefs(db, uploadedRefs);
        throw error;
      }
    }
    return (await new CreateExecutor(
      args as CreateArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async update<const T extends UpdateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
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
          { ...args, data: preparedData },
        );
      } catch (error) {
        await cleanupFileRefs(db, uploadedRefs);
        throw error;
      }
    }
    return (await new UpdateExecutor(
      args as UpdateArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async delete<const T extends DeleteArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    const db = getModelDb(this);
    if (db.isBridgeClient) {
      return db.callBridge<FindResult<this["schema"], T>[]>(
        this.table,
        "delete",
        args,
      );
    }
    return (await new DeleteExecutor(
      args as DeleteArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }
}

export default Model;
