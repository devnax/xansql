import AggregateExecutor from "./build/AggregateExecutor";
import CreateExecutor from "./build/CreateExecutor";
import DeleteExecutor from "./build/DeleteExecutor";
import FindExecutor from "./build/FindExecutor";
import UpdateExecutor from "./build/UpdateExecutor";
import { assertScalarColumn } from "./build/sqlUtils";
import { findPrimaryKeyColumn } from "./registry";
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
} from "./types";

abstract class Model {
  abstract schema: Schema;
  abstract table: string;

  async find<const T extends FindArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return (await new FindExecutor(
      (args ?? {}) as FindArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async findOne<const T extends FindOneArgs<this["schema"]> = {}>(
    args?: T,
  ): Promise<FindResult<this["schema"], T> | null> {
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
    return (await new AggregateExecutor(
      args as AggregateArgs<any>,
      this,
    ).execute()) as AggregateResult<this["schema"], T>[];
  }

  async paginate<const T extends PaginateArgs<this["schema"]>>(
    args: T,
  ): Promise<PaginateResult<this["schema"], T>> {
    const page = Math.max(1, args.page);
    const perpage = args.perpage ?? 20;
    const skip = (page - 1) * perpage;
    const [results, total] = await Promise.all([
      this.find({
        ...(args as FindArgs<this["schema"]>),
        limit: { take: perpage, skip },
      }),
      this.count(args.where, args.debug),
    ]);
    return {
      total,
      page,
      perpage,
      pages: Math.ceil(total / perpage),
      results: results as unknown as FindResult<this["schema"], T>[],
    };
  }

  async exists(
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<boolean> {
    return (await this.count(where, debug)) > 0;
  }

  async count(
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    const pkCol = findPrimaryKeyColumn(this);
    const res = await this.aggregate({
      where,
      select: {
        [pkCol]: { count: true },
      } as AggregateArgs<this["schema"]>["select"],
      debug,
    });
    const key = `count_${pkCol}`;
    return res.length ? Number((res[0] as Record<string, unknown>)[key] ?? 0) : 0;
  }

  private async runColumnAggregate(
    fn: "min" | "max" | "sum" | "avg",
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    assertScalarColumn(this, column, fn);
    const res = await this.aggregate({
      where,
      select: {
        [column]: { [fn]: true },
      } as AggregateArgs<this["schema"]>["select"],
      debug,
    });
    const key = `${fn}_${column}`;
    return res.length ? Number((res[0] as Record<string, unknown>)[key] ?? 0) : 0;
  }

  async min(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    return this.runColumnAggregate("min", column, where, debug);
  }

  async max(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    return this.runColumnAggregate("max", column, where, debug);
  }

  async sum(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    return this.runColumnAggregate("sum", column, where, debug);
  }

  async avg(
    column: ScalarKeys<this["schema"]>,
    where?: WhereArgs<this["schema"]>,
    debug?: boolean,
  ): Promise<number> {
    return this.runColumnAggregate("avg", column, where, debug);
  }

  async create<const T extends CreateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return (await new CreateExecutor(
      args as CreateArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async update<const T extends UpdateArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return (await new UpdateExecutor(
      args as UpdateArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }

  async delete<const T extends DeleteArgs<this["schema"]>>(
    args: T,
  ): Promise<FindResult<this["schema"], T>[]> {
    return (await new DeleteExecutor(
      args as DeleteArgs<any>,
      this,
    ).execute()) as FindResult<this["schema"], T>[];
  }
}

export default Model;
