import type { Pool, PoolConfig } from "pg";
import { createLazyDriver } from "../../utils/lazyDriver.js";
import type { Dialect, DialectResult, DialectRow } from "../types.js";

const PostgresDialect = (config: PoolConfig | string): Dialect => {
  const getPool = createLazyDriver<Pool>("PostgresDialect", "pg", (pg) => {
    const PoolCtor = pg.Pool;
    return new PoolCtor(
      typeof config === "string" ? { connectionString: config } : config,
    );
  });

  const execute = async (sql: string): Promise<DialectResult> => {
    const pool = await getPool();
    const client = await pool.connect();
    try {
      const res = await client.query(sql);
      const results = (res.rows ?? []) as DialectRow[];

      return {
        results,
        insertId: typeof results[0]?.id === "number" ? results[0].id : null,
        affectedRows: res.rowCount ?? 0,
      };
    } finally {
      client.release();
    }
  };

  return {
    engine: "postgres",
    execute,
  };
};

export { PostgresDialect };
export default PostgresDialect;
