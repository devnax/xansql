import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import type XQLField from "../fields/XQLField.js";
import type XQLMany from "../fields/XQLMany.js";
import type XQLOne from "../fields/XQLOne.js";
import { findPrimaryKeyColumn, resolveRelationModel } from "../registry.js";
import type { WhereArgs, WhereSubCondition } from "../types.js";
import {
  AliasAllocator,
  SqlParamBag,
  assertColumnExists,
  isManyField,
  isOneField,
  isPlainObject,
  normalizeSqlParamValue,
  quoteIdent,
} from "./sqlUtils.js";

const SUB_CONDITION_KEYS = new Set([
  "is",
  "not",
  "lt",
  "lte",
  "gt",
  "gte",
  "in",
  "notIn",
  "between",
  "contains",
  "startsWith",
  "endsWith",
  "mode",
]);

function escapeLikePattern(value: string): string {
  return value.replace(/[!%_]/g, "!$&");
}

class WhereBuilder {
  readonly parts: string[];
  readonly paramBag: SqlParamBag;

  get params(): unknown[] {
    return this.paramBag.values;
  }

  get sql(): string {
    return this.parts.length ? `WHERE ${this.parts.join(" AND ")}` : "";
  }

  constructor(
    args: WhereArgs<any>,
    private model: Model,
    private engine: DialectEngine,
    private alias: string,
    private allocator: AliasAllocator,
    paramBag?: SqlParamBag,
  ) {
    this.paramBag = paramBag ?? new SqlParamBag(engine);
    this.parts = this.buildWhere(args);
  }

  private addParam(
    field: XQLField<any>,
    column: string,
    value: unknown,
  ): string {
    const normalized = normalizeSqlParamValue(
      field,
      value,
      this.engine,
      column,
    );
    return this.paramBag.add(normalized);
  }

  private buildWhere(args: WhereArgs<any>): string[] {
    if (Array.isArray(args)) {
      const orBranches: string[] = [];
      for (const item of args) {
        const sub = this.buildWhere(item);
        if (sub.length === 1) {
          orBranches.push(sub[0]);
        } else if (sub.length > 1) {
          orBranches.push(`(${sub.join(" AND ")})`);
        }
      }
      return orBranches.length ? [`(${orBranches.join(" OR ")})`] : [];
    }

    if (!isPlainObject(args)) {
      return [];
    }

    const parts: string[] = [];

    for (const key of Object.keys(args)) {
      const val = args[key];
      if (val === undefined) continue;

      if (key === "AND" || key === "OR" || key === "NOT") {
        const logical = this.buildLogical(key, val);
        if (logical) parts.push(logical);
        continue;
      }

      const field = assertColumnExists(this.model, key, "where");

      if (isManyField(field)) {
        const clause = this.buildManyRelation(field, val);
        if (clause) parts.push(clause);
      } else if (isOneField(field)) {
        const clause = this.buildOneRelation(key, field, val);
        if (clause) parts.push(clause);
      } else {
        const clause = this.buildScalarColumn(key, field, val);
        if (clause) parts.push(clause);
      }
    }

    return parts;
  }

  private buildLogical(
    op: "AND" | "OR" | "NOT",
    val: unknown,
  ): string | null {
    const items = Array.isArray(val) ? val : [val];
    const branches: string[] = [];

    for (const item of items) {
      if (!isPlainObject(item) && !Array.isArray(item)) continue;
      const sub = this.buildWhere(item as WhereArgs<any>);
      if (sub.length === 1) {
        branches.push(sub[0]);
      } else if (sub.length > 1) {
        branches.push(`(${sub.join(" AND ")})`);
      }
    }

    if (!branches.length) return null;
    if (op === "NOT") {
      return `NOT (${branches.join(" AND ")})`;
    }
    return branches.length > 1 ? `(${branches.join(` ${op} `)})` : branches[0];
  }

