import type { DialectEngine } from "../../dialect/types";
import type Model from "../Model";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry";
import type { CreateArgs, SelectArgs } from "../types";
import FindExecutor from "./FindExecutor";
import {
  assertColumnExists,
  cleanupFileRefs,
  isManyField,
  isOneField,
  isPlainObject,
  prepareWriteSqlValue,
  quoteIdent,
} from "./sqlUtils";

class CreateExecutor {
  constructor(
    private args: CreateArgs<any>,
    private model: Model,
    private isSubquery = false,
  ) {}

  async execute(): Promise<Record<string, unknown>[] | unknown> {
    const db = getModelDb(this.model);
    const run = () => this.runInternal();

    if (!this.isSubquery && this.args.transaction !== false) {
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

    return new FindExecutor(
      {
        select,
        where: { [pkCol]: { in: validIds } },
        debug: this.args.debug,
      },
      this.model,
    ).execute();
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
    const sqlValues: string[] = [];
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
            sqlValues.push(
              await prepareWriteSqlValue(
                db,
                this.model,
                col,
                field,
                data[col],
                uploadedRefs,
              ),
            );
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
        } else if (isOneField(field) && field.meta.nullable) {
          resolved = null;
        } else {
          resolved = undefined;
        }

        columnNames.push(quoteIdent(col, engine));
        sqlValues.push(
          await prepareWriteSqlValue(
            db,
            this.model,
            col,
            field,
            resolved,
            uploadedRefs,
          ),
        );
      }

      const sql = this.buildInsertSql(engine, columnNames, sqlValues, pkCol);
      const res = await db.query<Record<string, unknown>>(sql, this.args.debug);

      let insertId: unknown = data[pkCol] ?? res.insertId;
      if (engine === "postgres" && res.results.length > 0) {
        insertId = res.results[0][pkCol] ?? insertId;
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
    sqlValues: string[],
    pkCol: string,
  ): string {
    const tableIdent = quoteIdent(this.model.table, engine);
    const returning =
      engine === "postgres" ? ` RETURNING ${quoteIdent(pkCol, engine)}` : "";

    if (columnNames.length === 0) {
      if (engine === "mysql") {
        return `INSERT INTO ${tableIdent} () VALUES ()`;
      }
      return `INSERT INTO ${tableIdent} DEFAULT VALUES${returning}`;
    }

    return `INSERT INTO ${tableIdent} (${columnNames.join(", ")}) VALUES (${sqlValues.join(", ")})${returning}`;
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
