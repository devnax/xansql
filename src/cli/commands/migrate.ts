import fs from "node:fs";
import path from "node:path";
import type { DialectEngine } from "../../dialect/types.js";
import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { quoteIdent } from "../sql/dialectTypes.js";
import {
  diffSnapshotsWithDown,
  dropTablesStatements,
  inferFallbackDownSql,
  parseMigrationSections,
  snapshotFromModels,
  splitSqlStatements,
} from "../sql/snapshot.js";
import type { SchemaSnapshot } from "../sql/types.js";
import {
  ensureDir,
  formatDisplayPath,
  formatTimestamp,
  getMigrationsDir,
} from "../utils/fs.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

type LoadedDb = Awaited<ReturnType<typeof loadDatabase>>["db"];

async function ensureMigrationsTable(
  db: LoadedDb,
  tableName: string,
): Promise<void> {
  const engine = db.config.dialect.engine;
  const idCol =
    engine === "mysql"
      ? "INT AUTO_INCREMENT PRIMARY KEY"
      : engine === "postgres"
        ? "SERIAL PRIMARY KEY"
        : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const nameCol = engine === "mysql" ? "VARCHAR(255)" : "TEXT";
  const timeCol =
    engine === "mysql" ? "DATETIME" : engine === "postgres" ? "TIMESTAMP" : "TEXT";

  const sql = `CREATE TABLE IF NOT EXISTS ${quoteIdent(tableName, engine)} (
  ${quoteIdent("id", engine)} ${idCol},
  ${quoteIdent("name", engine)} ${nameCol} NOT NULL UNIQUE,
  ${quoteIdent("applied_at", engine)} ${timeCol} DEFAULT CURRENT_TIMESTAMP
);`;
  await db.query(sql);
}

async function getAppliedMigrations(
  db: LoadedDb,
  tableName: string,
): Promise<string[]> {
  const engine = db.config.dialect.engine;
  await ensureMigrationsTable(db, tableName);
  const res = await db.query<{ name: string }>(
    `SELECT ${quoteIdent("name", engine)} FROM ${quoteIdent(tableName, engine)} ORDER BY ${quoteIdent("id", engine)} ASC;`,
  );
  return res.results.map((r) => r.name);
}

function readSnapshot(snapshotPath: string): SchemaSnapshot {
  if (!fs.existsSync(snapshotPath)) return {};
  return JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as SchemaSnapshot;
}

function writeSnapshot(snapshotPath: string, snapshot: SchemaSnapshot): void {
  fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2), "utf8");
}

function formatSqlStatements(statements: string[]): string {
  return statements
    .map((stmt) => (stmt.endsWith(";") ? stmt : `${stmt};`))
    .join("\n\n");
}

function uniqueMigrationFilename(
  migrationsDir: string,
  migrationName: string,
): string {
  const safeName = migrationName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "migration";
  const stamp = formatTimestamp();
  let candidate = `${stamp}_${safeName}.sql`;
  let counter = 1;
  while (fs.existsSync(path.join(migrationsDir, candidate))) {
    candidate = `${stamp}_${safeName}_${counter++}.sql`;
  }
  return candidate;
}

