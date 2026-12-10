import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry.js";
import type { CreateArgs, SelectArgs } from "../types.js";
import FindExecutor from "./FindExecutor.js";
import {
  SqlParamBag,
  assertColumnExists,
  chunkValues,
  cleanupFileRefs,
  isManyField,
  isOneField,
  isPlainObject,
  prepareWriteSqlParam,
  quoteIdent,
} from "./sqlUtils.js";

class CreateExecutor {
  constructor(
    private args: CreateArgs<any>,
    private model: Model,
    private isSubquery = false,
  ) {}

  async execute(): Promise<Record<string, unknown>[] | unknown> {
    const db = getModelDb(this.model);
    const run = () => this.runInternal();

    const useTx = !this.isSubquery && (this.args.transaction ?? !db.inTransaction);
    if (useTx) {
      return db.transaction(run);
    }
    return run();
  }

  private async runInternal(): Promise<Record<string, unknown>[] | unknown> {
    const data = this.args.data;
    const items = Array.isArray(data) ? data : [data];

    for (const item of items) {
      this.validateShape(item);
    }

    const insertIds: unknown[] = [];
    for (const item of items) {
      const id = await this.insertSingle(item);
      insertIds.push(id);
    }

    if (this.isSubquery) {
      return Array.isArray(data) ? insertIds : insertIds[0];
    }

    const pkCol = findPrimaryKeyColumn(this.model);
    const validIds = insertIds.filter((id) => id !== null && id !== undefined);
    if (validIds.length === 0) {
      return [];
    }

    const select =
      this.args.select ?? this.buildDefaultSelect(items, this.model);

    const results: Record<string, unknown>[] = [];
    for (const idChunk of chunkValues(validIds)) {
      const rows = await new FindExecutor(
        {
          select,
          where: { [pkCol]: { in: idChunk } },
          debug: this.args.debug,
          primary: true,
        },
        this.model,
      ).execute();
      results.push(...rows);
    }
    return results;
  }

  private validateShape(item: unknown): asserts item is Record<string, unknown> {
    if (!isPlainObject(item)) {
      throw new Error(
        `Expected "data" item for "${this.model.table}" to be an object.`,
      );
    }
    for (const col of Object.keys(item)) {
      assertColumnExists(this.model, col, "create");
    }
  }

