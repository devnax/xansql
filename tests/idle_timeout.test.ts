import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import Xansql, { Model, XQL } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import type { Dialect, DialectResult } from "../src/dialect/types";
import { generatePushSql } from "../src/cli/sql/snapshot";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function createTrackedDialect(base: Dialect) {
  let closeCalls = 0;
  let executeCalls = 0;
  let isOpen = false;
  const wrapped: Dialect = {
    engine: base.engine,
    supportsTransactions: base.supportsTransactions,
    filePath: base.filePath,
    async execute(sql, params) {
      executeCalls++;
      isOpen = true;
      return base.execute(sql, params);
    },
    ...(base.withConnection
      ? {
          withConnection<T>(fn: (connDialect: Dialect) => Promise<T>) {
            isOpen = true;
            return base.withConnection!(fn);
          },
        }
      : {}),
    ...(base.backupTo ? { backupTo: base.backupTo } : {}),
    async close() {
      closeCalls++;
      isOpen = false;
      await base.close?.();
    },
  };
  return {
    dialect: wrapped,
    get closeCalls() {
      return closeCalls;
    },
    get executeCalls() {
      return executeCalls;
    },
    get isOpen() {
      return isOpen;
    },
  };
}

describe("Automatic Idle Connection Close (idleTimeout)", () => {
  it("auto-closes an idle disk SQLite dialect and transparently reconnects on the next query", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-idle-"));
    const dbPath = path.join(dir, "app.sqlite");
    try {
      const tracked = createTrackedDialect(SqliteDialect(dbPath));

      class NoteSchema extends Model {
        table = "idle_notes";
        schema = {
          id: XQL.id(),
          text: XQL.string(),
        };
      }

      const db = new Xansql({
        dialect: tracked.dialect,
        idleTimeout: 70,
      });
      const notes = db.model(NoteSchema);
      for (const sql of generatePushSql(db.models, "sqlite")) {
        await db.query(sql);
      }

      await notes.create({ data: { text: "persisted" } });
      assert.equal(tracked.isOpen, true);
      assert.equal(tracked.closeCalls, 0);

      // Keep resetting timer with activity before 70ms expires
      await delay(35);
      await notes.find();
      assert.equal(tracked.closeCalls, 0);

      await delay(35);
      await notes.find();
      assert.equal(tracked.closeCalls, 0);

      // Wait past idleTimeout -> should auto-close cleanly
      await delay(140);
      assert.equal(tracked.closeCalls, 1);
      assert.equal(tracked.isOpen, false);

      // Next query transparently reconnects via lazy driver and sees persisted data
      const afterReconnect = await notes.find();
      assert.equal(afterReconnect.length, 1);
      assert.equal(afterReconnect[0].text, "persisted");
      assert.equal(tracked.isOpen, true);

      await db.close();
      assert.equal(tracked.closeCalls, 2);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never auto-closes SqliteDialect(':memory:') so in-memory data is preserved", async () => {
    const tracked = createTrackedDialect(SqliteDialect(":memory:"));

    class TempSchema extends Model {
      table = "mem_items";
      schema = {
        id: XQL.id(),
        label: XQL.string(),
      };
    }

    const db = new Xansql({
      dialect: tracked.dialect,
      idleTimeout: 40,
    });
    const items = db.model(TempSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }

    await items.create({ data: { label: "still-here" } });
    await delay(100);

    // Must not have closed in-memory DB
    assert.equal(tracked.closeCalls, 0);
    const found = await items.find();
    assert.equal(found.length, 1);
    assert.equal(found[0].label, "still-here");

    await db.close();
    assert.equal(tracked.closeCalls, 1);
  });

  it("defers idle closing while a transaction or slow query is in flight", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-idle-tx-"));
    try {
      const tracked = createTrackedDialect(
        SqliteDialect(path.join(dir, "tx.sqlite")),
      );

      class TxSchema extends Model {
        table = "tx_items";
        schema = {
          id: XQL.id(),
          val: XQL.number(),
        };
      }

      const db = new Xansql({
        dialect: tracked.dialect,
        idleTimeout: 50,
      });
      const items = db.model(TxSchema);
      for (const sql of generatePushSql(db.models, "sqlite")) {
        await db.query(sql);
      }

      // Transaction lasts longer than idleTimeout
      await db.transaction(async () => {
        await items.create({ data: { val: 1 } });
        await delay(120);
        assert.equal(tracked.closeCalls, 0);
        await items.create({ data: { val: 2 } });
      });

      assert.equal(tracked.closeCalls, 0);

      // Once transaction finishes and stays idle, timer closes it
      await delay(120);
      assert.equal(tracked.closeCalls, 1);

      const rows = await items.find();
      assert.equal(rows.length, 2);
      await db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("tracks idle timeouts independently per shard without closing active shards", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-idle-shard-"));
    try {
      const us = createTrackedDialect(
        SqliteDialect(path.join(dir, "us.sqlite")),
      );
      const eu = createTrackedDialect(
        SqliteDialect(path.join(dir, "eu.sqlite")),
      );

      class TenantSchema extends Model {
        table = "tenants";
        schema = {
          id: XQL.id(),
          region: XQL.string(),
        };
      }

      const db = new Xansql({
        idleTimeout: 70,
        shards: {
          nodes: {
            us: us.dialect,
            eu: eu.dialect,
          },
        },
      });
      const tenants = db.model(TenantSchema);

      for (const sql of generatePushSql(db.models, "sqlite")) {
        await db.query(sql, { shard: "us" });
        await db.query(sql, { shard: "eu" });
      }

      await tenants.create({ data: { region: "US" }, shard: "us" });
      await tenants.create({ data: { region: "EU" }, shard: "eu" });

      // Keep "us" warm while "eu" stays untouched past idleTimeout
      for (let i = 0; i < 3; i++) {
        await delay(40);
        await tenants.find({ shard: "us" });
      }

      assert.equal(us.closeCalls, 0);
      assert.equal(us.isOpen, true);
      assert.equal(eu.closeCalls, 1);
      assert.equal(eu.isOpen, false);

      // Re-querying idle "eu" shard reconnects transparently
      const euRows = await tenants.find({ shard: "eu" });
      assert.equal(euRows.length, 1);
      assert.equal(euRows[0].region, "EU");
      assert.equal(eu.isOpen, true);

      await db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("serializes async close() completion before running a new query", async () => {
    const timeline: string[] = [];
    let connected = false;

    const customDialect: Dialect = {
      engine: "postgres",
      async execute(sql): Promise<DialectResult> {
        if (!connected) {
          connected = true;
          timeline.push("reconnect");
        }
        timeline.push(`exec:${sql}`);
        return { results: [], insertId: null, affectedRows: 0 };
      },
      async close() {
        timeline.push("close:start");
        await delay(70);
        connected = false;
        timeline.push("close:end");
      },
    };

    const db = new Xansql({
      dialect: customDialect,
      idleTimeout: 40,
    });

    await db.query("SELECT 1");
    // Wait long enough for close() to be mid-flight (40ms timer + ~20ms into 70ms close)
    await delay(65);
    assert.ok(timeline.includes("close:start"));
    assert.equal(timeline.includes("close:end"), false);

    // Query arriving mid-close must wait for close:end before reconnecting/executing
    await db.query("SELECT 2");
    assert.deepEqual(timeline, [
      "reconnect",
      "exec:SELECT 1",
      "close:start",
      "close:end",
      "reconnect",
      "exec:SELECT 2",
    ]);

    await db.close();
  });
});
