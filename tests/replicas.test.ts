import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import Xansql, { Model, XQL, type Dialect, type DialectResult } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

class ItemSchema extends Model {
  table = "items";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    qty: XQL.number().int(),
  };
}

function wrapSpyDialect(
  name: string,
  inner: Dialect,
  log: { target: string; sql: string }[],
  flags: { closed: boolean; failExecute?: boolean } = { closed: false },
): Dialect {
  return {
    engine: inner.engine,
    supportsTransactions: inner.supportsTransactions,
    execute: async (sql, params): Promise<DialectResult> => {
      log.push({ target: name, sql });
      if (flags.failExecute) {
        throw new Error(`${name} connection lost`);
      }
      return inner.execute(sql, params);
    },
    withConnection: inner.withConnection
      ? async (fn) =>
          inner.withConnection!(async (conn) =>
            fn({
              engine: conn.engine,
              supportsTransactions: conn.supportsTransactions,
              execute: async (sql, params) => {
                log.push({ target: `${name}:tx`, sql });
                return conn.execute(sql, params);
              },
            }),
          )
      : undefined,
    close: async () => {
      flags.closed = true;
      await inner.close?.();
    },
  };
}

async function setupReplicaDb(options: {
  strategy?: "round-robin" | "random";
  fallbackToPrimary?: boolean;
  failReplica1?: boolean;
} = {}) {
  const log: { target: string; sql: string }[] = [];
  const primaryFlags = { closed: false };
  const r1Flags = { closed: false, failExecute: Boolean(options.failReplica1) };
  const r2Flags = { closed: false };

  const rawPrimary = SqliteDialect(":memory:");
  const rawR1 = SqliteDialect(":memory:");
  const rawR2 = SqliteDialect(":memory:");

  const primary = wrapSpyDialect("primary", rawPrimary, log, primaryFlags);
  const replica1 = wrapSpyDialect("replica1", rawR1, log, r1Flags);
  const replica2 = wrapSpyDialect("replica2", rawR2, log, r2Flags);

  const db = new Xansql({
    dialect: primary,
    replicas: {
      read: [replica1, replica2],
      strategy: options.strategy,
      fallbackToPrimary: options.fallbackToPrimary,
    },
  });
  const ItemModel = db.model(ItemSchema);

  // Initialize identical schema in primary + both replicas (simulating DB replication)
  const ddl = generatePushSql(db.models, "sqlite");
  for (const sql of ddl) {
    await rawPrimary.execute(sql);
    await rawR1.execute(sql);
    await rawR2.execute(sql);
  }
  await rawR1.execute('INSERT INTO "items" ("name", "qty") VALUES (?, ?)', ["R1", 10]);
  await rawR2.execute('INSERT INTO "items" ("name", "qty") VALUES (?, ?)', ["R2", 20]);

  return { db, ItemModel, log, primaryFlags, r1Flags, r2Flags };
}

