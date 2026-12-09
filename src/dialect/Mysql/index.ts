import type { Pool, PoolOptions, ResultSetHeader } from "mysql2/promise";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

const MysqlDialect = (config: PoolOptions | string): Dialect => {
  const getPool = createLazyDriver<Pool>(
    "MysqlDialect",
    "mysql2/promise",
    (mysql) =>
      mysql.createPool(typeof config === "string" ? { uri: config } : config),
  );

  const execute = async (sql: string): Promise<DialectResult> => {
    const pool = await getPool();
    const conn = await pool.getConnection();
    try {
      const [rows] = await conn.query(sql);

      if (Array.isArray(rows)) {
        return {
          results: rows as DialectRow[],
          insertId: null,
          affectedRows: 0,
        };
      }

      const header = rows as ResultSetHeader;
      return {
        results: [],
        insertId: header.insertId ?? null,
        affectedRows: header.affectedRows ?? 0,
      };
    } finally {
      conn.release();
    }
  };

  return {
    engine: "mysql",
    execute,
  };
};

export { MysqlDialect };
export default MysqlDialect;
