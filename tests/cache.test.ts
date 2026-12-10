import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import Xansql, {
  Model,
  XQL,
  type XansqlCacheAdapter,
} from "../src/index";
import FileCacheAdapter from "../src/cache/File/index";
import MemoryCacheAdapter from "../src/cache/Memory/index";
import RedisCacheAdapter, {
  type RedisLikeClient,
} from "../src/cache/Redis/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

class OrgSchema extends Model {
  table = "orgs";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    members: XQL.many(MemberSchema, "org"),
  };
}

class MemberSchema extends Model {
  table = "members";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    score: XQL.number().int(),
    org: XQL.one(OrgSchema).nullable().onDelete("SET NULL"),
  };
}

async function setupCacheDb(
  cache?: ConstructorParameters<typeof Xansql>[0]["cache"],
) {
  let selectCalls = 0;
  const db = new Xansql({
    dialect: SqliteDialect(":memory:"),
    ...(cache !== undefined ? { cache } : {}),
    hooks: {
      beforeQuery(sql) {
        if (/^\s*SELECT\b/i.test(sql)) {
          selectCalls++;
        }
      },
    },
  });

  const OrgModel = db.model(OrgSchema);
  const MemberModel = db.model(MemberSchema);

  for (const sql of generatePushSql(db.models, "sqlite")) {
    await db.query(sql);
  }

  return {
    db,
    OrgModel,
    MemberModel,
    getSelectCalls: () => selectCalls,
    resetSelectCalls: () => {
      selectCalls = 0;
    },
  };
}