function applyRollbackToSnapshot(
  prevSnapshot: SchemaSnapshot,
  modelSnapshot: SchemaSnapshot,
  downStatements: string[],
): SchemaSnapshot {
  const next: SchemaSnapshot = JSON.parse(JSON.stringify(prevSnapshot));

  for (const stmt of downStatements) {
    const dropTableMatch =
      /^\s*DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:["`]?([a-zA-Z0-9_]+)["`]?)/i.exec(
        stmt,
      );
    if (dropTableMatch) {
      const target = dropTableMatch[1];
      if (!target.startsWith("_xan_tmp_")) {
        delete next[target];
      }
      continue;
    }

    const dropColMatch =
      /^\s*ALTER\s+TABLE\s+(?:["`]?([a-zA-Z0-9_]+)["`]?)\s+DROP\s+COLUMN\s+(?:["`]?([a-zA-Z0-9_]+)["`]?)/i.exec(
        stmt,
      );
    if (dropColMatch) {
      const [, table, col] = dropColMatch;
      if (next[table]) {
        delete next[table][col];
      }
      continue;
    }

    const createTableMatch =
      /^\s*CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["`]?([a-zA-Z0-9_]+)["`]?)/i.exec(
        stmt,
      );
    if (createTableMatch) {
      const table = createTableMatch[1];
      if (!table.startsWith("_xan_tmp_") && modelSnapshot[table]) {
        next[table] = JSON.parse(JSON.stringify(modelSnapshot[table]));
      }
      continue;
    }

    const addColMatch =
      /^\s*ALTER\s+TABLE\s+(?:["`]?([a-zA-Z0-9_]+)["`]?)\s+ADD\s+COLUMN\s+(?:["`]?([a-zA-Z0-9_]+)["`]?)/i.exec(
        stmt,
      );
    if (addColMatch) {
      const [, table, col] = addColMatch;
      const modelCol = modelSnapshot[table]?.[col];
      if (modelCol) {
        next[table] ??= {};
        next[table][col] = JSON.parse(JSON.stringify(modelCol));
      }
    }
  }

  return next;
}

function generateMigrationFromDiff(
  migrationsDir: string,
  db: LoadedDb,
  migrationName: string,
): { filename: string; count: number; nextSnapshot: SchemaSnapshot } | null {
  ensureDir(migrationsDir);
  const engine = db.config.dialect.engine;
  const snapshotPath = path.join(migrationsDir, "_snapshot.json");
  const prevSnapshot = readSnapshot(snapshotPath);
  const nextSnapshot = snapshotFromModels(db.models, db.config.tablePrefix);
  const { up, down } = diffSnapshotsWithDown(prevSnapshot, nextSnapshot, engine);

  if (up.length === 0) {
    return null;
  }

  const safeName = migrationName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "migration";
  const filename = uniqueMigrationFilename(migrationsDir, safeName);
  const filePath = path.join(migrationsDir, filename);

  const upBody = up.join("\n\n");
  const downBody =
    down.length > 0 ? down.join("\n\n") : `-- Rollback: ${safeName}`;
  const content = `-- up\n${upBody}\n\n-- down\n${downBody}\n`;

  fs.writeFileSync(filePath, content, "utf8");
  return { filename, count: up.length, nextSnapshot };
}

async function withForeignKeysDisabled<T>(
  db: LoadedDb,
  engine: DialectEngine,
  needed: boolean,
  fn: () => Promise<T>,
): Promise<T> {
  if (!needed) return fn();
  if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 0;");
  if (engine === "sqlite") await db.query("PRAGMA foreign_keys = OFF;");
  try {
    return await fn();
  } finally {
    if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 1;");
    if (engine === "sqlite") await db.query("PRAGMA foreign_keys = ON;");
  }
}

async function runMigrationStatements(
  db: LoadedDb,
  engine: DialectEngine,
  statements: string[],
  afterRun?: () => Promise<void>,
): Promise<void> {
  const needsFkDisabled =
    engine === "sqlite" &&
    statements.some((s) => /\b(DROP\s+TABLE|RENAME\s+TO)\b/i.test(s));

  const execAll = async () => {
    for (const stmt of statements) {
      await db.query(stmt);
    }
    if (afterRun) await afterRun();
  };

  await withForeignKeysDisabled(db, engine, needsFkDisabled, async () => {
    if (engine === "mysql") {
      await execAll();
      return;
    }
    await db.transaction(execAll);
  });
}