describe("Read Replicas", () => {
  it("routes reads round-robin across replicas and writes to primary", async () => {
    const { db, ItemModel, log, primaryFlags, r1Flags, r2Flags } =
      await setupReplicaDb();

    const read1 = await ItemModel.find();
    const read2 = await ItemModel.find();
    assert.equal(read1[0].name, "R1");
    assert.equal(read2[0].name, "R2");

    const targets = log.map((e) => e.target);
    assert.deepEqual(targets, ["replica1", "replica2"]);

    log.length = 0;
    const [created] = await ItemModel.create({
      data: { name: "PrimaryWrite", qty: 5 },
    });
    assert.equal(created.name, "PrimaryWrite");
    assert.ok(log.every((e) => e.target.startsWith("primary")));

    await db.close();
    assert.equal(primaryFlags.closed, true);
    assert.equal(r1Flags.closed, true);
    assert.equal(r2Flags.closed, true);
  });

  it("supports random replica strategy", async () => {
    const { db, ItemModel, log } = await setupReplicaDb({ strategy: "random" });
    for (let i = 0; i < 6; i++) {
      await ItemModel.count();
    }
    assert.equal(log.length, 6);
    assert.ok(
      log.every((e) => e.target === "replica1" || e.target === "replica2"),
    );
    await db.close();
  });

  it("keeps transactions and transaction:false post-write reads on primary", async () => {
    const { db, ItemModel, log } = await setupReplicaDb();

    await db.transaction(async () => {
      await ItemModel.create({ data: { name: "TxItem", qty: 1 } });
      await ItemModel.find();
      await ItemModel.count();
    });
    assert.ok(log.every((e) => e.target.startsWith("primary")));

    log.length = 0;
    const [created] = await ItemModel.create({
      data: { name: "NoTx", qty: 2 },
      transaction: false,
    });
    await ItemModel.update({
      where: { id: created.id },
      data: { qty: 3 },
      transaction: false,
    });
    await ItemModel.delete({
      where: { id: created.id },
      transaction: false,
    });
    assert.ok(log.every((e) => e.target === "primary"));

    await db.close();
  });

  it("respects primary:true overrides, locking SELECTs, and string literals", async () => {
    const { db, ItemModel, log } = await setupReplicaDb();
    await ItemModel.create({
      data: { name: "notes for update", qty: 9 },
    });
    log.length = 0;

    await ItemModel.find({ primary: true });
    await ItemModel.findOne({ primary: true });
    await ItemModel.findById(1, { primary: true });
    await ItemModel.paginate({ page: 1, perpage: 5, primary: true });
    await ItemModel.count(undefined, { primary: true });
    await ItemModel.exists(undefined, { primary: true });
    await ItemModel.min("qty", undefined, { primary: true });
    await ItemModel.max("qty", undefined, { primary: true });
    await ItemModel.sum("qty", undefined, { primary: true });
    await ItemModel.avg("qty", undefined, { primary: true });
    await ItemModel.aggregate({ select: { qty: { sum: true } }, primary: true });
    await db.query('SELECT * FROM "items"', { primary: true });

    // Locking read + write CTE must route to primary
    await db.query('SELECT * FROM "items" -- FOR UPDATE\n');
    // Note: real FOR UPDATE syntax (avoid SQLite syntax error by checking via mock)
    assert.ok(log.every((e) => e.target === "primary"));

    // String literal containing 'for update' must still route to replica
    log.length = 0;
    const litRes = await ItemModel.find({
      where: { name: "notes for update" },
    });
    assert.equal(litRes.length, 0); // only on primary, not seeded in replica1
    assert.deepEqual(
      log.map((e) => e.target),
      ["replica1"],
    );

    await db.close();
  });

  it("routes FOR UPDATE and CTE writes to primary", async () => {
    const log: { target: string; sql: string }[] = [];
    const primary: Dialect = {
      engine: "postgres",
      execute: async (sql) => {
        log.push({ target: "primary", sql });
        return { results: [], insertId: null, affectedRows: 0 };
      },
    };
    const replica: Dialect = {
      engine: "postgres",
      execute: async (sql) => {
        log.push({ target: "replica", sql });
        return { results: [], insertId: null, affectedRows: 0 };
      },
    };

    const db = new Xansql({ dialect: primary, replicas: [replica] });
    await db.query('SELECT * FROM "items"');
    await db.query('SELECT * FROM "items" FOR UPDATE');
    await db.query('SELECT * FROM "items" LOCK IN SHARE MODE');
    await db.query('WITH d AS (DELETE FROM "items" RETURNING *) SELECT * FROM d');

    assert.deepEqual(
      log.map((e) => e.target),
      ["replica", "primary", "primary", "primary"],
    );
  });

  it("falls back to primary when replica fails and fallbackToPrimary is enabled", async () => {
    const { db, ItemModel, log } = await setupReplicaDb({
      failReplica1: true,
      fallbackToPrimary: true,
    });
    await ItemModel.create({ data: { name: "OnPrimary", qty: 7 } });
    log.length = 0;

    const rows = await ItemModel.find();
    assert.equal(rows[0].name, "OnPrimary");
    assert.deepEqual(
      log.map((e) => e.target),
      ["replica1", "primary"],
    );
    await db.close();

    const strict = await setupReplicaDb({
      failReplica1: true,
      fallbackToPrimary: false,
    });
    await assert.rejects(() => strict.ItemModel.find(), /connection lost/);
    await strict.db.close();
  });

  it("rejects replicas with mismatched dialect engine", () => {
    assert.throws(
      () =>
        new Xansql({
          dialect: {
            engine: "postgres",
            execute: async () => ({ results: [], insertId: null, affectedRows: 0 }),
          },
          replicas: [
            {
              engine: "mysql",
              execute: async () => ({ results: [], insertId: null, affectedRows: 0 }),
            },
          ],
        }),
      /does not match primary dialect engine/i,
    );
  });

  it("syncs create, update, delete and committed transactions to all replicas when sync:true", async () => {
    const primary = SqliteDialect(":memory:");
    const r1 = SqliteDialect(":memory:");
    const r2 = SqliteDialect(":memory:");

    const db = new Xansql({
      dialect: primary,
      replicas: {
        read: [r1, r2],
        sync: true,
      },
    });
    const ItemModel = db.model(ItemSchema);

    // DDL via db.query automatically replicates when sync: true
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }

    // Create row on primary -> auto-replicates with exact same ID
    const [a] = await ItemModel.create({ data: { name: "Alpha", qty: 10 } });
    const [b] = await ItemModel.create({ data: { name: "Beta", qty: 20 } });
    assert.equal(a.id, 1);
    assert.equal(b.id, 2);

    assert.deepEqual(
      (await r1.execute('SELECT id, name, qty FROM "items" ORDER BY id ASC')).results,
      [
        { id: 1, name: "Alpha", qty: 10 },
        { id: 2, name: "Beta", qty: 20 },
      ],
    );
    assert.deepEqual(
      (await r2.execute('SELECT id, name, qty FROM "items" ORDER BY id ASC')).results,
      [
        { id: 1, name: "Alpha", qty: 10 },
        { id: 2, name: "Beta", qty: 20 },
      ],
    );

    // Update + delete sync
    await ItemModel.update({ where: { id: 1 }, data: { qty: 99 } });
    await ItemModel.delete({ where: { id: 2 } });

    assert.deepEqual(
      (await r1.execute('SELECT id, name, qty FROM "items" ORDER BY id ASC')).results,
      [{ id: 1, name: "Alpha", qty: 99 }],
    );
    assert.deepEqual(
      (await r2.execute('SELECT id, name, qty FROM "items" ORDER BY id ASC')).results,
      [{ id: 1, name: "Alpha", qty: 99 }],
    );

    // Rolled-back transaction must NOT touch replicas
    await db
      .transaction(async () => {
        await ItemModel.create({ data: { name: "ShouldRollback", qty: 5 } });
        throw new Error("Abort");
      })
      .catch(() => undefined);

    assert.equal(
      (await r1.execute('SELECT COUNT(*) AS c FROM "items"')).results[0].c,
      1,
    );

    // Nested savepoint rollback inside committed outer tx only replicates committed writes
    await db.transaction(async () => {
      await ItemModel.create({ data: { name: "CommittedInTx", qty: 7 } });
      await db
        .transaction(async () => {
          await ItemModel.create({ data: { name: "InnerAbort", qty: 8 } });
          throw new Error("Rollback savepoint");
        })
        .catch(() => undefined);
    });

    const r2Final = (
      await r2.execute('SELECT name, qty FROM "items" ORDER BY id ASC')
    ).results;
    assert.deepEqual(r2Final, [
      { name: "Alpha", qty: 99 },
      { name: "CommittedInTx", qty: 7 },
    ]);

    await db.close();
  });

  it("syncReplicas bootstraps existing SQLite files and generic row-by-row replicas", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-sync-"));
    try {
      const pFile = path.join(tmpDir, "primary.sqlite");
      const r1File = path.join(tmpDir, "r1.sqlite");
      const r2File = path.join(tmpDir, "r2.sqlite");

      const pDial = SqliteDialect(pFile);
      const r1Dial = SqliteDialect(r1File);
      const r2Dial = SqliteDialect(r2File);

      // Populate primary BEFORE replicas even exist
      const seedDb = new Xansql({ dialect: pDial });
      const SeedItem = seedDb.model(ItemSchema);
      for (const sql of generatePushSql(seedDb.models, "sqlite")) {
        await seedDb.query(sql);
      }
      await SeedItem.create({
        data: [
          { name: "Old1", qty: 1 },
          { name: "Old2", qty: 2 },
        ],
      });
      await seedDb.close();

      // Now attach both empty replicas + run syncReplicas
      const db = new Xansql({
        dialect: pDial,
        replicas: { read: [r1Dial, r2Dial], sync: true },
      });
      const ItemModel = db.model(ItemSchema);
      const res = await db.syncReplicas();
      assert.equal(res.synced, 2);
      assert.equal(res.skipped, 0);

      // Both replicas now have existing rows, and subsequent find() reads them
      const fromR1 = await ItemModel.find({ order: { id: "asc" } });
      const fromR2 = await ItemModel.find({ order: { id: "asc" } });
      assert.deepEqual(
        fromR1.map((x) => x.name),
        ["Old1", "Old2"],
      );
      assert.deepEqual(
        fromR2.map((x) => x.name),
        ["Old1", "Old2"],
      );

      // Generic row-by-row sync on :memory:
      const memP = SqliteDialect(":memory:");
      const memR = SqliteDialect(":memory:");
      const memDb = new Xansql({ dialect: memP, replicas: [memR] });
      const MemItem = memDb.model(ItemSchema);
      for (const sql of generatePushSql(memDb.models, "sqlite")) {
        await memDb.query(sql);
      }
      await MemItem.create({ data: { name: "MemRow", qty: 42 } });
      const memSync = await memDb.syncReplicas({ force: true });
      assert.equal(memSync.synced, 1);
      assert.equal(memSync.rows, 1);
      assert.deepEqual(
        (await memR.execute('SELECT name, qty FROM "items"')).results,
        [{ name: "MemRow", qty: 42 }],
      );

      await memDb.close();
      await db.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("syncRetries recovers transient replica write failures without quarantining", async () => {
    const pRaw = SqliteDialect(":memory:");
    const rRaw = SqliteDialect(":memory:");
    let attempts = 0;

    const flakyReplica: Dialect = {
      engine: rRaw.engine,
      supportsTransactions: rRaw.supportsTransactions,
      execute: async (sql, params) => {
        if (/^\s*INSERT\b/i.test(sql) && attempts < 2) {
          attempts++;
          throw new Error("SQLITE_BUSY");
        }
        return rRaw.execute(sql, params);
      },
      close: () => rRaw.close?.() ?? Promise.resolve(),
    };

    const syncErrors: number[] = [];
    const db = new Xansql({
      dialect: pRaw,
      replicas: {
        read: [flakyReplica],
        sync: true,
        syncRetries: 2,
      },
      hooks: {
        onReplicaSyncError: (info) => {
          syncErrors.push(info.replicaIndex);
        },
      },
    });
    const ItemModel = db.model(ItemSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await pRaw.execute(sql);
      await rRaw.execute(sql);
    }

    await ItemModel.create({ data: { name: "Retried", qty: 7 } });

    assert.equal(attempts, 2);
    assert.deepEqual(syncErrors, []);
    assert.deepEqual(db.getReplicaStatus(), [
      { index: 0, engine: "sqlite", healthy: true },
    ]);
    assert.deepEqual(
      (await rRaw.execute('SELECT name, qty FROM "items"')).results,
      [{ name: "Retried", qty: 7 }],
    );

    await db.close();
  });

  it("quarantines failed replica deletes to avoid ghost reads and recovers via syncReplicas", async () => {
    const pRaw = SqliteDialect(":memory:");
    const r1Raw = SqliteDialect(":memory:");
    const r2Raw = SqliteDialect(":memory:");
    const log: { target: string; sql: string }[] = [];

    let failR1Deletes = false;
    let failR2Updates = false;
    const r1: Dialect = {
      engine: r1Raw.engine,
      supportsTransactions: r1Raw.supportsTransactions,
      execute: async (sql, params) => {
        log.push({ target: "r1", sql });
        if (failR1Deletes && /^\s*DELETE\b/i.test(sql)) {
          throw new Error("r1 write lost");
        }
        return r1Raw.execute(sql, params);
      },
      close: () => r1Raw.close?.() ?? Promise.resolve(),
    };
    const r2: Dialect = {
      engine: r2Raw.engine,
      supportsTransactions: r2Raw.supportsTransactions,
      execute: async (sql, params) => {
        log.push({ target: "r2", sql });
        if (failR2Updates && /^\s*UPDATE\b/i.test(sql)) {
          throw new Error("r2 write lost");
        }
        return r2Raw.execute(sql, params);
      },
      close: () => r2Raw.close?.() ?? Promise.resolve(),
    };
    const primary = wrapSpyDialect("primary", pRaw, log);

    const syncErrors: { replicaIndex: number; sql: string }[] = [];
    const db = new Xansql({
      dialect: primary,
      replicas: {
        read: [r1, r2],
        strategy: "round-robin",
        sync: true,
        syncRetries: 1,
      },
      hooks: {
        onReplicaSyncError: (info) => {
          syncErrors.push({ replicaIndex: info.replicaIndex, sql: info.sql });
        },
      },
    });
    const ItemModel = db.model(ItemSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await pRaw.execute(sql);
      await r1Raw.execute(sql);
      await r2Raw.execute(sql);
    }

    await ItemModel.create({
      data: [
        { name: "Alpha", qty: 1 },
        { name: "Beta", qty: 2 },
      ],
    });

    // Fail DELETE on r1 so r1 still has ghost row "Alpha"
    failR1Deletes = true;
    await ItemModel.delete({ where: { name: "Alpha" } });

    assert.equal(syncErrors.length, 1);
    assert.equal(syncErrors[0].replicaIndex, 0);
    assert.match(syncErrors[0].sql, /^\s*DELETE\b/i);
    assert.deepEqual(db.getReplicaStatus(), [
      { index: 0, engine: "sqlite", healthy: false },
      { index: 1, engine: "sqlite", healthy: true },
    ]);

    // Subsequent reads never touch quarantined r1 and never return ghost "Alpha"
    log.length = 0;
    for (let i = 0; i < 4; i++) {
      const rows = await ItemModel.find({ order: { id: "asc" } });
      assert.deepEqual(
        rows.map((r) => r.name),
        ["Beta"],
      );
    }
    assert.equal(
      log.some((entry) => entry.target === "r1" && /^\s*SELECT\b/i.test(entry.sql)),
      false,
    );
    assert.equal(
      log.some((entry) => entry.target === "r2" && /^\s*SELECT\b/i.test(entry.sql)),
      true,
    );

    // If all replicas become unhealthy, reads fall back to primary cleanly
    failR2Updates = true;
    await ItemModel.update({ where: { name: "Beta" }, data: { qty: 99 } });
    assert.deepEqual(db.getReplicaStatus(), [
      { index: 0, engine: "sqlite", healthy: false },
      { index: 1, engine: "sqlite", healthy: false },
    ]);
    log.length = 0;
    const primaryRead = await ItemModel.find({});
    assert.deepEqual(
      primaryRead.map((r) => ({ name: r.name, qty: r.qty })),
      [{ name: "Beta", qty: 99 }],
    );
    assert.equal(
      log.some((entry) => entry.target === "primary" && /^\s*SELECT\b/i.test(entry.sql)),
      true,
    );

    // Recover both replicas via syncReplicas({ force: true })
    failR1Deletes = false;
    failR2Updates = false;
    const res = await db.syncReplicas({ force: true });
    assert.equal(res.synced, 2);
    assert.deepEqual(db.getReplicaStatus(), [
      { index: 0, engine: "sqlite", healthy: true },
      { index: 1, engine: "sqlite", healthy: true },
    ]);

    log.length = 0;
    const afterSync = await ItemModel.find({});
    assert.deepEqual(
      afterSync.map((r) => ({ name: r.name, qty: r.qty })),
      [{ name: "Beta", qty: 99 }],
    );
    assert.equal(
      log.some((entry) => entry.target === "r1" && /^\s*SELECT\b/i.test(entry.sql)),
      true,
    );

    await db.close();
  });

  it("strictSync throws on failed replica sync and serializes concurrent writes in order", async () => {
    const pRaw = SqliteDialect(":memory:");
    const rRaw = SqliteDialect(":memory:");

    const failInsertReplica: Dialect = {
      engine: rRaw.engine,
      supportsTransactions: rRaw.supportsTransactions,
      execute: async (sql, params) => {
        if (/^\s*INSERT\b/i.test(sql)) {
          throw new Error("replica write failed");
        }
        return rRaw.execute(sql, params);
      },
      close: () => rRaw.close?.() ?? Promise.resolve(),
    };

    const strictDb = new Xansql({
      dialect: pRaw,
      replicas: {
        read: [failInsertReplica],
        sync: true,
        syncRetries: 0,
        strictSync: true,
      },
    });
    const StrictModel = strictDb.model(ItemSchema);
    for (const sql of generatePushSql(strictDb.models, "sqlite")) {
      await pRaw.execute(sql);
      await rRaw.execute(sql);
    }

    await assert.rejects(
      StrictModel.create({ data: { name: "StrictRow", qty: 1 } }),
      /replica write failed/,
    );
    assert.deepEqual(strictDb.getReplicaStatus(), [
      { index: 0, engine: "sqlite", healthy: false },
    ]);
    await strictDb.close();

    // Verify commit-order serialization on concurrent writes when replica delays vary
    const ordP = SqliteDialect(":memory:");
    const ordR = SqliteDialect(":memory:");
    let insertCount = 0;
    const replicaObservedNames: string[] = [];
    const jitterReplica: Dialect = {
      engine: ordR.engine,
      supportsTransactions: ordR.supportsTransactions,
      execute: async (sql, params) => {
        if (/^\s*INSERT\b/i.test(sql) && params && params.length > 0) {
          insertCount++;
          const delay = insertCount === 1 ? 30 : 0;
          if (delay > 0) {
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
          const nameParam = params.find((p) => typeof p === "string");
          if (nameParam) replicaObservedNames.push(nameParam);
        }
        return ordR.execute(sql, params);
      },
      close: () => ordR.close?.() ?? Promise.resolve(),
    };

    const ordDb = new Xansql({
      dialect: ordP,
      replicas: { read: [jitterReplica], sync: true },
    });
    const OrdModel = ordDb.model(ItemSchema);
    for (const sql of generatePushSql(ordDb.models, "sqlite")) {
      await ordP.execute(sql);
      await ordR.execute(sql);
    }

    await Promise.all([
      OrdModel.create({ data: { name: "First", qty: 1 } }),
      OrdModel.create({ data: { name: "Second", qty: 2 } }),
    ]);

    assert.deepEqual(replicaObservedNames, ["First", "Second"]);
    await ordDb.close();
  });

  it("syncReplicas resets PostgreSQL serial sequences after row copy", async () => {
    const replicaSqls: string[] = [];
    const pgPrimary: Dialect = {
      engine: "postgres",
      supportsTransactions: true,
      execute: async (sql) => {
        if (/SELECT "id", "name", "qty" FROM "items"/i.test(sql)) {
          return {
            results: [{ id: 5, name: "PgRow", qty: 10 }],
            rowCount: 1,
          };
        }
        return { results: [], rowCount: 0 };
      },
    };
    const pgReplica: Dialect = {
      engine: "postgres",
      supportsTransactions: true,
      execute: async (sql) => {
        replicaSqls.push(sql);
        if (/SELECT MAX/i.test(sql) && /setval/i.test(sql)) {
          return { results: [{ setval: 5 }], rowCount: 1 };
        }
        return { results: [], rowCount: 0 };
      },
    };

    const db = new Xansql({
      dialect: pgPrimary,
      replicas: [pgReplica],
    });
    db.model(ItemSchema);

    const res = await db.syncReplicas({ force: true });
    assert.equal(res.synced, 1);
    assert.equal(res.rows, 1);

    const setvalQuery = replicaSqls.find((s) => /pg_get_serial_sequence/i.test(s));
    assert.ok(setvalQuery, "expected PostgreSQL setval query");
    assert.equal(
      setvalQuery,
      `SELECT setval(pg_get_serial_sequence('items', 'id'), COALESCE((SELECT MAX("id") FROM "items"), 1), (SELECT MAX("id") FROM "items") IS NOT NULL)`,
    );
  });
});