describe("Query Caching", () => {
  it("disables caching when config.cache is omitted and enables it when passed as an object", async () => {
    // 1) config.cache omitted (void) — caching is disabled even if { cache: true } is passed
    const noConfig = await setupCacheDb();
    await noConfig.OrgModel.create({ data: { name: "Acme" } });
    noConfig.resetSelectCalls();

    await noConfig.OrgModel.find({ cache: true });
    await noConfig.OrgModel.find({ cache: true });
    assert.equal(noConfig.getSelectCalls(), 2);
    assert.equal(await noConfig.db.purgeCache(), 0);

    await noConfig.db.close();

    // 2) config.cache as {} or { ttl, maxEntries } enables opt-in per-query caching
    const enabledDb = await setupCacheDb({});
    await enabledDb.OrgModel.create({ data: { name: "Beta" } });
    enabledDb.resetSelectCalls();

    // Without { cache } option, reads hit DB normally
    await enabledDb.OrgModel.find();
    await enabledDb.OrgModel.find();
    assert.equal(enabledDb.getSelectCalls(), 2);

    // With { cache: true }, reads are cached
    const first = await enabledDb.OrgModel.find({ cache: true });
    assert.equal(first.length, 1);
    assert.equal(enabledDb.getSelectCalls(), 3);

    const second = await enabledDb.OrgModel.find({ cache: true });
    assert.equal(second.length, 1);
    assert.equal(enabledDb.getSelectCalls(), 3);

    // Mutating caller result must not corrupt cached object
    second[0].name = "Mutated";
    const third = await enabledDb.OrgModel.find({ cache: true });
    assert.equal(third[0].name, "Beta");
    assert.equal(enabledDb.getSelectCalls(), 3);

    // primary: true or cache: false bypasses cache read
    await enabledDb.OrgModel.find({ cache: true, primary: true });
    assert.equal(enabledDb.getSelectCalls(), 4);

    await enabledDb.OrgModel.find({ cache: false });
    assert.equal(enabledDb.getSelectCalls(), 5);

    await enabledDb.db.close();
  });

  it("supports TTL expiration, LRU eviction, and all read methods", async () => {
    const { db, OrgModel, MemberModel, getSelectCalls, resetSelectCalls } =
      await setupCacheDb({ ttl: 30, maxEntries: 2 });

    const [org] = await OrgModel.create({ data: { name: "Gamma" } });
    const [m1] = await MemberModel.create({
      data: [
        { name: "Alice", score: 10, org: org.id },
        { name: "Bob", score: 20, org: org.id },
      ],
    });
    resetSelectCalls();

    // Test findOne, findById, count, exists, min, max, sum, avg, paginate, aggregate
    const oneA = await MemberModel.findOne({
      where: { id: m1.id },
      cache: true,
    });
    const oneB = await MemberModel.findOne({
      where: { id: m1.id },
      cache: true,
    });
    assert.equal(oneA?.name, "Alice");
    assert.equal(oneB?.name, "Alice");
    const callsAfterOne = getSelectCalls();
    assert.equal(callsAfterOne, 1);

    // Second key fits in maxEntries: 2
    const c1 = await MemberModel.count(undefined, { cache: true });
    const c2 = await MemberModel.count(undefined, { cache: true });
    assert.equal(c1, 2);
    assert.equal(c2, 2);
    assert.equal(getSelectCalls(), 2);

    // Third key evicts LRU (oneA)
    const sum1 = await MemberModel.sum("score", undefined, { cache: true });
    assert.equal(sum1, 30);
    assert.equal(getSelectCalls(), 3);

    // Re-querying evicted key hits DB again
    await MemberModel.findOne({ where: { id: m1.id }, cache: true });
    assert.equal(getSelectCalls(), 4);

    // TTL expiration (ttl: 25ms)
    await MemberModel.min("score", undefined, { cache: 25 });
    const callsBeforeExpiry = getSelectCalls();
    await MemberModel.min("score", undefined, { cache: 25 });
    assert.equal(getSelectCalls(), callsBeforeExpiry);

    await new Promise((r) => setTimeout(r, 45));
    await MemberModel.min("score", undefined, { cache: 25 });
    assert.equal(getSelectCalls(), callsBeforeExpiry + 1);

    // paginate & exists
    const pageA = await MemberModel.paginate({
      page: 1,
      perpage: 1,
      order: { id: "asc" },
      cache: true,
    });
    const callsAfterPage = getSelectCalls();
    const pageB = await MemberModel.paginate({
      page: 1,
      perpage: 1,
      order: { id: "asc" },
      cache: true,
    });
    assert.equal(pageA.total, 2);
    assert.equal(pageB.results.length, 1);
    assert.equal(getSelectCalls(), callsAfterPage);

    const exA = await MemberModel.exists({ name: "Alice" }, { cache: true });
    const callsAfterExists = getSelectCalls();
    const exB = await MemberModel.exists({ name: "Alice" }, { cache: true });
    assert.equal(exA, true);
    assert.equal(exB, true);
    assert.equal(getSelectCalls(), callsAfterExists);

    await db.close();
  });

  it("auto-invalidates affected tables and relations on writes, respecting transaction rollback/commit", async () => {
    const { db, OrgModel, MemberModel, getSelectCalls, resetSelectCalls } =
      await setupCacheDb({ ttl: 60_000 });

    const [org] = await OrgModel.create({ data: { name: "Delta" } });
    await MemberModel.create({
      data: { name: "M1", score: 5, org: org.id },
    });
    resetSelectCalls();

    // Cache relation query on orgs (selects members -> tagged with both "orgs" and "members")
    const relA = await OrgModel.find({
      select: { id: true, name: true, members: true },
      cache: true,
    });
    assert.equal(relA[0].members.length, 1);
    const callsAfterFirstRel = getSelectCalls();

    await OrgModel.find({
      select: { id: true, name: true, members: true },
      cache: true,
    });
    assert.equal(getSelectCalls(), callsAfterFirstRel);

    // Writing to MemberModel must auto-invalidate OrgModel's relation-tagged cache
    await MemberModel.create({
      data: { name: "M2", score: 15, org: org.id },
    });
    const relB = await OrgModel.find({
      select: { id: true, name: true, members: true },
      cache: true,
    });
    assert.equal(relB[0].members.length, 2);
    assert.ok(getSelectCalls() > callsAfterFirstRel);

    // Transaction rollback must NOT invalidate valid cache
    resetSelectCalls();
    await OrgModel.find({ cache: true });
    assert.equal(getSelectCalls(), 1);

    await assert.rejects(() =>
      db.transaction(async () => {
        await OrgModel.create({ data: { name: "RolledBack" } });
        // Reads inside transaction bypass cache
        const inside = await OrgModel.find({ cache: true });
        assert.equal(inside.length, 2);
        throw new Error("abort tx");
      }),
    );

    const callsBeforePostRollback = getSelectCalls();
    const afterRollback = await OrgModel.find({ cache: true });
    assert.equal(afterRollback.length, 1);
    assert.equal(getSelectCalls(), callsBeforePostRollback);

    // Committed transaction MUST invalidate affected cache
    await db.transaction(async () => {
      await OrgModel.update({
        where: { id: org.id },
        data: { name: "Delta Updated" },
      });
    });
    const callsBeforeAfterCommit = getSelectCalls();
    const afterCommit = await OrgModel.find({ cache: true });
    assert.equal(afterCommit[0].name, "Delta Updated");
    assert.equal(getSelectCalls(), callsBeforeAfterCommit + 1);

    // Manual clearCache by model and global
    await OrgModel.clearCache();
    await OrgModel.find({ cache: true });
    assert.equal(getSelectCalls(), callsBeforeAfterCommit + 2);

    await db.clearCache();
    await OrgModel.find({ cache: true });
    assert.equal(getSelectCalls(), callsBeforeAfterCommit + 3);

    await db.close();
  });

  it("works with a custom cache adapter including null query results", async () => {
    const store = new Map<string, unknown>();
    let sets = 0;
    let deletes = 0;

    // Simulate Redis-like adapter returning null on miss
    const adapter: XansqlCacheAdapter = {
      get: (key) => (store.has(key) ? store.get(key) : null),
      set: (key, value) => {
        sets++;
        store.set(key, value);
      },
      delete: (key) => {
        deletes++;
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    };

    const { db, MemberModel, getSelectCalls, resetSelectCalls } =
      await setupCacheDb({ adapter, ttl: 60_000 });

    // Missing row returns null, and null result is cached properly even with null-returning adapter
    const missing1 = await MemberModel.findOne({
      where: { name: "Nobody" },
      cache: { key: "missing-member", tags: ["custom-tag"] },
    });
    assert.equal(missing1, null);
    assert.equal(getSelectCalls(), 1);
    assert.equal(sets, 1);

    const missing2 = await MemberModel.findOne({
      where: { name: "Nobody" },
      cache: { key: "missing-member", tags: ["custom-tag"] },
    });
    assert.equal(missing2, null);
    assert.equal(getSelectCalls(), 1);

    // Invalidate by custom tag
    await db.clearCache("custom-tag");
    assert.equal(deletes, 1);

    resetSelectCalls();
    await MemberModel.findOne({
      where: { name: "Nobody" },
      cache: { key: "missing-member", tags: ["custom-tag"] },
    });
    assert.equal(getSelectCalls(), 1);

    await db.close();
  });

  it("supports db.purgeCache() with key, tag, table, model, expiredOnly, and all options", async () => {
    const { db, OrgModel, MemberModel, getSelectCalls, resetSelectCalls } =
      await setupCacheDb({ ttl: 60_000 });

    const [org] = await OrgModel.create({ data: { name: "PurgeOrg" } });
    await MemberModel.create({ data: { name: "PurgeMember", score: 10, org: org.id } });
    resetSelectCalls();

    // Purge by key
    await OrgModel.find({ cache: { key: "org:list" } });
    await OrgModel.find({ cache: { key: "org:list" } });
    assert.equal(getSelectCalls(), 1);
    assert.equal(await db.purgeCache({ key: "org:list" }), 1);
    await OrgModel.find({ cache: { key: "org:list" } });
    assert.equal(getSelectCalls(), 2);

    // Purge by tag
    await MemberModel.find({ cache: { key: "m:list", tags: ["team"] } });
    const c1 = getSelectCalls();
    assert.equal(await db.purgeCache({ tags: ["team"] }), 1);
    await MemberModel.find({ cache: { key: "m:list", tags: ["team"] } });
    assert.equal(getSelectCalls(), c1 + 1);

    // Purge by model instance and schema class
    await OrgModel.find({ cache: true });
    assert.equal(await db.purgeCache({ model: OrgModel }), 2); // "org:list" + find({ cache: true })
    await OrgModel.find({ cache: true });
    assert.equal(await db.purgeCache({ model: OrgSchema }), 1);

    // Purge expired entries only
    await OrgModel.find({ cache: { key: "short", ttl: 20 } });
    await OrgModel.find({ cache: { key: "long", ttl: 60_000 } });
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(await db.purgeCache({ expiredOnly: true }), 1);

    // "long" must still be a cache hit
    const callsBeforeLong = getSelectCalls();
    await OrgModel.find({ cache: { key: "long", ttl: 60_000 } });
    assert.equal(getSelectCalls(), callsBeforeLong);

    // Purge all
    assert.ok((await db.purgeCache({ all: true })) >= 1);
    await OrgModel.find({ cache: { key: "long", ttl: 60_000 } });
    assert.equal(getSelectCalls(), callsBeforeLong + 1);

    await db.close();
  });

  it("provides MemoryCacheAdapter, FileCacheAdapter, and RedisCacheAdapter helpers", async () => {
    // 1) MemoryCacheAdapter
    const mem = MemoryCacheAdapter({ maxEntries: 2, ttl: 60_000 });
    const {
      db: memDb,
      OrgModel: MemOrg,
      getSelectCalls: memCalls,
      resetSelectCalls: resetMemCalls,
    } = await setupCacheDb({ adapter: mem });
    await MemOrg.create({ data: { name: "MemOrg" } });
    resetMemCalls();

    await MemOrg.find({ cache: { key: "k1" } });
    await MemOrg.find({ cache: { key: "k1" } });
    assert.equal(memCalls(), 1);
    await memDb.purgeCache({ key: "k1" });
    await MemOrg.find({ cache: { key: "k1" } });
    assert.equal(memCalls(), 2);
    await memDb.close();

    // 2) FileCacheAdapter (including Date/Uint8Array round-trip + TTL + clear)
    const tempCacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-fcache-"));
    try {
      const fAdapter = FileCacheAdapter({ dir: tempCacheDir, ttl: 60_000 });
      const sampleDate = new Date("2026-01-02T03:04:05.000Z");
      const sampleBytes = new Uint8Array([1, 2, 3]);
      await fAdapter.set(
        "item:1",
        { createdAt: sampleDate, blob: sampleBytes, name: "Disk" },
        60_000,
      );
      const diskVal = (await fAdapter.get("item:1")) as {
        createdAt: Date;
        blob: Uint8Array;
        name: string;
      };
      assert.ok(diskVal.createdAt instanceof Date);
      assert.equal(diskVal.createdAt.toISOString(), sampleDate.toISOString());
      assert.deepEqual(Array.from(diskVal.blob), [1, 2, 3]);
      assert.equal(diskVal.name, "Disk");

      const {
        db: fileDb,
        OrgModel: FileOrg,
        getSelectCalls: fileCalls,
        resetSelectCalls: resetFileCalls,
      } = await setupCacheDb({ adapter: FileCacheAdapter(tempCacheDir) });
      await FileOrg.create({ data: { name: "DiskOrg" } });
      resetFileCalls();

      const f1 = await FileOrg.find({ cache: true });
      const f2 = await FileOrg.find({ cache: true });
      assert.equal(f1[0].name, "DiskOrg");
      assert.equal(f2[0].name, "DiskOrg");
      assert.equal(fileCalls(), 1);

      await fileDb.purgeCache({ model: FileOrg });
      await FileOrg.find({ cache: true });
      assert.equal(fileCalls(), 2);

      // TTL expiry on disk
      await FileOrg.find({ cache: { key: "short-disk", ttl: 20 } });
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(await fAdapter.get("short-disk"), undefined);

      await fileDb.purgeCache();
      await fileDb.close();
    } finally {
      fs.rmSync(tempCacheDir, { recursive: true, force: true });
    }

    // 3) RedisCacheAdapter with ioredis-like and node-redis-like clients
    const redisRawStore = new Map<string, { val: string; exp?: number }>();
    const ioredisClient: RedisLikeClient = {
      async get(k) {
        const row = redisRawStore.get(k);
        if (!row) return null;
        if (row.exp !== undefined && Date.now() >= row.exp) {
          redisRawStore.delete(k);
          return null;
        }
        return row.val;
      },
      async set(k, v) {
        redisRawStore.set(k, { val: v });
        return "OK";
      },
      async psetex(k, ms, v) {
        redisRawStore.set(k, { val: v, exp: Date.now() + ms });
        return "OK";
      },
      async del(...keys) {
        let count = 0;
        for (const k of keys) {
          if (redisRawStore.delete(String(k))) count++;
        }
        return count;
      },
      async scan(cursor, _m, pattern) {
        void cursor;
        const prefix = String(pattern).replace(/\*$/, "");
        const matched = [...redisRawStore.keys()].filter((k) =>
          k.startsWith(prefix),
        );
        return ["0", matched];
      },
    };

    const rAdapter = RedisCacheAdapter({
      client: ioredisClient,
      prefix: "app:cache:",
      ttl: 60_000,
    });
    const {
      db: redisDb,
      OrgModel: RedisOrg,
      getSelectCalls: redisCalls,
      resetSelectCalls: resetRedisCalls,
    } = await setupCacheDb({ adapter: rAdapter });
    await RedisOrg.create({ data: { name: "RedisOrg" } });
    resetRedisCalls();

    const r1 = await RedisOrg.find({ cache: { key: "r:all" } });
    const r2 = await RedisOrg.find({ cache: { key: "r:all" } });
    assert.equal(r1[0].name, "RedisOrg");
    assert.equal(r2[0].name, "RedisOrg");
    assert.equal(redisCalls(), 1);
    assert.ok(redisRawStore.has("app:cache:r:all"));

    // Purge only prefixed keys via clear()
    redisRawStore.set("unrelated:key", { val: "keep-me" });
    await redisDb.purgeCache();
    assert.equal(redisRawStore.has("app:cache:r:all"), false);
    assert.equal(redisRawStore.get("unrelated:key")?.val, "keep-me");
    await redisDb.close();

    // Also verify node-redis-style client (pSetEx + scanIterator)
    const nodeRedisStore = new Map<string, string>();
    const nodeRedisClient: RedisLikeClient = {
      async get(k) {
        return nodeRedisStore.get(k) ?? null;
      },
      async set(k, v) {
        nodeRedisStore.set(k, v);
        return "OK";
      },
      async pSetEx(k, _ms, v) {
        nodeRedisStore.set(k, v);
        return "OK";
      },
      async del(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) nodeRedisStore.delete(String(k));
        return list.length;
      },
      async *scanIterator(opts) {
        const prefix = String(opts?.MATCH ?? "").replace(/\*$/, "");
        for (const k of [...nodeRedisStore.keys()]) {
          if (k.startsWith(prefix)) yield k;
        }
      },
    };
    const nrAdapter = RedisCacheAdapter({
      client: nodeRedisClient,
      prefix: "nr:",
    });
    await nrAdapter.set("hello", { ok: true }, 5000);
    assert.deepEqual(await nrAdapter.get("hello"), { ok: true });
    await nrAdapter.clear?.();
    assert.equal(nodeRedisStore.size, 0);
  });
});
