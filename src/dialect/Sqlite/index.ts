import type { Database as SqliteDatabase, Options } from "better-sqlite3";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

const SqliteDialect = (
  filePath: string = ":memory:",
  options?: Options,
): Dialect => {
  const getDb = createLazyDriver<SqliteDatabase>(
    "SqliteDialect",
    "better-sqlite3",
    (Database) => {
      const db: SqliteDatabase = new Database(filePath, options);
      db.pragma("foreign_keys = ON");
      return db;
    },
  );

  const execute = async (sql: string): Promise<DialectResult> => {
    const db = await getDb();
    const stmt = db.prepare(sql);

    if (stmt.reader) {
      const results = stmt.all() as DialectRow[];
      return {
        results,
        insertId: null,
        affectedRows: 0,
      };
    }

    const info = stmt.run();
    return {
      results: [],
      insertId: info.lastInsertRowid ? Number(info.lastInsertRowid) : null,
      affectedRows: info.changes ?? 0,
    };
  };

  return {
    engine: "sqlite",
    execute,
  };
};

export { SqliteDialect };
export default SqliteDialect;