async function dropAllTablesForForce(
  db: LoadedDb,
  migrationsDir: string,
  migrationsTable: string,
): Promise<number> {
  const engine = db.config.dialect.engine;
  const snapshotPath = path.join(migrationsDir, "_snapshot.json");
  const prevSnapshot = readSnapshot(snapshotPath);
  const nextSnapshot = snapshotFromModels(db.models, db.config.tablePrefix);
  const mergedSnapshot: SchemaSnapshot = { ...prevSnapshot, ...nextSnapshot };

  const allTables = [...Object.keys(mergedSnapshot), migrationsTable];
  const dropSqls = dropTablesStatements(allTables, mergedSnapshot, engine);

  await withForeignKeysDisabled(db, engine, true, async () => {
    for (const sql of dropSqls) {
      await db.query(sql);
    }
  });

  const hasSqlFiles =
    fs.existsSync(migrationsDir) &&
    fs.readdirSync(migrationsDir).some((f) => f.endsWith(".sql"));
  if (!hasSqlFiles && fs.existsSync(snapshotPath)) {
    fs.unlinkSync(snapshotPath);
  }

  return dropSqls.length;
}

async function rollbackLastMigration(
  name: string,
  db: LoadedDb,
  migrationsDir: string,
  migrationsTable: string,
): Promise<void> {
  const engine = db.config.dialect.engine;
  const applied = await getAppliedMigrations(db, migrationsTable);
  const lastFile = applied[applied.length - 1];

  if (!lastFile) {
    console.log(`${formatDbTag(name)} ${pc.yellow("Nothing to rollback.")}`);
    return;
  }

  const filePath = path.join(migrationsDir, lastFile);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `[${name}] Cannot rollback "${lastFile}": migration file is missing at ${formatDisplayPath(filePath)}.`,
    );
  }

  const sqlContent = fs.readFileSync(filePath, "utf8");
  const { up, down } = parseMigrationSections(sqlContent);
  const downStatements = down
    ? splitSqlStatements(down)
    : inferFallbackDownSql(up, engine);
  const upStatements = splitSqlStatements(up);

  if (downStatements.length === 0) {
    throw new Error(
      `[${name}] No "-- down" statements found in "${lastFile}".`,
    );
  }

  const rollbackFilename = await withSpinner(
    `Rolling back ${lastFile}...`,
    async () => {
      const targetBase =
        lastFile.replace(/^\d+_/, "").replace(/\.sql$/i, "") || "migration";
      const rollbackName = `rollback_${targetBase}`;
      const filename = uniqueMigrationFilename(migrationsDir, rollbackName);
      const rollbackPath = path.join(migrationsDir, filename);
      const upBody = formatSqlStatements(downStatements);
      const downBody =
        upStatements.length > 0
          ? formatSqlStatements(upStatements)
          : `-- Rollback: ${rollbackName}`;

      const escapedRollbackFile = filename.replace(/'/g, "''");

      const execRollback = async () => {
        for (const stmt of downStatements) {
          await db.query(stmt);
        }
        await db.query(
          `INSERT INTO ${quoteIdent(migrationsTable, engine)} (${quoteIdent("name", engine)}) VALUES ('${escapedRollbackFile}');`,
        );
      };

      await withForeignKeysDisabled(
        db,
        engine,
        engine === "mysql" || engine === "sqlite",
        async () => {
          if (engine === "mysql") {
            await execRollback();
          } else {
            await db.transaction(execRollback);
          }
        },
      );

      fs.writeFileSync(
        rollbackPath,
        `-- up\n${upBody}\n\n-- down\n${downBody}\n`,
        "utf8",
      );

      const snapshotPath = path.join(migrationsDir, "_snapshot.json");
      if (fs.existsSync(snapshotPath)) {
        const prevSnapshot = readSnapshot(snapshotPath);
        const modelSnapshot = snapshotFromModels(
          db.models,
          db.config.tablePrefix,
        );
        const updatedSnapshot = applyRollbackToSnapshot(
          prevSnapshot,
          modelSnapshot,
          downStatements,
        );
        writeSnapshot(snapshotPath, updatedSnapshot);
      }

      return filename;
    },
    (filename) =>
      `${formatDbTag(name)} ${pc.green("Rolled back")} ${pc.bold(lastFile)} ${pc.dim(`(created ${filename})`)}`,
  );
  void rollbackFilename;
}

