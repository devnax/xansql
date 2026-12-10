import type Model from "../Model.js";
import { runAfterModelHook, runBeforeModelHook } from "../hooks.js";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry.js";
import type { SelectArgs, UpdateArgs, UpdateManyArgs } from "../types.js";
import FindExecutor from "./FindExecutor.js";
import WhereBuilder from "./WhereBuilder.js";
import {
  AliasAllocator,
  SqlParamBag,
  assertColumnExists,
  chunkValues,
  cleanupFileRefs,
  isManyField,
  isPlainObject,
  prepareWriteSqlParam,
  quoteIdent,
  validateBridgeUpdateArgs,
} from "./sqlUtils.js";

class UpdateExecutor {
  constructor(
    private args: UpdateArgs<any>,
    private model: Model,
    private isSubquery = false,
  ) {}

  async execute(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const run = async () => {
      if (!this.isSubquery) {
        this.args = await runBeforeModelHook(
          db,
          this.model,
          "update",
          "beforeUpdate",
          this.args,
        );
      }
      const result = await this.runInternal();
      if (!this.isSubquery) {
        return runAfterModelHook(
          db,
          this.model,
          "update",
          "afterUpdate",
          result,
          this.args,
        );
      }
      return result;
    };

    const useTx = !this.isSubquery && (this.args.transaction ?? !db.inTransaction);
    if (useTx) {
      return db.transaction(run);
    }
    return run();
  }

  private async runInternal(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const engine = db.config.dialect.engine;
    const pkCol = findPrimaryKeyColumn(this.model);
    validateBridgeUpdateArgs(this.model, this.args);
    const data = this.args.data as Record<string, unknown>;

    const matchingRows = await new FindExecutor(
      {
        select: { [pkCol]: true },
        where: this.args.where,
        debug: this.args.debug,
        primary: true,
        transform: false,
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
    const setParamBag = new SqlParamBag(engine);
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

        const paramVal = await prepareWriteSqlParam(
          db,
          this.model,
          col,
          field,
          val,
          uploadedRefs,
        );
        const placeholder = setParamBag.add(paramVal);
        setClauses.push(`${quoteIdent(col, engine)} = ${placeholder}`);
      }

      for (const [col, field] of Object.entries(this.model.schema)) {
        if (field.meta.onUpdate && !(col in data)) {
          const paramVal = await prepareWriteSqlParam(
            db,
            this.model,
            col,
            field,
            new Date(),
            uploadedRefs,
          );
          const placeholder = setParamBag.add(paramVal);
          setClauses.push(`${quoteIdent(col, engine)} = ${placeholder}`);
        }
      }

      if (setClauses.length === 0 && Object.keys(manyRelations).length === 0) {
        throw new Error(
          `No valid fields provided to update in "${this.model.table}".`,
        );
      }

      const oldFileRefs: string[] = [];
      if (replacedFileCols.length > 0 && db.hasFileStorage) {
        const oldSelect: SelectArgs<any> = {};
        for (const c of replacedFileCols) oldSelect[c] = true;
        for (const idChunk of chunkValues(targetIds)) {
          const oldRows = await new FindExecutor(
            {
              select: oldSelect,
              where: { [pkCol]: { in: idChunk } },
              debug: false,
              primary: true,
              transform: false,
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
      }

      if (setClauses.length > 0) {
        const tableRef =
          engine === "mysql"
            ? `${quoteIdent(this.model.table, engine)} t0`
            : `${quoteIdent(this.model.table, engine)} AS t0`;

        for (const idChunk of chunkValues(targetIds)) {
          const allocator = new AliasAllocator();
          const alias = allocator.next();
          const chunkBag = new SqlParamBag(engine);
          for (const v of setParamBag.values) {
            chunkBag.add(v);
          }
          const wargs = new WhereBuilder(
            { [pkCol]: { in: idChunk } },
            this.model,
            engine,
            alias,
            allocator,
            chunkBag,
          );
          const sql = `UPDATE ${tableRef} SET ${setClauses.join(", ")} ${wargs.sql}`.trim();
          await db.query(sql, chunkBag.values, {
            debug: this.args.debug,
            skipReplicaSync: true,
          });
          await db.replicateWrite(sql, chunkBag.values);
        }
      }

      if (oldFileRefs.length > 0) {
        await cleanupFileRefs(db, oldFileRefs);
      }

      for (const [col, relArgs] of Object.entries(manyRelations)) {
        const field = this.model.schema[col];
        if (!isManyField(field)) continue;
        const targetModel = resolveRelationModel(this.model, field.schema);
        const targetFk = field.columnName;

        for (const idChunk of chunkValues(targetIds)) {
          const scopedWhere = (
            relArgs.where
              ? { AND: [relArgs.where, { [targetFk]: { in: idChunk } }] }
              : { [targetFk]: { in: idChunk } }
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
      }
    } catch (error) {
      await cleanupFileRefs(db, uploadedRefs);
      throw error;
    }

    await db.invalidateCacheTags([this.model.table]);
    await db.notifyRealtimeWrite(this.model.table, "update");

    if (this.isSubquery) {
      return [];
    }

    const select = this.args.select ?? this.buildDefaultSelect(data, this.model);
    const updatedRows: Record<string, unknown>[] = [];
    for (const idChunk of chunkValues(targetIds)) {
      const rows = await new FindExecutor(
        {
          select,
          where: { [pkCol]: { in: idChunk } },
          debug: this.args.debug,
          primary: true,
          transform: this.args.transform,
        },
        this.model,
      ).execute();
      updatedRows.push(...rows);
    }
    return updatedRows;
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
