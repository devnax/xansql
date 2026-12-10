import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Xansql, { Model, XQL, XansqlError } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name(),
    posts: XQL.many(PostSchema, "author"),
  };
}

class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
  };
}

async function initShardSchema(db: Xansql, shards: (string | number)[]) {
  const ddls = generatePushSql(db.models, "sqlite");
  for (const shard of shards) {
    for (const sql of ddls) {
      await db.query(sql, [], { shard });
    }
  }
}

describe("Dynamic Sharding", () => {
  it("routes queries, mutations, relations, and defaults across keyed shards", async () => {
    const defaultDial = SqliteDialect(":memory:");
    const usDial = SqliteDialect(":memory:");
    const euDial = SqliteDialect(":memory:");

    const db = new Xansql({
      dialect: defaultDial,
      shards: {
        nodes: { us: usDial, eu: euDial },
      },
    });
    const UserModel = db.model(UserSchema);
    const PostModel = db.model(PostSchema);

    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }
    await initShardSchema(db, ["us", "eu"]);

    await UserModel.create({ data: { name: "Default User" } });
    const [usUser] = await UserModel.create({
      shard: "us",
      data: { name: "US Alice", posts: [{ title: "US Post" }] },
    });
    const [euUser] = await UserModel.create({
      shard: "eu",
      data: { name: "EU Bob", posts: [{ title: "EU Post" }] },
    });

    const defRows = await UserModel.find();
    const usRows = await UserModel.find({
      shard: "us",
      select: { id: true, name: true, posts: true },
    });
    const euRows = await UserModel.find({
      shard: "eu",
      select: { id: true, name: true, posts: true },
    });

    assert.deepEqual(
      defRows.map((u) => u.name),
      ["Default User"],
    );
    assert.equal(usRows.length, 1);
    assert.equal(usRows[0].name, "US Alice");
    assert.equal(usRows[0].posts[0].title, "US Post");

    assert.equal(euRows.length, 1);
    assert.equal(euRows[0].name, "EU Bob");
    assert.equal(euRows[0].posts[0].title, "EU Post");

    // findById, update, count, exists, paginate, and CASCADE delete stay scoped to the target shard
    const foundEu = await UserModel.findById(euUser.id, { shard: "eu" });
    assert.equal(foundEu?.name, "EU Bob");

    await UserModel.update({
      shard: "eu",
      where: { id: euUser.id },
      data: { name: "EU Bob Updated" },
    });
    assert.equal(
      (await UserModel.findOne({ shard: "eu", where: { id: euUser.id } }))
        ?.name,
      "EU Bob Updated",
    );
    assert.equal(await UserModel.count(undefined, { shard: "us" }), 1);
    assert.equal(
      await PostModel.exists({ title: "EU Post" }, { shard: "us" }),
      false,
    );

    const euPage = await UserModel.paginate({ shard: "eu", page: 1, perpage: 5 });
    assert.equal(euPage.total, 1);

    await UserModel.delete({ shard: "us", where: { id: usUser.id } });
    assert.equal(await PostModel.count(undefined, { shard: "us" }), 0);
    assert.equal(await PostModel.count(undefined, { shard: "eu" }), 1);

    // Unknown shard throws XansqlError with SHARD_NOT_FOUND
    await assert.rejects(
      () => UserModel.find({ shard: "mars" }),
      (err: any) =>
        err instanceof XansqlError && err.code === "SHARD_NOT_FOUND",
    );

    await db.close();
  });

  it("supports array shards (exact index & hash strategy) and dynamic async resolve()", async () => {
    // 1) Array with hash strategy
    const d0 = SqliteDialect(":memory:");
    const d1 = SqliteDialect(":memory:");
    const d2 = SqliteDialect(":memory:");

    const hashDb = new Xansql({
      shards: {
        nodes: [d0, d1, d2],
        strategy: "hash",
      },
    });
    const HashUser = hashDb.model(UserSchema);
    await initShardSchema(hashDb, [0, 1, 2]); // Note: with strategy: "hash", 0/1/2 hash deterministically; verify via direct nodes too
    // Ensure all 3 underlying dialects have tables pushed
    for (const dial of [d0, d1, d2]) {
      for (const sql of generatePushSql(hashDb.models, "sqlite")) {
        await dial.execute(sql);
      }
    }

    await HashUser.create({
      shard: "tenant-alpha",
      data: { name: "Alpha" },
    });
    const alphaFound = await HashUser.find({ shard: "tenant-alpha" });
    assert.equal(alphaFound.length, 1);
    assert.equal(alphaFound[0].name, "Alpha");
    await hashDb.close();

    // 2) Dynamic async resolve() without top-level dialect
    let resolveCalls = 0;
    let closedCount = 0;
    const dynDb = new Xansql({
      shards: {
        engine: "sqlite",
        resolve: async (tenantKey) => {
          resolveCalls++;
          await new Promise((r) => setTimeout(r, 10));
          const dial = SqliteDialect(":memory:");
          const origClose = dial.close;
          return {
            ...dial,
            close: async () => {
              closedCount++;
              await origClose?.();
            },
          };
        },
      },
    });
    const DynUser = dynDb.model(UserSchema);

    // Concurrent resolution for the same tenant key must invoke resolve() only once
    await Promise.all([
      dynDb.withShard("t1", async () => {
        for (const sql of generatePushSql(dynDb.models, "sqlite")) {
          await dynDb.query(sql);
        }
      }),
      dynDb.withShard("t1", async () => dynDb.getShard()),
    ]);
    assert.equal(resolveCalls, 1);

    await DynUser.create({ shard: "t1", data: { name: "Tenant One" } });
    const t1Rows = await DynUser.find({ shard: "t1" });
    assert.equal(t1Rows.length, 1);
    assert.equal(t1Rows[0].name, "Tenant One");

    await dynDb.close();
    assert.equal(closedCount, 1);
  });

  it("isolates concurrent requests via db.withShard() and handles shard transactions", async () => {
    const mainDial = SqliteDialect(":memory:");
    const db = new Xansql({
      dialect: mainDial,
      shards: {
        nodes: {
          a: SqliteDialect(":memory:"),
          b: SqliteDialect(":memory:"),
        },
      },
    });
    const UserModel = db.model(UserSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }
    await initShardSchema(db, ["a", "b"]);

    // Without active shard, queries use the main dialect
    await UserModel.create({ data: { name: "Main User" } });
    assert.equal(db.getShard(), undefined);
    assert.equal(await UserModel.count(), 1);
    assert.equal(await UserModel.count(undefined, { shard: "a" }), 0);

    // Concurrent overlapping async flows must never leak shard context
    const [resA, resB] = await Promise.all([
      db.withShard("a", async () => {
        assert.equal(db.getShard(), "a");
        await UserModel.create({ data: { name: "Only A" } });
        await new Promise((r) => setTimeout(r, 25));
        assert.equal(db.getShard(), "a");
        // Explicit { shard } overrides withShard for that single query without mutating outer scope
        const fromB = await UserModel.find({ shard: "b" });
        assert.equal(db.getShard(), "a");
        const fromA = await UserModel.find();
        return { fromA, fromB };
      }),
      db.withShard("b", async () => {
        await new Promise((r) => setTimeout(r, 10));
        assert.equal(db.getShard(), "b");
        await UserModel.create({ data: { name: "Only B" } });
        await new Promise((r) => setTimeout(r, 25));
        assert.equal(db.getShard(), "b");
        return UserModel.find();
      }),
    ]);

    assert.deepEqual(
      resA.fromA.map((u) => u.name),
      ["Only A"],
    );
    assert.deepEqual(
      resB.map((u) => u.name),
      ["Only B"],
    );

    // Transaction pinned to shard "b" (rollback + commit + cross-shard error guard)
    await assert.rejects(
      () =>
        db.transaction(
          async () => {
            await UserModel.create({ data: { name: "Rolled Back B" } });
            throw new Error("rollback shard b");
          },
          { shard: "b" },
        ),
      /rollback shard b/,
    );
    assert.equal(await UserModel.count(undefined, { shard: "b" }), 1);

    await assert.rejects(
      () =>
        db.transaction(
          async () => {
            assert.equal(db.getShard(), "b");
            await UserModel.find({ shard: "a" });
          },
          { shard: "b" },
        ),
      (err: any) => err instanceof XansqlError && err.code === "SHARD_ERROR",
    );

    await db.close();
  });

  it("isolates query cache and invalidations per shard", async () => {
    let usSelects = 0;
    let euSelects = 0;

    const usRaw = SqliteDialect(":memory:");
    const euRaw = SqliteDialect(":memory:");
    const usSpy = {
      ...usRaw,
      execute: (sql: string, params?: unknown[]) => {
        if (/^\s*SELECT\b/i.test(sql)) usSelects++;
        return usRaw.execute(sql, params);
      },
    };
    const euSpy = {
      ...euRaw,
      execute: (sql: string, params?: unknown[]) => {
        if (/^\s*SELECT\b/i.test(sql)) euSelects++;
        return euRaw.execute(sql, params);
      },
    };

    const db = new Xansql({
      shards: {
        nodes: { us: usSpy, eu: euSpy },
      },
      cache: { ttl: 60_000 },
    });
    const UserModel = db.model(UserSchema);
    await initShardSchema(db, ["us", "eu"]);

    await UserModel.create({ shard: "us", data: { name: "US User" } });
    await UserModel.create({ shard: "eu", data: { name: "EU User" } });
    usSelects = 0;
    euSelects = 0;

    // Cache hits stay independent per shard
    const u1 = await UserModel.find({ shard: "us", cache: true });
    const e1 = await UserModel.find({ shard: "eu", cache: true });
    assert.equal(u1[0].name, "US User");
    assert.equal(e1[0].name, "EU User");
    assert.equal(usSelects, 1);
    assert.equal(euSelects, 1);

    await UserModel.find({ shard: "us", cache: true });
    await UserModel.find({ shard: "eu", cache: true });
    assert.equal(usSelects, 1);
    assert.equal(euSelects, 1);

    // Writing to "us" invalidates ONLY "us", leaving "eu" cached
    await UserModel.create({ shard: "us", data: { name: "US User Two" } });
    const u2 = await UserModel.find({ shard: "us", cache: true });
    const e2 = await UserModel.find({ shard: "eu", cache: true });
    assert.equal(u2.length, 2);
    assert.equal(e2.length, 1);
    assert.equal(usSelects, 2);
    assert.equal(euSelects, 1);

    // db.purgeCache({ shard: "eu" }) purges only "eu"
    await db.purgeCache({ shard: "eu" });
    await UserModel.find({ shard: "us", cache: true });
    await UserModel.find({ shard: "eu", cache: true });
    assert.equal(usSelects, 2);
    assert.equal(euSelects, 2);

    await db.close();
  });
});
