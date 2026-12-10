import type {
  Pool,
  PoolConnection,
  PoolOptions,
  ResultSetHeader,
} from "mysql2/promise";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

function normalizeMysqlParams(params?: unknown[]): unknown[] | undefined {
  if (!params || params.length === 0) return undefined;
  return params.map((value) => {
    if (value === undefined) return null;
    if (value instanceof Uint8Array && !Buffer.isBuffer(value)) {
      return Buffer.from(value);
    }
    return value;
  });
}

const MysqlDialect = (config: PoolOptions | string): Dialect => {
  let initialized = false;

  const getPool = createLazyDriver<Pool>(
    "MysqlDialect",
    "mysql2/promise",
    (mysql) => {
      initialized = true;
      return mysql.createPool(
        typeof config === "string" ? { uri: config } : config,
      );
    },
  );

  const runOnConnection = async (
    conn: PoolConnection,
    sql: string,
    params?: unknown[],
  ): Promise<DialectResult> => {
    const bound = normalizeMysqlParams(params);
    const [rows] = bound ? await conn.query(sql, bound) : await conn.query(sql);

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
      insertId: header.insertId ? Number(header.insertId) : null,
      affectedRows: header.affectedRows ?? 0,
    };
  };

  const execute = async (
    sql: string,
    params?: unknown[],
  ): Promise<DialectResult> => {
    const pool = await getPool();
    const conn = await pool.getConnection();
    try {
      return await runOnConnection(conn, sql, params);
    } finally {
      conn.release();
    }
  };

  const withConnection = async <T>(
    fn: (connDialect: Dialect) => Promise<T>,
  ): Promise<T> => {
    const pool = await getPool();
    const conn = await pool.getConnection();
    try {
      const connDialect: Dialect = {
        engine: "mysql",
        supportsTransactions: true,
        execute: async (sql, params) => runOnConnection(conn, sql, params),
      };
      return await fn(connDialect);
    } finally {
      conn.release();
    }
  };

  const close = async (): Promise<void> => {
    if (!initialized) return;
    initialized = false;
    const pool = await getPool();
    getPool.reset();
    await pool.end();
  };

  return {
    engine: "mysql",
    execute,
    withConnection,
    close,
  };
};

export { MysqlDialect };
export default MysqlDialect;
