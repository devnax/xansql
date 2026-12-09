import type { DialectRow } from "../../dialect/types";
import type Model from "../Model";
import { getModelDb } from "../registry";
import type { AggregateArgs, AggregateFunction } from "../types";
import LimitBuilder from "./LimitBuilder";
import WhereBuilder from "./WhereBuilder";
import {
  AliasAllocator,
  assertScalarColumn,
  isPlainObject,
  parseSqlValue,
  quoteIdent,
} from "./sqlUtils";

const AGGREGATE_FUNCTIONS = new Set<AggregateFunction>([
  "count",
  "sum",
  "avg",
  "min",
  "max",
]);

class AggregateExecutor {
  constructor(
    private args: AggregateArgs<any>,
    private model: Model,
  ) {}

  async execute(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const engine = db.config.dialect.engine;
    const allocator = new AliasAllocator();
    const alias = allocator.next();

    const selectParts: string[] = [];
    const aggResultKeys: string[] = [];
    const groupCols = Array.isArray(this.args.group) ? this.args.group : [];

    for (const col of groupCols) {
      assertScalarColumn(this.model, col, "group");
      selectParts.push(
        `${alias}.${quoteIdent(col, engine)} AS ${quoteIdent(col, engine)}`,
      );
    }

    if (!this.args.select || !isPlainObject(this.args.select)) {
      throw new Error(
        `Aggregate select must be provided for table "${this.model.table}".`,
      );
    }

    for (const [col, funcs] of Object.entries(this.args.select)) {
      if (!isPlainObject(funcs)) continue;
      assertScalarColumn(this.model, col, "aggregate.select");

      for (const [fn, enabled] of Object.entries(funcs)) {
        if (!enabled) continue;
        if (!AGGREGATE_FUNCTIONS.has(fn as AggregateFunction)) {
          throw new Error(`Unsupported aggregate function "${fn}".`);
        }
        const resultAlias = `${fn}_${col}`;
        aggResultKeys.push(resultAlias);
        selectParts.push(
          `${fn.toUpperCase()}(${alias}.${quoteIdent(col, engine)}) AS ${quoteIdent(resultAlias, engine)}`,
        );
      }
    }

    if (selectParts.length === 0) {
      throw new Error(
        `No aggregate functions selected for table "${this.model.table}".`,
      );
    }

    const wargs = new WhereBuilder(
      this.args.where ?? {},
      this.model,
      engine,
      alias,
      allocator,
    );

    const groupSql = groupCols.length
      ? `GROUP BY ${groupCols.map((c) => `${alias}.${quoteIdent(c, engine)}`).join(", ")}`
      : "";

    const orderParts: string[] = [];
    if (this.args.order && isPlainObject(this.args.order)) {
      for (const [col, dir] of Object.entries(this.args.order)) {
        if (dir === undefined) continue;
        assertScalarColumn(this.model, col, "aggregate.order");
        if (dir !== "asc" && dir !== "desc") {
          throw new Error(
            `Invalid order direction "${String(dir)}" in aggregate.order.`,
          );
        }
        orderParts.push(
          `${alias}.${quoteIdent(col, engine)} ${dir.toUpperCase()}`,
        );
      }
    }
    const orderSql = orderParts.length ? `ORDER BY ${orderParts.join(", ")}` : "";
    const largs = new LimitBuilder(this.args.limit, this.model, engine);

    const tableRef = `${quoteIdent(this.model.table, engine)} AS ${alias}`;
    const sql =
      `SELECT ${selectParts.join(", ")} FROM ${tableRef} ${wargs.sql} ${groupSql} ${orderSql} ${largs.sql}`
        .replace(/\s+/g, " ")
        .trim();

    const res = await db.query<DialectRow>(sql, this.args.debug);

    return res.results.map((row) => {
      const parsed: Record<string, unknown> = {};
      for (const col of groupCols) {
        const field = this.model.schema[col];
        parsed[col] = parseSqlValue(field, row[col]);
      }
      for (const key of aggResultKeys) {
        const raw = row[key];
        parsed[key] = raw === null || raw === undefined ? 0 : Number(raw);
      }
      return parsed;
    });
  }
}

export default AggregateExecutor;
