import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { chalk, formatDbTag, pc, withSpinner } from "../utils/ui.js";

export async function runQuery(
  rootDir: string,
  sql: string,
  dbArg?: string,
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
      db.query(sql),
    );

    if (result.results.length > 0) {
      console.table(result.results);
    } else {
      console.log(
        `${formatDbTag(name)} ${chalk.green("OK")} ${pc.dim(`(affectedRows=${result.affectedRows}, insertId=${result.insertId})`)}`,
      );
    }
  } finally {
    await db.close();
  }
}
