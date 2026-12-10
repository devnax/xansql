import type { Pool, PoolClient, PoolConfig } from "pg";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

function normalizePostgresParams(params?: unknown[]): unknown[] | undefined {
  if (!params || params.length === 0) return undefined;
  return params.map((value) => (value === undefined ? null : value));
}

const PostgresDialect = (config: PoolConfig | string): Dialect => {
  let initialized = false;

  const getPool = createLazyDriver<Pool>("PostgresDialect", "pg", (pg) => {
    initialized = true;
    const PoolCtor = pg.Pool;
    return new PoolCtor(
      typeof config === "string" ? { connectionString: config } : config,
    );
  });

  const runOnClient = async (
    client: PoolClient,
    sql: string,
    params?: unknown[],
  ): Promise<DialectResult> => {
    const bound = normalizePostgresParams(params);
    const res = bound
      ? await client.query(sql, bound)
      : await client.query(sql);
    const results = (res.rows ?? []) as DialectRow[];

    return {
      results,
      insertId: typeof results[0]?.id === "number" ? results[0].id : null,
      affectedRows: res.rowCount ?? 0,
    };
  };

  const execute = async (
    sql: string,
    params?: unknown[],
  ): Promise<DialectResult> => {
    const pool = await getPool();
    const client = await pool.connect();
    try {
      return await runOnClient(client, sql, params);
    } finally {
      client.release();
    }
  };

  const withConnection = async <T>(
    fn: (connDialect: Dialect) => Promise<T>,
  ): Promise<T> => {
    const pool = await getPool();
    const client = await pool.connect();
    try {
      const connDialect: Dialect = {
        engine: "postgres",
        supportsTransactions: true,
        execute: async (sql, params) => runOnClient(client, sql, params),
      };
      return await fn(connDialect);
    } finally {
      client.release();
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
    engine: "postgres",
    execute,
    withConnection,
    close,
  };
};

export { PostgresDialect };
export default PostgresDialect;