  private buildScalarColumn(
    column: string,
    field: XQLField<any>,
    val: unknown,
  ): string | null {
    const colRef = `${this.alias}.${quoteIdent(column, this.engine)}`;

    if (Array.isArray(val)) {
      const orParts: string[] = [];
      for (const item of val) {
        if (!isPlainObject(item)) {
          throw new Error(
            `Invalid array condition for "${column}" in "${this.model.table}".`,
          );
        }
        const cond = this.buildSubConditions(
          column,
          field,
          item as WhereSubCondition<any>,
        );
        if (cond) {
          orParts.push(Object.keys(item).length > 1 ? `(${cond})` : cond);
        }
      }
      if (!orParts.length) return null;
      return orParts.length > 1 ? `(${orParts.join(" OR ")})` : orParts[0];
    }

    if (isPlainObject(val)) {
      const cond = this.buildSubConditions(
        column,
        field,
        val as WhereSubCondition<any>,
      );
      if (!cond) return null;
      return Object.keys(val).length > 1 ? `(${cond})` : cond;
    }

    if (val === null) {
      return `${colRef} IS NULL`;
    }

    return `${colRef} = ${this.addParam(field, column, val)}`;
  }

  private buildManyRelation(field: XQLMany<any>, val: unknown): string | null {
    const targetModel = resolveRelationModel(this.model, field.schema);
    const parentPk = findPrimaryKeyColumn(this.model);
    const targetFk = field.columnName;

    return this.buildExistsSubquery(
      targetModel,
      parentPk,
      targetFk,
      val as WhereArgs<any>,
    );
  }

  private buildOneRelation(
    column: string,
    field: XQLOne<any>,
    val: unknown,
  ): string | null {
    const colRef = `${this.alias}.${quoteIdent(column, this.engine)}`;

    if (val === null) {
      return `${colRef} IS NULL`;
    }
    if (typeof val === "number") {
      return `${colRef} = ${this.addParam(field, column, val)}`;
    }

    if (Array.isArray(val)) {
      const branches = val
        .map((item) => this.buildOneRelation(column, field, item))
        .filter((s): s is string => Boolean(s));
      if (!branches.length) return null;
      return branches.length > 1 ? `(${branches.join(" OR ")})` : branches[0];
    }

    if (!isPlainObject(val)) {
      throw new Error(
        `Invalid where condition for relation "${column}" in "${this.model.table}".`,
      );
    }

    const subArgs: Record<string, unknown> = {};
    const nestedArgs: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(val)) {
      if (SUB_CONDITION_KEYS.has(k)) {
        subArgs[k] = v;
      } else {
        nestedArgs[k] = v;
      }
    }

    const parts: string[] = [];
    if (Object.keys(subArgs).length > 0) {
      const cond = this.buildSubConditions(
        column,
        field,
        subArgs as WhereSubCondition<any>,
      );
      if (cond) parts.push(cond);
    }

    if (Object.keys(nestedArgs).length > 0) {
      const targetModel = resolveRelationModel(this.model, field.schema);
      const targetPk = findPrimaryKeyColumn(targetModel);
      const existsSql = this.buildExistsSubquery(
        targetModel,
        column,
        targetPk,
        nestedArgs as WhereArgs<any>,
      );
      if (existsSql) parts.push(existsSql);
    }

