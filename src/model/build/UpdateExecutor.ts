import type Model from "../Model";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry";
import type { SelectArgs, UpdateArgs, UpdateManyArgs } from "../types";
import FindExecutor from "./FindExecutor";
import WhereBuilder from "./WhereBuilder";
import {
  AliasAllocator,
  assertColumnExists,
  cleanupFileRefs,
  isManyField,
  isPlainObject,
  prepareWriteSqlValue,
  quoteIdent,
} from "./sqlUtils";

class UpdateExecutor {
  constructor(
    private args: UpdateArgs<any>,
    private model: Model,
    private isSubquery = false,
  ) {}

  async execute(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const run = () => this.runInternal();

    if (!this.isSubquery && this.args.transaction !== false) {
      return db.transaction(run);
    }
    return run();
  }

  private async runInternal(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const engine = db.config.dialect.engine;
    const pkCol = findPrimaryKeyColumn(this.model);
    const data = this.args.data;

    if (!isPlainObject(data)) {
      throw new Error(
        `Expected "data" for "${this.model.table}.update" to be an object.`,
      );
    }
    if (
      !this.args.where ||
      (!isPlainObject(this.args.where) && !Array.isArray(this.args.where))
    ) {
      throw new Error(
        `"where" is required for "${this.model.table}.update".`,
      );
    }
    if (pkCol in data) {
      throw new Error(
        `Cannot update primary key "${pkCol}" in "${this.model.table}".`,
      );
    }

    const matchingRows = await new FindExecutor(
      {
        select: { [pkCol]: true },
        where: this.args.where,
        debug: this.args.debug,
      },
      this.model,
    ).execute();

    const targetIds = matchingRows
      .map((r) => r[pkCol])
      .filter((v) => v !== null && v !== undefined);

    if (targetIds.length === 0) {
      return [];
    }

    const setClauses: string[] = [];
    const manyRelations: Record<string, UpdateManyArgs<any>> = {};
    const uploadedRefs: string[] = [];
    const replacedFileCols: string[] = [];

    try {
      for (const [col, val] of Object.entries(data)) {
        if (val === undefined) continue;
        const field = assertColumnExists(this.model, col, "update");

        if (isManyField(field)) {
          if (!isPlainObject(val) || !isPlainObject(val.data)) {
            throw new Error(
              `Invalid nested update payload for relation "${col}" in "${this.model.table}".`,
            );
          }
          manyRelations[col] = val as UpdateManyArgs<any>;
          continue;
        }

        if (
          field.meta.kind === "file" &&
          typeof File !== "undefined" &&
          val instanceof File
        ) {
          replacedFileCols.push(col);
        }

        const sqlVal = await prepareWriteSqlValue(
          db,
          this.model,
          col,
          field,
          val,
          uploadedRefs,
        );
        setClauses.push(`${quoteIdent(col, engine)} = ${sqlVal}`);
      }

      for (const [col, field] of Object.entries(this.model.schema)) {
        if (field.meta.onUpdate && !(col in data)) {
          const sqlVal = await prepareWriteSqlValue(
            db,
            this.model,
            col,
            field,
            new Date(),
            uploadedRefs,
          );
          setClauses.push(`${quoteIdent(col, engine)} = ${sqlVal}`);
        }
      }

      if (setClauses.length === 0 && Object.keys(manyRelations).length === 0) {
        throw new Error(
          `No valid fields provided to update in "${this.model.table}".`,
        );
      }

      let oldFileRefs: string[] = [];
      if (
        replacedFileCols.length > 0 &&
        (db.config.file || (typeof window !== "undefined" && db.config.bridge?.basepath))
      ) {
        const oldSelect: SelectArgs<any> = {};
        for (const c of replacedFileCols) oldSelect[c] = true;
        const oldRows = await new FindExecutor(
          {
            select: oldSelect,
            where: { [pkCol]: { in: targetIds } },
            debug: false,
          },
          this.model,
        ).execute();
        for (const row of oldRows) {
          for (const c of replacedFileCols) {
            if (typeof row[c] === "string" && row[c]) {
              oldFileRefs.push(row[c] as string);
            }
          }
        }
      }

      if (setClauses.length > 0) {
        const allocator = new AliasAllocator();
        const alias = allocator.next();
        const wargs = new WhereBuilder(
          { [pkCol]: { in: targetIds } },
          this.model,
          engine,
          alias,
          allocator,
        );
        const tableRef =
          engine === "mysql"
            ? `${quoteIdent(this.model.table, engine)} ${alias}`
            : `${quoteIdent(this.model.table, engine)} AS ${alias}`;
        const sql = `UPDATE ${tableRef} SET ${setClauses.join(", ")} ${wargs.sql}`.trim();
        await db.query(sql, this.args.debug);
      }

      if (oldFileRefs.length > 0) {
        await cleanupFileRefs(db, oldFileRefs);
      }

      for (const [col, relArgs] of Object.entries(manyRelations)) {
        const field = this.model.schema[col];
        if (!isManyField(field)) continue;
        const targetModel = resolveRelationModel(this.model, field.schema);
        const targetFk = field.columnName;
        const scopedWhere = (
          relArgs.where
            ? { AND: [relArgs.where, { [targetFk]: { in: targetIds } }] }
            : { [targetFk]: { in: targetIds } }
        ) as any;

        await new UpdateExecutor(
          {
            data: relArgs.data,
            where: scopedWhere,
            debug: this.args.debug,
          },
          targetModel,
          true,
        ).execute();
      }
    } catch (error) {
      await cleanupFileRefs(db, uploadedRefs);
      throw error;
    }

    if (this.isSubquery) {
      return [];
    }

    return new FindExecutor(
      {
        select: this.args.select ?? this.buildDefaultSelect(data, this.model),
        where: { [pkCol]: { in: targetIds } },
        debug: this.args.debug,
      },
      this.model,
    ).execute();
  }

  private buildDefaultSelect(
    data: Record<string, unknown>,
    model: Model,
  ): SelectArgs<any> | undefined {
    const select: Record<string, any> = {};
    let hasRelation = false;

    for (const [col, val] of Object.entries(data)) {
      const field = model.schema[col];
      if (!field || !isManyField(field) || !isPlainObject(val)) continue;
      hasRelation = true;
      const targetModel = resolveRelationModel(model, field.schema);
      const relUpdate = val as UpdateManyArgs<any>;
      const nestedSelect = this.buildDefaultSelect(
        relUpdate.data as Record<string, unknown>,
        targetModel,
      );
      select[col] = nestedSelect ?? true;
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

export default UpdateExecutor;
