import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { listDatabases, resolveDatabases } from "../src/cli/discovery";
import { runInit } from "../src/cli/commands/init";
import { runMakeModel } from "../src/cli/commands/makeModel";
import { diffSnapshotsWithDown } from "../src/cli/sql/snapshot";
import type { SchemaSnapshot } from "../src/cli/sql/types";
import SqliteDialect from "../src/dialect/Sqlite/index";

const CLI_ENTRY = path.resolve(process.cwd(), "src/cli/index.ts");

function runCliCmd(args: string[]): string {
  return execFileSync(process.execPath, [CLI_ENTRY, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

describe("CLI & Migrations", () => {
  const tempDirs: string[] = [];

  function makeTempDir(prefix = "xansql-cli-"): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  after(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("listDatabases requires index entry and resolveDatabases auto-selects single DB", async () => {
    const root = makeTempDir();
    fs.mkdirSync(path.join(root, "config_only"), { recursive: true });
    fs.writeFileSync(path.join(root, "config_only", "config.ts"), "export default {};");

    assert.deepEqual(listDatabases(root), []);

    fs.mkdirSync(path.join(root, "alpha"), { recursive: true });
    fs.writeFileSync(path.join(root, "alpha", "index.ts"), "export default {};");

    assert.deepEqual(listDatabases(root), ["alpha"]);
    assert.deepEqual(await resolveDatabases(root), ["alpha"]);

    fs.mkdirSync(path.join(root, "beta"), { recursive: true });
    fs.writeFileSync(path.join(root, "beta", "index.ts"), "export default {};");
    assert.deepEqual(await resolveDatabases(root, "beta"), ["beta"]);
    await assert.rejects(() => resolveDatabases(root, "missing"), /not found/i);
  });

  it("diffs dropped tables and altered columns across sqlite, mysql, and postgres", () => {
    const prev: SchemaSnapshot = {
      users: {
        id: { kind: "id", nullable: false, unique: false, indexed: false, hasDefault: false, primary: true },
        name: { kind: "string", nullable: false, unique: false, indexed: false, hasDefault: false, length: 50 },
        bio: { kind: "string", nullable: true, unique: false, indexed: false, hasDefault: false },
      },
      legacy_logs: {
        id: { kind: "id", nullable: false, unique: false, indexed: false, hasDefault: false, primary: true },
        msg: { kind: "string", nullable: false, unique: false, indexed: false, hasDefault: false },
      },
    };

    const next: SchemaSnapshot = {
      users: {
        id: { kind: "id", nullable: false, unique: false, indexed: false, hasDefault: false, primary: true },
        name: { kind: "string", nullable: true, unique: true, indexed: true, hasDefault: true, defaultValue: "anon", length: 120 },
        bio: { kind: "string", nullable: true, unique: false, indexed: true, hasDefault: false },
      },
    };

    const pgDiff = diffSnapshotsWithDown(prev, next, "postgres");
    assert.ok(pgDiff.up.some((s) => s.includes('DROP TABLE IF EXISTS "legacy_logs" CASCADE')));
    assert.ok(pgDiff.up.some((s) => s.includes('ALTER TABLE "users" ALTER COLUMN "name" TYPE VARCHAR(120)')));
    assert.ok(pgDiff.up.some((s) => s.includes('ALTER TABLE "users" ALTER COLUMN "name" DROP NOT NULL')));
    assert.ok(pgDiff.up.some((s) => s.includes("SET DEFAULT 'anon'")));
    assert.ok(pgDiff.up.some((s) => s.includes('CREATE INDEX IF NOT EXISTS "idx_users_bio"')));
    assert.ok(pgDiff.down.some((s) => s.includes('CREATE TABLE IF NOT EXISTS "legacy_logs"')));

    const mysqlDiff = diffSnapshotsWithDown(prev, next, "mysql");
    assert.ok(mysqlDiff.up.some((s) => s.includes("DROP TABLE IF EXISTS `legacy_logs`")));
    assert.ok(mysqlDiff.up.some((s) => s.includes("ALTER TABLE `users` MODIFY COLUMN `name` VARCHAR(120) NULL UNIQUE DEFAULT 'anon'")));
    assert.ok(mysqlDiff.up.some((s) => s.includes("CREATE INDEX `idx_users_bio`")));

    const sqliteDiff = diffSnapshotsWithDown(prev, next, "sqlite");
    assert.ok(sqliteDiff.up.some((s) => s.includes('DROP TABLE IF EXISTS "legacy_logs"')));
    assert.ok(sqliteDiff.up.some((s) => s.includes('CREATE TABLE "_xan_tmp_users"')));
    assert.ok(sqliteDiff.up.some((s) => s.includes('ALTER TABLE "_xan_tmp_users" RENAME TO "users"')));
  });

  it("runs init, make:model, status, push, migrate (--name, alter, rollback, force), and seed", async () => {
    const root = makeTempDir();
    const dbDir = path.join(root, "main");
    const sqliteFile = path.join(dbDir, "main.sqlite");

    await runInit(root, "main", "sqlite");
    assert.ok(fs.existsSync(path.join(dbDir, "config.ts")));
    assert.ok(fs.existsSync(path.join(dbDir, "index.ts")));

    // Point config.ts to absolute sqliteFile so it works regardless of cwd
    fs.writeFileSync(
      path.join(dbDir, "config.ts"),
      `import SqliteDialect from "xansql/dialect/Sqlite";
import type { XansqlConfig } from "xansql";
export default { dialect: SqliteDialect(${JSON.stringify(sqliteFile)}) } satisfies XansqlConfig;
`,
      "utf8",
    );

    await runMakeModel(root, "User", "main");
    const userSchemaPath = path.join(dbDir, "schemas", "UserSchema.ts");
    assert.ok(fs.existsSync(userSchemaPath));

    fs.writeFileSync(
      path.join(dbDir, "index.ts"),
      `import Xansql from "xansql";
import config from "./config";
import UserSchema from "./schemas/UserSchema";
const db = new Xansql(config);
export const UserModel = db.model(UserSchema);
export default db;
`,
      "utf8",
    );

    const statusOut = runCliCmd(["--dir", root, "status", "main"]);
    assert.match(statusOut, /\[OK\] main \(sqlite\)/);

    // Migrate v1 with custom name
    runCliCmd(["--dir", root, "migrate", "main", "--name", "create_users"]);
    const migrationsDir = path.join(dbDir, "migrations");
    const sqlFilesV1 = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));
    assert.equal(sqlFilesV1.length, 1);
    assert.ok(sqlFilesV1[0].endsWith("_create_users.sql"));
    assert.ok(fs.existsSync(path.join(migrationsDir, "_snapshot.json")));

    // Update schema to add a column -> migrate v2
    fs.writeFileSync(
      userSchemaPath,
      `import { Model, XQL } from "xansql";
class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().default("guest"),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}
export default UserSchema;
`,
      "utf8",
    );

    runCliCmd(["--dir", root, "migrate", "main", "--name", "add_name"]);
    const sqlFilesV2 = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));
    assert.equal(sqlFilesV2.length, 2);

    // Seed script creates a user
    fs.writeFileSync(
      path.join(dbDir, "seed", "01_init.ts"),
      `import type Xansql from "xansql";
export default async function seed(db: Xansql) {
  await db.query('INSERT INTO "users" ("name") VALUES (?)', ["Seeded"]);
}
`,
      "utf8",
    );
    runCliCmd(["--dir", root, "seed", "main"]);

    const checkDialect = SqliteDialect(sqliteFile);
    const seededRows = await checkDialect.execute('SELECT "name" FROM "users"');
    assert.deepEqual(seededRows.results, [{ name: "Seeded" }]);
    await checkDialect.close?.();

    // Rollback v2 drops column "name"
    runCliCmd(["--dir", root, "migrate", "main", "--rollback"]);
    const checkAfterRb = SqliteDialect(sqliteFile);
    const colsAfterRb = await checkAfterRb.execute('PRAGMA table_info("users")');
    assert.equal(
      colsAfterRb.results.some((c) => c.name === "name"),
      false,
    );
    await checkAfterRb.close?.();

    // Failed migration must NOT update _snapshot.json
    const snapBeforeFail = fs.readFileSync(
      path.join(migrationsDir, "_snapshot.json"),
      "utf8",
    );
    const badMigPath = path.join(migrationsDir, "99999999999999_broken.sql");
    fs.writeFileSync(badMigPath, "-- up\nSELECT * FROM nonexistent_table_xyz;\n", "utf8");
    assert.throws(() => runCliCmd(["--dir", root, "migrate", "main"]));
    const snapAfterFail = fs.readFileSync(
      path.join(migrationsDir, "_snapshot.json"),
      "utf8",
    );
    assert.equal(snapAfterFail, snapBeforeFail);
    fs.unlinkSync(badMigPath);

    // Push works cleanly too
    runCliCmd(["--dir", root, "push", "main"]);
  });

  it("supports customized init options (mysql, postgres, prefix, bridge, starterModel)", async () => {
    const root = makeTempDir("xansql-init-opts-");

    await runInit(root, "shop", {
      dialect: "mysql",
      mysql: {
        host: "db.internal",
        port: 3307,
        user: "shop_user",
        password: "secret",
        database: "shop_db",
      },
      tablePrefix: "shop_",
      bridgeBasepath: "/xansql",
      fileDir: "./uploads",
      starterModel: "Product",
      yes: true,
    });

    const shopConfig = fs.readFileSync(
      path.join(root, "shop", "config.ts"),
      "utf8",
    );
    assert.match(shopConfig, /MysqlDialect/);
    assert.match(shopConfig, /port: 3307/);
    assert.match(shopConfig, /tablePrefix: "shop_"/);
    assert.match(shopConfig, /typeof window === "undefined"/);
    assert.match(shopConfig, /basepath: "\/xansql"/);
    assert.match(shopConfig, /file: "\.\/uploads"/);

    const shopIndex = fs.readFileSync(
      path.join(root, "shop", "index.ts"),
      "utf8",
    );
    assert.match(shopIndex, /export const ProductModel = db\.model\(ProductSchema\)/);
    assert.ok(
      fs.existsSync(path.join(root, "shop", "schemas", "ProductSchema.ts")),
    );

    await runInit(root, "analytics", {
      dialect: "postgres",
      postgres: {
        connectionString: "postgres://user:pass@pg.local:5432/analytics",
      },
      yes: true,
    });
    const pgConfig = fs.readFileSync(
      path.join(root, "analytics", "config.ts"),
      "utf8",
    );
    assert.match(pgConfig, /PostgresDialect/);
    assert.match(pgConfig, /pg\.local:5432\/analytics/);

    await assert.rejects(
      () => runInit(root, "bad/name", { yes: true }),
      /letters, numbers/i,
    );
  });

  it("supports init CLI flags for cache, realtime, idleTimeout, shards, replicas, hooks, plus --shard & cache:purge", async () => {
    const root = makeTempDir("xansql-init-features-");
    const dbDir = path.join(root, "app");

    runCliCmd([
      "--dir",
      root,
      "init",
      "app",
      "--dialect",
      "sqlite",
      "--prefix",
      "app_",
      "--cache",
      "file",
      "--realtime",
      "ws",
      "--ws-port",
      "4011",
      "--idle-timeout",
      "600000",
      "--shards",
      "us,eu",
      "--shard-strategy",
      "hash",
      "--replicas",
      "1",
      "--hooks",
      "--debug",
      "--bridge",
      "/xansql",
      "--uploads",
      "./uploads",
      "--model",
      "Item",
      "--yes",
    ]);

    const appConfig = fs.readFileSync(path.join(dbDir, "config.ts"), "utf8");
    assert.match(appConfig, /FileCacheAdapter/);
    assert.match(appConfig, /realtime: \{ transport: "ws", port: 4011 \}/);
    assert.match(appConfig, /idleTimeout: 600000/);
    assert.match(appConfig, /shards:/);
    assert.match(appConfig, /"us":/);
    assert.match(appConfig, /"eu":/);
    assert.match(appConfig, /strategy: "hash"/);
    assert.match(appConfig, /replicas:/);
    assert.match(appConfig, /hooks:/);
    assert.match(appConfig, /debug: true/);
    assert.match(appConfig, /basepath: "\/xansql"/);

    // Replace config.ts with simple file-backed shards + FileCacheAdapter so CLI status/push/query/cache:purge run cleanly in tempDir
    const shardUsPath = path.join(dbDir, "us.sqlite");
    const shardEuPath = path.join(dbDir, "eu.sqlite");
    const mainPath = path.join(dbDir, "main.sqlite");
    const cacheDir = path.join(dbDir, ".cache");

    fs.writeFileSync(
      path.join(dbDir, "config.ts"),
      `import SqliteDialect from "xansql/dialect/Sqlite";
import FileCacheAdapter from "xansql/cache/File";
import type { XansqlConfig } from "xansql";
export default {
  dialect: SqliteDialect(${JSON.stringify(mainPath)}),
  shards: {
    nodes: {
      us: SqliteDialect(${JSON.stringify(shardUsPath)}),
      eu: SqliteDialect(${JSON.stringify(shardEuPath)}),
    },
  },
  cache: { ttl: 60000, adapter: FileCacheAdapter({ dir: ${JSON.stringify(cacheDir)} }) },
  realtime: true,
  idleTimeout: 900000,
} satisfies XansqlConfig;
`,
      "utf8",
    );

    const statusMain = runCliCmd(["--dir", root, "status", "app"]);
    assert.match(statusMain, /\[OK\] app \(sqlite\)/);
    assert.match(statusMain, /shards/);
    assert.match(statusMain, /cache/);
    assert.match(statusMain, /realtime:sse/);
    assert.match(statusMain, /idleTimeout:900000ms/);

    const statusUs = runCliCmd(["--dir", root, "status", "app", "--shard", "us"]);
    assert.match(statusUs, /\[OK\] app:us \(sqlite\)/);

    runCliCmd(["--dir", root, "push", "app", "--shard", "eu"]);

    runCliCmd([
      "--dir",
      root,
      "query",
      "INSERT INTO items DEFAULT VALUES;",
      "app",
      "--shard",
      "eu",
    ]);
    const checkEu = SqliteDialect(shardEuPath);
    const euRows = await checkEu.execute('SELECT count(*) AS cnt FROM "items"');
    assert.equal(euRows.results[0].cnt, 1);
    await checkEu.close?.();

    // Seed an entry into FileCacheAdapter directory and verify cache:purge removes it
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(
      path.join(cacheDir, "xan_test_entry.json"),
      JSON.stringify({ expiresAt: null, payload: [] }),
      "utf8",
    );
    assert.equal(fs.readdirSync(cacheDir).length, 1);
    runCliCmd(["--dir", root, "cache:purge", "app", "--all"]);
    assert.equal(fs.readdirSync(cacheDir).length, 0);
  });
});
