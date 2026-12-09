import type Model from "../Model";
import { findPrimaryKeyColumn, getModelDb } from "../registry";
import type { DeleteArgs, SelectArgs } from "../types";
import FindExecutor from "./FindExecutor";
import UpdateExecutor from "./UpdateExecutor";
import WhereBuilder from "./WhereBuilder";
import {
  AliasAllocator,
  cleanupFileRefs,
  isOneField,
  isPlainObject,
  quoteIdent,
} from "./sqlUtils";

class DeleteExecutor {
  constructor(
    private args: DeleteArgs<any>,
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

    let fileRefs: string[] = [];
    if (
      fileCols.length > 0 &&
      (db.config.file || (typeof window !== "undefined" && db.config.bridge?.basepath))
    ) {
      const fileSelect: SelectArgs<any> = {};
      for (const c of fileCols) fileSelect[c] = true;
      const fileRows = await new FindExecutor(
        {
          select: fileSelect,
          where: { [pkCol]: { in: targetIds } },
          debug: false,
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

    const results = this.isSubquery
      ? []
      : await new FindExecutor(
          {
            select: this.args.select,
            where: { [pkCol]: { in: targetIds } },
            debug: this.args.debug,
          },
          this.model,
        ).execute();

    await this.handleReferencingModels(targetIds, pkCol);

    const allocator = new AliasAllocator();
    const alias = allocator.next();
    const wargs = new WhereBuilder(
      { [pkCol]: { in: targetIds } },
      this.model,
      engine,
      alias,
      allocator,
    );

    const sql =
      engine === "mysql"
        ? `DELETE ${alias} FROM ${quoteIdent(this.model.table, engine)} AS ${alias} ${wargs.sql}`.trim()
        : `DELETE FROM ${quoteIdent(this.model.table, engine)} AS ${alias} ${wargs.sql}`.trim();

    await db.query(sql, this.args.debug);

    if (fileRefs.length > 0) {
      await cleanupFileRefs(db, fileRefs);
    }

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

        const whereClause = isSelf
          ? { [col]: { in: targetIds }, [otherPk]: { notIn: targetIds } }
          : { [col]: { in: targetIds } };

        if (field.meta.nullable && (!field.onDeleteAction || field.onDeleteAction === "SET NULL")) {
          await new UpdateExecutor(
            {
              data: { [col]: null },
              where: whereClause,
              debug: this.args.debug,
            },
            other,
            true,
          ).execute();
          continue;
        }

        if (
          field.onDeleteAction === "RESTRICT" ||
          field.onDeleteAction === "NO ACTION"
        ) {
          continue;
        }

        await new DeleteExecutor(
          {
            where: whereClause,
            debug: this.args.debug,
          },
          other,
          true,
        ).execute();
      }
    }
    void targetPkCol;
  }
}

export default DeleteExecutor;
