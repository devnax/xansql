import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import { findPrimaryKeyColumn, resolveRelationModel } from "../registry.js";
import type { OrderArgs, OrderDirection } from "../types.js";
import {
  AliasAllocator,
  assertColumnExists,
  isManyField,
  isOneField,
  isPlainObject,
  quoteIdent,
} from "./sqlUtils.js";

function normalizeDirection(dir: unknown, column: string, table: string): OrderDirection {
  if (dir !== "asc" && dir !== "desc") {
    throw new Error(
      `Invalid order direction "${String(dir)}" for column "${column}" in "${table}". Expected "asc" or "desc".`,
    );
  }
  return dir;
}

class OrderBuilder {
  readonly clauses: string[] = [];
  readonly relationOrders: Record<string, OrderArgs<any>> = {};

  get sql(): string {
    return this.clauses.length ? `ORDER BY ${this.clauses.join(", ")}` : "";
  }

  constructor(
    order: OrderArgs<any> | undefined,
    private model: Model,
    private engine: DialectEngine,
    private alias: string,
    private allocator: AliasAllocator,
  ) {
    if (!order || !isPlainObject(order)) return;

    for (const [col, val] of Object.entries(order)) {
      if (val === undefined) continue;

      const field = assertColumnExists(this.model, col, "order");

      if (isManyField(field)) {
        if (!isPlainObject(val)) {
          throw new Error(
            `Order for many-relation "${col}" in "${this.model.table}" must be an object.`,
          );
        }
        this.relationOrders[col] = val as OrderArgs<any>;
        continue;
      }

      if (isOneField(field)) {
        if (val === "asc" || val === "desc") {
          this.clauses.push(
            `${this.alias}.${quoteIdent(col, this.engine)} ${val.toUpperCase()}`,
          );
          continue;
        }
        if (!isPlainObject(val)) {
          throw new Error(
            `Invalid order value for relation "${col}" in "${this.model.table}".`,
          );
        }
        this.relationOrders[col] = val as OrderArgs<any>;
        const targetModel = resolveRelationModel(this.model, field.schema);
        this.appendOneRelationOrder(col, targetModel, val as Record<string, unknown>);
        continue;
      }

      const dir = normalizeDirection(val, col, this.model.table);
      this.clauses.push(
        `${this.alias}.${quoteIdent(col, this.engine)} ${dir.toUpperCase()}`,
      );
    }
  }

  private appendOneRelationOrder(
    fkColumn: string,
    targetModel: Model,
    nestedOrder: Record<string, unknown>,
  ): void {
    const targetPk = findPrimaryKeyColumn(targetModel);
    for (const [targetCol, targetDir] of Object.entries(nestedOrder)) {
      if (targetDir === undefined) continue;
      const targetField = assertColumnExists(targetModel, targetCol, "order");
      if (isManyField(targetField) || isOneField(targetField)) {
        continue;
      }
      const dir = normalizeDirection(targetDir, targetCol, targetModel.table);
      const ralias = this.allocator.next();
      const subquery = `(SELECT ${ralias}.${quoteIdent(targetCol, this.engine)} FROM ${quoteIdent(targetModel.table, this.engine)} AS ${ralias} WHERE ${ralias}.${quoteIdent(targetPk, this.engine)} = ${this.alias}.${quoteIdent(fkColumn, this.engine)} LIMIT 1)`;
      this.clauses.push(`${subquery} ${dir.toUpperCase()}`);
    }
  }
}

export default OrderBuilder;
