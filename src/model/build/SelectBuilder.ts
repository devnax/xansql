import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import { findPrimaryKeyColumn } from "../registry.js";
import type { SelectArgs } from "../types.js";
import {
  assertColumnExists,
  getScalarColumns,
  isManyField,
  isOneField,
  isPlainObject,
  quoteIdent,
} from "./sqlUtils.js";

class SelectBuilder {
  readonly sqlColumns: string[] = [];
  readonly requestedColumns = new Set<string>();
  readonly relations: Record<string, SelectArgs<any> | undefined> = {};

  constructor(
    select: SelectArgs<any> | undefined,
    private model: Model,
    private engine: DialectEngine,
  ) {
    const scalarSelected: string[] = [];
    const oneRelationFkCols: string[] = [];
    let hasAnyTruthyEntry = false;

    if (select && isPlainObject(select)) {
      for (const [col, val] of Object.entries(select)) {
        if (!val) continue;
        hasAnyTruthyEntry = true;

        const field = assertColumnExists(this.model, col, "select");

        if (isManyField(field) || isOneField(field)) {
          if (val !== true && !isPlainObject(val)) {
            throw new Error(
              `Invalid select value for relation "${col}" in "${this.model.table}". Expected boolean or field selection object.`,
            );
          }
          this.relations[col] = val === true ? undefined : (val as SelectArgs<any>);
          this.requestedColumns.add(col);
          if (isOneField(field)) {
            oneRelationFkCols.push(col);
          }
        } else {
          scalarSelected.push(col);
          this.requestedColumns.add(col);
        }
      }
    }

    if (!hasAnyTruthyEntry) {
      const allScalars = getScalarColumns(this.model);
      for (const col of allScalars) {
        scalarSelected.push(col);
        this.requestedColumns.add(col);
      }
    }

    const combined: string[] = [...scalarSelected];

    const pkCol = findPrimaryKeyColumn(this.model);
    const hasManyRelation = Object.keys(this.relations).some((col) =>
      isManyField(this.model.schema[col]),
    );
    if (hasManyRelation && !combined.includes(pkCol)) {
      combined.unshift(pkCol);
    }

    for (const fkCol of oneRelationFkCols) {
      if (!combined.includes(fkCol)) {
        combined.push(fkCol);
      }
    }

    if (combined.length === 0) {
      combined.push(pkCol);
    }

    this.sqlColumns = combined;
  }

  toSql(alias: string): string {
    return this.sqlColumns
      .map((col) => `${alias}.${quoteIdent(col, this.engine)}`)
      .join(", ");
  }

  toBareSql(): string {
    return this.sqlColumns
      .map((col) => quoteIdent(col, this.engine))
      .join(", ");
  }
}

export default SelectBuilder;
