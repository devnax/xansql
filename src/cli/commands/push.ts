import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { escapeSqlString, quoteIdent } from "../sql/dialectTypes.js";
import { generatePushSql } from "../sql/snapshot.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

type LoadedDb = Awaited<ReturnType<typeof loadDatabase>>["db"];

async function getExistingTableColumns(
  db: LoadedDb,
): Promise<Map<string, Set<string>>> {
  const engine = db.config.dialect.engine;
  const result = new Map<string, Set<string>>();

  if (engine === "sqlite") {
    const tablesRes = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';",
    );
    for (const { name } of tablesRes.results) {
      const colsRes = await db.query<{ name: string }>(
        `PRAGMA table_info(${quoteIdent(name, engine)});`,
      );
      result.set(name, new Set(colsRes.results.map((c) => c.name)));
    }
    return result;
  }

  if (engine === "mysql") {
    const tablesRes = await db.query<Record<string, string>>("SHOW TABLES;");
    for (const row of tablesRes.results) {
      const name = Object.values(row)[0];
      if (!name) continue;
      const colsRes = await db.query<{ Field: string }>(
        `SHOW COLUMNS FROM ${quoteIdent(name, engine)};`,
      );
      result.set(name, new Set(colsRes.results.map((c) => c.Field)));
    }
    return result;
  }

  const tablesRes = await db.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_catalog.pg_tables WHERE schemaname = current_schema();",
  );
  for (const { name } of tablesRes.results) {
    const colsRes = await db.query<{ name: string }>(
      `SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ${escapeSqlString(name)};`,
    );
    result.set(name, new Set(colsRes.results.map((c) => c.name)));
  }
  return result;
}

export type RunPushOptions = {
  shard?: string;
};

export async function runPush(
  rootDir: string,
  dbArg?: string,
  options: RunPushOptions = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "push",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    try {
      await db.runWithShard(options.shard, async () => {
        const engine = db.config.dialect.engine;
        if (db.models.size === 0) {
          console.log(`${formatDbTag(name)} ${pc.yellow("No models registered on db.")}`);
          return;
        }

        const shardSuffix = options.shard ? ` (shard=${options.shard})` : "";
        const statements = await withSpinner(
          `Pushing schema for ${pc.bold(name)}${shardSuffix}...`,
          async () => {
            const existingTables = await getExistingTableColumns(db);
            const sqls = generatePushSql(
              db.models,
              engine,
              db.config.tablePrefix,
              existingTables,
            );
            for (const sql of sqls) {
              await db.query(sql);
            }
            return sqls;
          },
          (sqls) =>
            `${formatDbTag(name)} ${pc.green(`Pushed ${db.models.size} model(s)`)}${shardSuffix} ${pc.dim(`(${sqls.length} SQL statement(s))`)}`,
        );
        void statements;
      });
    } finally {
      await db.close();
    }
  }
}
