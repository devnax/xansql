import type { Database as SqliteDatabase, Options } from "better-sqlite3";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

function normalizeSqliteParams(params?: unknown[]): unknown[] {
  if (!params || params.length === 0) return [];
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    if (value instanceof Date) return value.toISOString();
    return value;
  });
}

const SqliteDialect = (
  filePath: string = ":memory:",
  options?: Options,
): Dialect => {
  let initialized = false;
  let txQueue: Promise<void> = Promise.resolve();

  const getDb = createLazyDriver<SqliteDatabase>(
    "SqliteDialect",
    "better-sqlite3",
    (Database) => {
      const db: SqliteDatabase = new Database(filePath, options);
      db.pragma("foreign_keys = ON");
      initialized = true;
      return db;
    },
  );

  const runOnDb = (
    db: SqliteDatabase,
    sql: string,
    params?: unknown[],
  ): DialectResult => {
    const stmt = db.prepare(sql);
    const bound = normalizeSqliteParams(params);

    if (stmt.reader) {
      const results = (bound.length ? stmt.all(...bound) : stmt.all()) as DialectRow[];
      return {
        results,
        insertId: null,
        affectedRows: 0,
      };
    }

    const info = bound.length ? stmt.run(...bound) : stmt.run();
    return {
      results: [],
      insertId: info.lastInsertRowid ? Number(info.lastInsertRowid) : null,
      affectedRows: info.changes ?? 0,
    };
  };

  const execute = async (
    sql: string,
    params?: unknown[],
  ): Promise<DialectResult> => {
    const db = await getDb();
    return runOnDb(db, sql, params);
  };

  const withConnection = async <T>(
    fn: (connDialect: Dialect) => Promise<T>,
  ): Promise<T> => {
    const prev = txQueue;
    let release!: () => void;
    txQueue = new Promise<void>((resolve) => {
      release = resolve;
    });

    await prev;
    try {
      const db = await getDb();
      const connDialect: Dialect = {
        engine: "sqlite",
        supportsTransactions: true,
        execute: async (sql, params) => runOnDb(db, sql, params),
      };
      return await fn(connDialect);
    } finally {
      release();
    }
  };

  const close = async (): Promise<void> => {
    if (!initialized) return;
    initialized = false;
    const db = await getDb();
    getDb.reset();
    db.close();
  };

  return {
    engine: "sqlite",
    execute,
    withConnection,
    close,
  };
};

export { SqliteDialect };
export default SqliteDialect;
