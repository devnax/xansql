import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

export type RunQueryOptions = {
  shard?: string;
};

export async function runQuery(
  rootDir: string,
  sql: string,
  dbArg?: string,
  options: RunQueryOptions = {},
): Promise<void> {
  if (!sql) {
    throw new Error(
      'SQL string is required. Example: xansql query "SELECT 1" [db]',
    );
  }

  const [name] = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "query",
  });
  const { db } = await loadDatabase(rootDir, name);
  try {
    const result = await withSpinner(`Executing query on ${name}...`, () =>
      db.query(
        sql,
        options.shard !== undefined ? { shard: options.shard } : undefined,
      ),
    );

    if (result.results.length > 0) {
      console.table(result.results);
    } else {
      console.log(
        `${formatDbTag(name)} ${pc.green("OK")} ${pc.dim(`(affectedRows=${result.affectedRows}, insertId=${result.insertId})`)}`,
      );
    }
  } finally {
    await db.close();
  }
}