    return parts.length ? parts.join(" AND ") : null;
  }

  private buildExistsSubquery(
    targetModel: Model,
    selfJoinCol: string,
    targetJoinCol: string,
    nestedWhere: WhereArgs<any>,
  ): string | null {
    if (Array.isArray(nestedWhere)) {
      const branches = nestedWhere
        .map((item) =>
          this.buildExistsSubquery(targetModel, selfJoinCol, targetJoinCol, item),
        )
        .filter((s): s is string => Boolean(s));
      if (!branches.length) return null;
      return branches.length > 1 ? `(${branches.join(" OR ")})` : branches[0];
    }

    const ralias = this.allocator.next();
    const joinCond = `${this.alias}.${quoteIdent(selfJoinCol, this.engine)} = ${ralias}.${quoteIdent(targetJoinCol, this.engine)}`;
    const nested = new WhereBuilder(
      nestedWhere,
      targetModel,
      this.engine,
      ralias,
      this.allocator,
      this.paramBag,
    );
    const extraSql = nested.parts.length
      ? ` AND ${nested.parts.join(" AND ")}`
      : "";

    return `EXISTS (SELECT 1 FROM ${quoteIdent(targetModel.table, this.engine)} AS ${ralias} WHERE ${joinCond}${extraSql})`;
  }

  private buildSubConditions(
    column: string,
    field: XQLField<any>,
    sub: WhereSubCondition<any>,
  ): string {
    const colRef = `${this.alias}.${quoteIdent(column, this.engine)}`;
    const parts: string[] = [];
    const mode = (sub as { mode?: "default" | "insensitive" }).mode;

    for (const [key, val] of Object.entries(sub)) {
      if (val === undefined || key === "mode") continue;

      switch (key) {
        case "is":
          parts.push(
            val === null
              ? `${colRef} IS NULL`
              : `${colRef} = ${this.addParam(field, column, val)}`,
          );
          break;

        case "not":
          if (Array.isArray(val)) {
            const inner = val
              .map((v) =>
                this.buildSubConditions(
                  column,
                  field,
                  v as WhereSubCondition<any>,
                ),
              )
              .filter(Boolean)
              .map((s) => `(${s})`);
            if (inner.length) parts.push(`NOT (${inner.join(" OR ")})`);
          } else if (isPlainObject(val)) {
            const inner = this.buildSubConditions(
              column,
              field,
              val as WhereSubCondition<any>,
            );
            if (inner) parts.push(`NOT (${inner})`);
          } else if (val === null) {
            parts.push(`${colRef} IS NOT NULL`);
          } else {
            parts.push(`${colRef} != ${this.addParam(field, column, val)}`);
          }
          break;

        case "lt":
          parts.push(`${colRef} < ${this.addParam(field, column, val)}`);
          break;

        case "lte":
          parts.push(`${colRef} <= ${this.addParam(field, column, val)}`);
          break;

        case "gt":
          parts.push(`${colRef} > ${this.addParam(field, column, val)}`);
          break;

        case "gte":
          parts.push(`${colRef} >= ${this.addParam(field, column, val)}`);
          break;

        case "in":
          if (Array.isArray(val) && val.length > 0) {
            const items = val
              .map((v) => this.addParam(field, column, v))
              .join(", ");
            parts.push(`${colRef} IN (${items})`);
          } else if (Array.isArray(val) && val.length === 0) {
            parts.push("1 = 0");
          }
          break;

        case "notIn":
          if (Array.isArray(val) && val.length > 0) {
            const items = val
              .map((v) => this.addParam(field, column, v))
              .join(", ");
            parts.push(`${colRef} NOT IN (${items})`);
          }
          break;

        case "between":
          if (Array.isArray(val) && val.length === 2) {
            const low = this.addParam(field, column, val[0]);
            const high = this.addParam(field, column, val[1]);
            parts.push(`${colRef} BETWEEN ${low} AND ${high}`);
          }
          break;

        case "contains":
          parts.push(
            this.buildLike(colRef, `%${escapeLikePattern(String(val))}%`, mode),
          );
          break;

        case "startsWith":
          parts.push(
            this.buildLike(colRef, `${escapeLikePattern(String(val))}%`, mode),
          );
          break;

        case "endsWith":
          parts.push(
            this.buildLike(colRef, `%${escapeLikePattern(String(val))}`, mode),
          );
          break;

        default:
          throw new Error(
            `Unknown where operator "${key}" for column "${column}" in "${this.model.table}".`,
          );
      }
    }

    return parts.join(" AND ");
  }

  private buildLike(
    colRef: string,
    pattern: string,
    mode?: "default" | "insensitive",
  ): string {
    const placeholder = this.paramBag.add(pattern);
    if (mode === "insensitive") {
      if (this.engine === "postgres") {
        return `${colRef} ILIKE ${placeholder} ESCAPE '!'`;
      }
      return `LOWER(${colRef}) LIKE LOWER(${placeholder}) ESCAPE '!'`;
    }
    return `${colRef} LIKE ${placeholder} ESCAPE '!'`;
  }
}

export default WhereBuilder;