  private async insertSingle(data: Record<string, unknown>): Promise<unknown> {
    const db = getModelDb(this.model);
    const engine = db.config.dialect.engine;
    const pkCol = findPrimaryKeyColumn(this.model);
    const schema = this.model.schema;

    const columnNames: string[] = [];
    const placeholders: string[] = [];
    const paramBag = new SqlParamBag(engine);
    const manyRelations: Record<string, unknown> = {};
    const uploadedRefs: string[] = [];

    try {
      for (const [col, field] of Object.entries(schema)) {
        if (isManyField(field)) {
          if (col in data && data[col] !== undefined) {
            manyRelations[col] = data[col];
          }
          continue;
        }

        if (field.meta.kind === "id") {
          if (col in data && data[col] !== undefined) {
            columnNames.push(quoteIdent(col, engine));
            const paramVal = await prepareWriteSqlParam(
              db,
              this.model,
              col,
              field,
              data[col],
              uploadedRefs,
            );
            placeholders.push(paramBag.add(paramVal));
          }
          continue;
        }

        let resolved: unknown;
        if (col in data && data[col] !== undefined) {
          resolved = data[col];
        } else if (field.meta.defaultNow || field.meta.onUpdate) {
          resolved = new Date();
        } else if (field.meta.hasDefault) {
          resolved =
            typeof field.meta.defaultValue === "function"
              ? (field.meta.defaultValue as () => unknown)()
              : field.meta.defaultValue;
        } else if (isOneField(field) && !field.meta.nullable) {
          throw new Error(
            `Foreign key "${col}" in "${this.model.table}" is required.`,
          );
        } else if (field.meta.nullable) {
          resolved = null;
        } else {
          resolved = undefined;
        }

        columnNames.push(quoteIdent(col, engine));
        const paramVal = await prepareWriteSqlParam(
          db,
          this.model,
          col,
          field,
          resolved,
          uploadedRefs,
        );
        placeholders.push(paramBag.add(paramVal));
      }

      const sql = this.buildInsertSql(engine, columnNames, placeholders, pkCol);
      const res = await db.query<Record<string, unknown>>(
        sql,
        paramBag.values,
        { debug: this.args.debug, skipReplicaSync: true },
      );

      let insertId: unknown = data[pkCol] ?? res.insertId;
      if (engine === "postgres" && res.results.length > 0) {
        insertId = res.results[0][pkCol] ?? insertId;
      }

      if (db.hasReplicaSync) {
        const hasExplicitPk =
          pkCol in data && data[pkCol] !== undefined && data[pkCol] !== null;
        if (hasExplicitPk || insertId === null || insertId === undefined) {
          const replicaSql = this.buildInsertSql(
            engine,
            columnNames,
            placeholders,
            pkCol,
            false,
          );
          await db.replicateWrite(replicaSql, paramBag.values);
        } else {
          const replicaBag = new SqlParamBag(engine);
          const replicaCols = [quoteIdent(pkCol, engine), ...columnNames];
          const replicaPlaceholders = [
            replicaBag.add(insertId),
            ...paramBag.values.map((v) => replicaBag.add(v)),
          ];
          const replicaSql = this.buildInsertSql(
            engine,
            replicaCols,
            replicaPlaceholders,
            pkCol,
            false,
          );
          await db.replicateWrite(replicaSql, replicaBag.values);
        }
      }

      if (insertId !== null && insertId !== undefined) {
        for (const [col, relData] of Object.entries(manyRelations)) {
          const field = schema[col];
          if (!isManyField(field)) continue;
          const targetModel = resolveRelationModel(this.model, field.schema);
          const childItems = (Array.isArray(relData) ? relData : [relData]).map(
            (child) => {
              if (!isPlainObject(child)) {
                throw new Error(
                  `Invalid nested relation item for "${col}" in "${this.model.table}".`,
                );
              }
              return { ...child, [field.columnName]: insertId };
            },
          );
          await new CreateExecutor(
            {
              data: childItems,
              debug: this.args.debug,
            },
            targetModel,
            true,
          ).execute();
        }
      }

      return insertId;
    } catch (error) {
      await cleanupFileRefs(db, uploadedRefs);
      throw error;
    }
  }

  private buildInsertSql(
    engine: DialectEngine,
    columnNames: string[],
    placeholders: string[],
    pkCol: string,
    includeReturning = true,
  ): string {
    const tableIdent = quoteIdent(this.model.table, engine);
    const returning =
      includeReturning && engine === "postgres"
        ? ` RETURNING ${quoteIdent(pkCol, engine)}`
        : "";

    if (columnNames.length === 0) {
      if (engine === "mysql") {
        return `INSERT INTO ${tableIdent} () VALUES ()`;
      }
      return `INSERT INTO ${tableIdent} DEFAULT VALUES${returning}`;
    }

    return `INSERT INTO ${tableIdent} (${columnNames.join(", ")}) VALUES (${placeholders.join(", ")})${returning}`;
  }

  private buildDefaultSelect(
    items: Record<string, unknown>[],
    model: Model,
  ): SelectArgs<any> | undefined {
    const select: Record<string, any> = {};
    let hasRelation = false;

    for (const item of items) {
      for (const [col, val] of Object.entries(item)) {
        const field = model.schema[col];
        if (!field || !isManyField(field) || val === undefined) continue;
        hasRelation = true;
        const targetModel = resolveRelationModel(model, field.schema);
        const childItems = Array.isArray(val) ? val : [val];
        const nestedSelect = this.buildDefaultSelect(
          childItems.filter(isPlainObject),
          targetModel,
        );
        select[col] = nestedSelect ?? true;
      }
    }

    if (!hasRelation) return undefined;

    for (const [col, field] of Object.entries(model.schema)) {
      if (!isManyField(field)) {
        select[col] = true;
      }
    }
    return select;
  }
}

export default CreateExecutor;
