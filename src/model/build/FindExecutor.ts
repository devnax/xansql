import type { DialectEngine, DialectRow } from "../../dialect/types.js";
import { TRANSFORM } from "../fields/XQLField.js";
import type Model from "../Model.js";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry.js";
import type { FindArgs } from "../types.js";
import LimitBuilder from "./LimitBuilder.js";
import OrderBuilder from "./OrderBuilder.js";
import SelectBuilder from "./SelectBuilder.js";
import WhereBuilder from "./WhereBuilder.js";
import {
  AliasAllocator,
  SqlParamBag,
  assertScalarColumn,
  chunkValues,
  isManyField,
  isOneField,
  isPlainObject,
  normalizeSqlParamValue,
  parseSqlValue,
  quoteIdent,
} from "./sqlUtils.js";

type SubQueryInfo = {
  column: string;
  ins: unknown[];
};

const SUBQUERY_FK = Symbol("subqueryFk");

class FindExecutor {
  constructor(
    private args: FindArgs<any>,
    private model: Model,
    private subQueryInfo?: SubQueryInfo,
  ) {}

  async execute(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const engine = db.config.dialect.engine;
    const allocator = new AliasAllocator();
    const alias = allocator.next();
    const paramBag = new SqlParamBag(engine);

    const sargs = new SelectBuilder(this.args.select, this.model, engine);
    const wargs = new WhereBuilder(
      this.args.where ?? {},
      this.model,
      engine,
      alias,
      allocator,
      paramBag,
    );
    const oargs = new OrderBuilder(
      this.args.order,
      this.model,
      engine,
      alias,
      allocator,
    );
    const largs = new LimitBuilder(this.args.limit, this.model, engine);

    const distinctArg = this.args.distinct;
    const distinctCols = Array.isArray(distinctArg) ? [...distinctArg] : [];
    for (const col of distinctCols) {
      assertScalarColumn(this.model, col, "distinct");
    }

    // Ensure scalar/one-FK columns referenced by ORDER BY exist in inner SELECT when using ROW_NUMBER() distinct wrapping
    if (distinctCols.length > 0 && isPlainObject(this.args.order)) {
      for (const col of Object.keys(this.args.order)) {
        const field = this.model.schema[col];
        if (field && !isManyField(field) && !sargs.sqlColumns.includes(col)) {
          sargs.sqlColumns.push(col);
        }
      }
    }

    const groupCols = Array.isArray(this.args.group) ? [...this.args.group] : [];
    for (const col of groupCols) {
      assertScalarColumn(this.model, col, "group");
    }

    const subInfo = this.subQueryInfo;
    if (subInfo) {
      if (!sargs.sqlColumns.includes(subInfo.column)) {
        sargs.sqlColumns.push(subInfo.column);
      }
      const field = this.model.schema[subInfo.column];
      const uniqueIns = [...new Set(subInfo.ins)];
      if (uniqueIns.length === 0) {
        return [];
      }
      const placeholders = uniqueIns
        .map((v) =>
          paramBag.add(
            normalizeSqlParamValue(field, v, engine, subInfo.column),
          ),
        )
        .join(", ");
      wargs.parts.push(
        `${alias}.${quoteIdent(subInfo.column, engine)} IN (${placeholders})`,
      );
      if (distinctCols.length > 0 && !distinctCols.includes(subInfo.column)) {
        distinctCols.push(subInfo.column);
      }
    }

    const sql = this.buildSelectSql({
      engine,
      alias,
      sargs,
      wargs,
      oargs,
      largs,
      distinctBool: distinctArg === true,
      distinctCols,
      groupCols,
      subInfo,
    });

    const queryResult = await db.query<DialectRow>(sql, paramBag.values, {
      debug: this.args.debug,
      primary: this.args.primary,
    });
    const rows = queryResult.results;
    if (rows.length === 0) {
      return [];
    }

    this.parseRowValues(rows);
    if (
      subInfo &&
      Object.prototype.hasOwnProperty.call(sargs.relations, subInfo.column)
    ) {
      for (const row of rows) {
        (row as any)[SUBQUERY_FK] = row[subInfo.column];
      }
    }
    await this.hydrateRelations(rows, sargs, oargs, largs);

    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (subInfo && key === subInfo.column) continue;
        if (!sargs.requestedColumns.has(key)) {
          delete row[key];
        }
      }
    }

    if (this.args.transform !== false) {
      this.applyFieldTransforms(rows, sargs.requestedColumns, subInfo?.column);
    }

    return rows;
  }

  private applyFieldTransforms(
    rows: DialectRow[],
    requestedColumns: Set<string>,
    skipColumn?: string,
  ): void {
    for (const row of rows) {
      for (const col of requestedColumns) {
        if (col === skipColumn) continue;
        if (!Object.prototype.hasOwnProperty.call(row, col)) continue;
        const field = this.model.schema[col];
        if (!field || isManyField(field) || isOneField(field)) continue;
        const nextVal = field[TRANSFORM](row[col], row);
        if (nextVal === undefined) {
          delete row[col];
        } else {
          row[col] = nextVal;
        }
      }
    }
  }

  private buildSelectSql(params: {
    engine: DialectEngine;
    alias: string;
    sargs: SelectBuilder;
    wargs: WhereBuilder;
    oargs: OrderBuilder;
    largs: LimitBuilder;
    distinctBool: boolean;
    distinctCols: string[];
    groupCols: string[];
    subInfo?: SubQueryInfo;
  }): string {
    const {
      engine,
      alias,
      sargs,
      wargs,
      oargs,
      largs,
      distinctBool,
      distinctCols,
      groupCols,
      subInfo,
    } = params;

    const tableRef = `${quoteIdent(this.model.table, engine)} AS ${alias}`;
    const pkCol = findPrimaryKeyColumn(this.model);
    const groupSql = groupCols.length
      ? `GROUP BY ${groupCols.map((c) => `${alias}.${quoteIdent(c, engine)}`).join(", ")}`
      : "";

    if (distinctCols.length > 0) {
      const partitionSql = distinctCols
        .map((c) => `${alias}.${quoteIdent(c, engine)}`)
        .join(", ");
      const defaultOrder = `ORDER BY ${alias}.${quoteIdent(pkCol, engine)} ASC`;
      const orderSql = oargs.sql || defaultOrder;
      const bareCols = sargs.toBareSql();

      let sql = `SELECT ${bareCols} FROM (SELECT ${sargs.toSql(alias)}, ROW_NUMBER() OVER (PARTITION BY ${partitionSql} ${orderSql}) AS _xan_distinct_rn FROM ${tableRef} ${wargs.sql} ${groupSql}) AS ${alias} WHERE _xan_distinct_rn = 1 ${orderSql}`;

      if (!subInfo && largs.sql) {
        sql = `${sql} ${largs.sql}`;
      } else if (subInfo && largs.sql) {
        const subColIdent = quoteIdent(subInfo.column, engine);
        sql = `SELECT ${bareCols} FROM (SELECT ${bareCols}, ROW_NUMBER() OVER (PARTITION BY ${subColIdent} ${orderSql}) AS _xan_sub_rn FROM (${sql}) AS ${alias}) AS ${alias} WHERE _xan_sub_rn > ${largs.skip} AND _xan_sub_rn <= ${largs.take + largs.skip}`;
      }

      return sql.replace(/\s+/g, " ").trim();
    }

    if (subInfo && largs.take > 0) {
      const bareCols = sargs.toBareSql();
      const defaultOrder = `ORDER BY ${alias}.${quoteIdent(pkCol, engine)} ASC`;
      const orderSql = oargs.sql || defaultOrder;
      const sql = `SELECT ${bareCols} FROM (SELECT ${sargs.toSql(alias)}, ROW_NUMBER() OVER (PARTITION BY ${alias}.${quoteIdent(subInfo.column, engine)} ${orderSql}) AS _xan_sub_rn FROM ${tableRef} ${wargs.sql} ${groupSql}) AS ${alias} WHERE _xan_sub_rn > ${largs.skip} AND _xan_sub_rn <= ${largs.take + largs.skip}`;
      return sql.replace(/\s+/g, " ").trim();
    }

    const distinctKeyword = distinctBool ? "DISTINCT " : "";
    const sql = `SELECT ${distinctKeyword}${sargs.toSql(alias)} FROM ${tableRef} ${wargs.sql} ${groupSql} ${oargs.sql} ${largs.sql}`;
    return sql.replace(/\s+/g, " ").trim();
  }

  private parseRowValues(rows: Record<string, unknown>[]): void {
    for (const row of rows) {
      for (const col of Object.keys(row)) {
        const field = this.model.schema[col];
        if (!field || isManyField(field)) continue;
        row[col] = parseSqlValue(field, row[col]);
      }
    }
  }

  private async hydrateRelations(
    rows: Record<string, unknown>[],
    sargs: SelectBuilder,
    oargs: OrderBuilder,
    largs: LimitBuilder,
  ): Promise<void> {
    const relationEntries = Object.entries(sargs.relations);
    if (relationEntries.length === 0) return;

    const parentPk = findPrimaryKeyColumn(this.model);

    for (const [col, relSelect] of relationEntries) {
      const field = this.model.schema[col];
      const targetModel = resolveRelationModel(this.model, (field as any).schema);
      const targetPk = findPrimaryKeyColumn(targetModel);

      const mergedArgs: FindArgs<any> = {
        select: relSelect,
        order: oargs.relationOrders[col],
        limit: largs.relationLimits[col],
        debug: this.args.debug,
        primary: this.args.primary,
        transform: this.args.transform,
      };

      if (isManyField(field)) {
        const targetFk = field.columnName;
        const parentIds = rows
          .map((r) => r[parentPk])
          .filter((v) => v !== null && v !== undefined);

        for (const row of rows) {
          row[col] = [];
        }

        if (parentIds.length === 0) continue;

        const hasExplicitSelect = Boolean(
          mergedArgs.select && Object.values(mergedArgs.select).some(Boolean),
        );
        const fkExplicitlySelected =
          !hasExplicitSelect ||
          Boolean((mergedArgs.select as Record<string, unknown>)[targetFk]);

        const grouped = new Map<unknown, Record<string, unknown>[]>();
        for (const idChunk of chunkValues(parentIds)) {
          const childRows = await new FindExecutor(mergedArgs, targetModel, {
            column: targetFk,
            ins: idChunk,
          }).execute();

          const fkField =
            this.args.transform !== false && fkExplicitlySelected
              ? targetModel.schema[targetFk]
              : undefined;
          for (const child of childRows) {
            const hasSubFk = SUBQUERY_FK in child;
            const parentKey = hasSubFk
              ? (child as any)[SUBQUERY_FK]
              : child[targetFk];
            if (hasSubFk) {
              delete (child as any)[SUBQUERY_FK];
            }
            if (!fkExplicitlySelected) {
              delete child[targetFk];
            } else if (fkField && !isManyField(fkField) && !isOneField(fkField)) {
              const nextFk = fkField[TRANSFORM](parentKey, child);
              if (nextFk === undefined) {
                delete child[targetFk];
              } else {
                child[targetFk] = nextFk;
              }
            }
            const bucket = grouped.get(parentKey);
            if (bucket) {
              bucket.push(child);
            } else {
              grouped.set(parentKey, [child]);
            }
          }
        }

        for (const row of rows) {
          const children = grouped.get(row[parentPk]);
          if (children) {
            row[col] = children;
          }
        }
      } else if (isOneField(field)) {
        const fkValues = rows
          .map((r) => r[col])
          .filter((v) => v !== null && v !== undefined);

        const hasExplicitSelect = Boolean(
          mergedArgs.select && Object.values(mergedArgs.select).some(Boolean),
        );
        const pkExplicitlySelected =
          !hasExplicitSelect ||
          Boolean((mergedArgs.select as Record<string, unknown>)[targetPk]);

        const byId = new Map<unknown, Record<string, unknown>>();
        if (fkValues.length > 0) {
          for (const idChunk of chunkValues(fkValues)) {
            const relatedRows = await new FindExecutor(mergedArgs, targetModel, {
              column: targetPk,
              ins: idChunk,
            }).execute();

            const pkField =
              this.args.transform !== false && pkExplicitlySelected
                ? targetModel.schema[targetPk]
                : undefined;
            for (const relRow of relatedRows) {
              const pkVal = relRow[targetPk];
              if (!pkExplicitlySelected) {
                delete relRow[targetPk];
              } else if (pkField && !isManyField(pkField) && !isOneField(pkField)) {
                const nextPk = pkField[TRANSFORM](pkVal, relRow);
                if (nextPk === undefined) {
                  delete relRow[targetPk];
                } else {
                  relRow[targetPk] = nextPk;
                }
              }
              byId.set(pkVal, relRow);
            }
          }
        }

        for (const row of rows) {
          const fkVal = row[col];
          row[col] =
            fkVal !== null && fkVal !== undefined
              ? (byId.get(fkVal) ?? null)
              : null;
        }
      }
    }
  }
}

export default FindExecutor;
