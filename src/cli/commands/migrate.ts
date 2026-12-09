import fs from "node:fs";
import path from "node:path";
import { resolveDatabases } from "../discovery";
import { loadDatabase } from "../loader";
import { quoteIdent } from "../sql/dialectTypes";
import {
  diffSnapshotsWithDown,
  dropTablesStatements,
  inferFallbackDownSql,
  parseMigrationSections,
  snapshotFromModels,
  splitSqlStatements,
} from "../sql/snapshot";
import type { SchemaSnapshot } from "../sql/types";
import { ensureDir, formatTimestamp, getMigrationsDir } from "../utils/fs";
import { chalk, formatDbTag, pc, withSpinner } from "../utils/ui";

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

function formatSqlStatements(statements: string[]): string {
  return statements
    .map((stmt) => (stmt.endsWith(";") ? stmt : `${stmt};`))
    .join("\n\n");
}

function uniqueMigrationFilename(
  migrationsDir: string,
  migrationName: string,
): string {
  const safeName = migrationName.replace(/[^a-zA-Z0-9_-]+/g, "_");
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
      delete next[dropTableMatch[1]];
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
      if (modelSnapshot[table]) {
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
): { filename: string; count: number } | null {
  ensureDir(migrationsDir);
  const engine = db.config.dialect.engine;
  const snapshotPath = path.join(migrationsDir, "_snapshot.json");
  const prevSnapshot = readSnapshot(snapshotPath);
  const nextSnapshot = snapshotFromModels(db.models, db.config.tablePrefix);
  const { up, down } = diffSnapshotsWithDown(prevSnapshot, nextSnapshot, engine);

  if (up.length === 0) {
    return null;
  }

  const safeName = migrationName.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const filename = uniqueMigrationFilename(migrationsDir, safeName);
  const filePath = path.join(migrationsDir, filename);

  const upBody = up.join("\n\n");
  const downBody =
    down.length > 0 ? down.join("\n\n") : `-- Rollback: ${safeName}`;
  const content = `-- up\n${upBody}\n\n-- down\n${downBody}\n`;

  fs.writeFileSync(filePath, content, "utf8");
  fs.writeFileSync(snapshotPath, JSON.stringify(nextSnapshot, null, 2), "utf8");
  return { filename, count: up.length };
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

  if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 0;");
  if (engine === "sqlite") await db.query("PRAGMA foreign_keys = OFF;");
  try {
    for (const sql of dropSqls) {
      await db.query(sql);
    }
  } finally {
    if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 1;");
    if (engine === "sqlite") await db.query("PRAGMA foreign_keys = ON;");
  }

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
      `[${name}] Cannot rollback "${lastFile}": migration file is missing at ${filePath}.`,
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
      if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 0;");
      if (engine === "sqlite") await db.query("PRAGMA foreign_keys = OFF;");
      try {
        for (const stmt of downStatements) {
          await db.query(stmt);
        }
      } finally {
        if (engine === "mysql") await db.query("SET FOREIGN_KEY_CHECKS = 1;");
        if (engine === "sqlite") await db.query("PRAGMA foreign_keys = ON;");
      }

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
        fs.writeFileSync(
          snapshotPath,
          JSON.stringify(updatedSnapshot, null, 2),
          "utf8",
        );
      }

      const escapedRollbackFile = filename.replace(/'/g, "''");
      await db.query(
        `INSERT INTO ${quoteIdent(migrationsTable, engine)} (${quoteIdent("name", engine)}) VALUES ('${escapedRollbackFile}');`,
      );
      return filename;
    },
    (filename) =>
      `${formatDbTag(name)} ${chalk.green("Rolled back")} ${pc.bold(lastFile)} ${pc.dim(`(created ${filename})`)}`,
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
    `${formatDbTag(name)} ${chalk.bold(`Migrations (${files.length}):`)}`,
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
  options: { force?: boolean; rollback?: boolean; status?: boolean } = {},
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
    const engine = db.config.dialect.engine;
    const migrationsDir = getMigrationsDir(dir, db.config.migrations?.dir);
    const migrationsTable = db.config.migrations?.table ?? "_xansql_migrations";

    if (options.status) {
      await printMigrationStatus(name, db, migrationsDir, migrationsTable);
      continue;
    }

    ensureDir(migrationsDir);

    if (options.rollback) {
      await rollbackLastMigration(name, db, migrationsDir, migrationsTable);
      continue;
    }

    if (options.force) {
      const dropped = await withSpinner(
        `Dropping tables for ${name} (--force)...`,
        () => dropAllTablesForForce(db, migrationsDir, migrationsTable),
        (count) =>
          `${formatDbTag(name)} ${chalk.yellow(`Dropped ${count} table(s)`)} ${pc.dim("(--force)")}`,
      );
      void dropped;
    }

    const generated = generateMigrationFromDiff(
      migrationsDir,
      db,
      "migration",
    );
    if (generated) {
      console.log(
        `${formatDbTag(name)} ${chalk.cyan("Generated")} ${pc.bold(generated.filename)} ${pc.dim(`(${generated.count} statement(s))`)}`,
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
        `${formatDbTag(name)} ${chalk.green("Up to date")} ${pc.dim("(no pending migrations)")}`,
      );
      continue;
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
          for (const stmt of splitSqlStatements(up)) {
            await db.query(stmt);
          }
          const escapedFile = file.replace(/'/g, "''");
          await db.query(
            `INSERT INTO ${quoteIdent(migrationsTable, engine)} (${quoteIdent("name", engine)}) VALUES ('${escapedFile}');`,
          );
        },
        `${formatDbTag(name)} ${chalk.green("Applied")} ${pc.bold(file)}`,
      );
    }
  }
}
