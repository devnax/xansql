import type Model from "../Model.js";
import { runAfterModelHook, runBeforeModelHook } from "../hooks.js";
import { findPrimaryKeyColumn, getModelDb } from "../registry.js";
import type { DeleteArgs, SelectArgs } from "../types.js";
import FindExecutor from "./FindExecutor.js";
import UpdateExecutor from "./UpdateExecutor.js";
import WhereBuilder from "./WhereBuilder.js";
import {
  AliasAllocator,
  SqlParamBag,
  chunkValues,
  cleanupFileRefs,
  isOneField,
  isPlainObject,
  quoteIdent,
} from "./sqlUtils.js";

class DeleteExecutor {
  constructor(
    private args: DeleteArgs<any>,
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
          "delete",
          "beforeDelete",
          this.args,
        );
      }
      const result = await this.runInternal();
      if (!this.isSubquery) {
        return runAfterModelHook(
          db,
          this.model,
          "delete",
          "afterDelete",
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

    if (
      !this.args.where ||
      (!isPlainObject(this.args.where) && !Array.isArray(this.args.where))
    ) {
      throw new Error(
        `"where" is required for "${this.model.table}.delete".`,
      );
    }

    const idRows = await new FindExecutor(
      {
        select: { [pkCol]: true },
        where: this.args.where,
        debug: this.args.debug,
        primary: true,
        transform: false,
      },
      this.model,
    ).execute();

    const targetIds = idRows
      .map((r) => r[pkCol])
      .filter((v) => v !== null && v !== undefined);

    if (targetIds.length === 0) {
      return [];
    }

    const fileCols = Object.entries(this.model.schema)
      .filter(([, f]) => f.meta.kind === "file")
      .map(([col]) => col);

    const fileRefs: string[] = [];
    if (fileCols.length > 0 && db.hasFileStorage) {
      const fileSelect: SelectArgs<any> = {};
      for (const c of fileCols) fileSelect[c] = true;
      for (const idChunk of chunkValues(targetIds)) {
        const fileRows = await new FindExecutor(
          {
            select: fileSelect,
            where: { [pkCol]: { in: idChunk } },
            debug: false,
            primary: true,
            transform: false,
          },
          this.model,
        ).execute();
        for (const row of fileRows) {
          for (const c of fileCols) {
            if (typeof row[c] === "string" && row[c]) {
              fileRefs.push(row[c] as string);
            }
          }
        }
      }
    }

    const results: Record<string, unknown>[] = [];
    if (!this.isSubquery) {
      for (const idChunk of chunkValues(targetIds)) {
        const rows = await new FindExecutor(
          {
            select: this.args.select,
            where: { [pkCol]: { in: idChunk } },
            debug: this.args.debug,
            primary: true,
            transform: this.args.transform,
          },
          this.model,
        ).execute();
        results.push(...rows);
      }
    }

    await this.handleReferencingModels(targetIds, pkCol);

    for (const idChunk of chunkValues(targetIds)) {
      const allocator = new AliasAllocator();
      const alias = allocator.next();
      const paramBag = new SqlParamBag(engine);
      const wargs = new WhereBuilder(
        { [pkCol]: { in: idChunk } },
        this.model,
        engine,
        alias,
        allocator,
        paramBag,
      );

      const sql =
        engine === "mysql"
          ? `DELETE ${alias} FROM ${quoteIdent(this.model.table, engine)} AS ${alias} ${wargs.sql}`.trim()
          : `DELETE FROM ${quoteIdent(this.model.table, engine)} AS ${alias} ${wargs.sql}`.trim();

      await db.query(sql, paramBag.values, {
        debug: this.args.debug,
        skipReplicaSync: true,
      });
      await db.replicateWrite(sql, paramBag.values);
    }

    if (fileRefs.length > 0) {
      await cleanupFileRefs(db, fileRefs);
    }

    await db.invalidateCacheTags([this.model.table]);
    await db.notifyRealtimeWrite(this.model.table, "delete");

    return results;
  }

  private async handleReferencingModels(
    targetIds: unknown[],
    targetPkCol: string,
  ): Promise<void> {
    const db = getModelDb(this.model);

    for (const other of db.models.values()) {
      const otherPk = findPrimaryKeyColumn(other);
      const isSelf = other.table === this.model.table;

      for (const [col, field] of Object.entries(other.schema)) {
        if (!isOneField(field) || field.schema !== this.model.constructor) {
          continue;
        }

        if (
          field.onDeleteAction === "RESTRICT" ||
          field.onDeleteAction === "NO ACTION"
        ) {
          continue;
        }

        const notInClause = isSelf
          ? targetIds.length <= 500
            ? { [otherPk]: { notIn: targetIds } }
            : { AND: chunkValues(targetIds).map((c) => ({ [otherPk]: { notIn: c } })) }
          : null;

        for (const idChunk of chunkValues(targetIds)) {
          const whereClause = notInClause
            ? { AND: [{ [col]: { in: idChunk } }, notInClause] }
            : { [col]: { in: idChunk } };

          if (
            field.meta.nullable &&
            (!field.onDeleteAction || field.onDeleteAction === "SET NULL")
          ) {
            await new UpdateExecutor(
              {
                data: { [col]: null },
                where: whereClause as any,
                debug: this.args.debug,
              },
              other,
              true,
            ).execute();
            continue;
          }

          await new DeleteExecutor(
            {
              where: whereClause as any,
              debug: this.args.debug,
            },
            other,
            true,
          ).execute();
        }
      }
    }
    void targetPkCol;
  }
}

export default DeleteExecutor;