async function printMigrationStatus(
  name: string,
  db: LoadedDb,
  migrationsDir: string,
  migrationsTable: string,
): Promise<void> {
  const applied = new Set(await getAppliedMigrations(db, migrationsTable));
  const files = fs.existsSync(migrationsDir)
    ? fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .sort()
    : [];

  console.log(
    `${formatDbTag(name)} ${pc.bold(`Migrations (${files.length}):`)}`,
  );
  for (const file of files) {
    const badge = applied.has(file)
      ? pc.green("[applied]")
      : pc.yellow("[pending]");
    console.log(`  ${badge} ${file}`);
  }
}

export async function runMigrate(
  rootDir: string,
  dbArg?: string,
  options: {
    name?: string;
    force?: boolean;
    rollback?: boolean;
    status?: boolean;
    shard?: string;
  } = {},
): Promise<void> {
  const activeModes = [options.force, options.rollback, options.status].filter(
    Boolean,
  ).length;
  if (activeModes > 1) {
    throw new Error("Cannot combine --force, --rollback, and --status.");
  }

  const actionLabel = options.status
    ? "migrate --status"
    : options.rollback
      ? "migrate --rollback"
      : "migrate";

  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel,
  });

  for (const name of targets) {
    const { dir, db } = await loadDatabase(rootDir, name);
    try {
      await db.runWithShard(options.shard, async () => {
        const engine = db.config.dialect.engine;
        const migrationsDir = getMigrationsDir(dir, db.config.migrations?.dir);
        const migrationsTable = db.config.migrations?.table ?? "_xansql_migrations";

        if (options.status) {
          await printMigrationStatus(name, db, migrationsDir, migrationsTable);
          return;
        }

        ensureDir(migrationsDir);

        if (options.rollback) {
          await rollbackLastMigration(name, db, migrationsDir, migrationsTable);
          return;
        }

        if (options.force) {
          const dropped = await withSpinner(
            `Dropping tables for ${name} (--force)...`,
            () => dropAllTablesForForce(db, migrationsDir, migrationsTable),
            (count) =>
              `${formatDbTag(name)} ${pc.yellow(`Dropped ${count} table(s)`)} ${pc.dim("(--force)")}`,
          );
          void dropped;
        }

        const generated = generateMigrationFromDiff(
          migrationsDir,
          db,
          options.name ?? "migration",
        );
        if (generated) {
          console.log(
            `${formatDbTag(name)} ${pc.cyan("Generated")} ${pc.bold(generated.filename)} ${pc.dim(`(${generated.count} statement(s))`)}`,
          );
        }

        const applied = new Set(await getAppliedMigrations(db, migrationsTable));
        const files = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith(".sql"))
          .sort();
        const pending = files.filter((f) => !applied.has(f));

        if (pending.length === 0) {
          console.log(
            `${formatDbTag(name)} ${pc.green("Up to date")} ${pc.dim("(no pending migrations)")}`,
          );
          return;
        }

        for (const file of pending) {
          await withSpinner(
            `Applying ${file}...`,
            async () => {
              const sqlContent = fs.readFileSync(
                path.join(migrationsDir, file),
                "utf8",
              );
              const { up } = parseMigrationSections(sqlContent);
              const escapedFile = file.replace(/'/g, "''");
              await runMigrationStatements(
                db,
                engine,
                splitSqlStatements(up),
                async () => {
                  await db.query(
                    `INSERT INTO ${quoteIdent(migrationsTable, engine)} (${quoteIdent("name", engine)}) VALUES ('${escapedFile}');`,
                  );
                },
              );
            },
            `${formatDbTag(name)} ${pc.green("Applied")} ${pc.bold(file)}`,
          );
        }

        const snapshotPath = path.join(migrationsDir, "_snapshot.json");
        const finalSnapshot =
          generated?.nextSnapshot ??
          snapshotFromModels(db.models, db.config.tablePrefix);
        writeSnapshot(snapshotPath, finalSnapshot);
      });
    } finally {
      await db.close();
    }
  }
}
