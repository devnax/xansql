import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { createJiti } from "jiti";
import Xansql, {
  Model,
  XQL,
  XansqlError,
  type Dialect,
  type DialectResult,
} from "../src/index";
import {
  deserializeBridgeError,
  deserializeBridgePayload,
  serializeBridgePayload,
} from "../src/bridge";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";
import {
  escapeStringLiteral,
  isPlainObject,
  quoteIdent,
} from "../src/model/build/sqlUtils";

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    email: XQL.email().unique(),
    role: XQL.enum(["admin", "editor", "viewer"] as const),
    score: XQL.number().nullable(),
    payload: XQL.binary().nullable(),
    avatar: XQL.file().nullable(),
    createdAt: XQL.createdAt(),
    posts: XQL.many(PostSchema, "author"),
  };
}

class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.string(),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
  };
}

async function setupSqliteDb(options: { validate?: boolean } = {}): Promise<{
  db: Xansql;
  UserModel: UserSchema;
  PostModel: PostSchema;
}> {
  const db = new Xansql({
    dialect: SqliteDialect(":memory:"),
    validate: options.validate,
  });
  const UserModel = db.model(UserSchema);
  const PostModel = db.model(PostSchema);
  const pushSqls = generatePushSql(db.models, "sqlite");
  for (const sql of pushSqls) {
    await db.query(sql);
  }
  return { db, UserModel, PostModel };
}

describe("Security & Correctness", () => {
  const tempDirs: string[] = [];

  after(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("uses parameterized queries and blocks SQL injection strings", async () => {
    const queries: { sql: string; params?: unknown[] }[] = [];
    const { db, UserModel } = await setupSqliteDb();
    db.config.hooks;

    const trackedDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      hooks: {
        beforeQuery: (sql, params) => {
          queries.push({ sql, params });
        },
      },
    });
    const TrackedUser = trackedDb.model(UserSchema);
    trackedDb.model(PostSchema);
    for (const sql of generatePushSql(trackedDb.models, "sqlite")) {
      await trackedDb.query(sql);
    }

    const evil = "alice'; DROP TABLE users; -- \\";
    const [created] = await TrackedUser.create({
      data: {
        name: evil,
        email: "alice@example.com",
        role: "admin",
        score: 10,
      },
    });
    assert.equal(created.name, evil);

    const found = await TrackedUser.find({ where: { name: evil } });
    assert.equal(found.length, 1);
    assert.equal(found[0].email, "alice@example.com");

    const selectQuery = queries.find((q) =>
      q.sql.includes('FROM "users" AS t0 WHERE t0."name" = ?'),
    );
    assert.ok(selectQuery, "Expected parameterized SELECT query");
    assert.deepEqual(selectQuery.params, [evil]);

    await trackedDb.close();
    await db.close();
  });

  it("hardens identifier and string escaping helpers", () => {
    assert.equal(quoteIdent('bad"name', "sqlite"), '"bad""name"');
    assert.equal(quoteIdent("bad`name", "mysql"), "`bad``name`");
    assert.throws(() => quoteIdent("bad\0name", "postgres"));

    assert.equal(escapeStringLiteral("a\\b'c", "mysql"), "'a\\\\b''c'");
    assert.equal(escapeStringLiteral("a\\b'c", "sqlite"), "'a\\b''c'");
    assert.throws(() => escapeStringLiteral("bad\0val", "mysql"));
  });

  it("escapes LIKE wildcards in contains, startsWith, and endsWith", async () => {
    const { db, UserModel } = await setupSqliteDb();
    await UserModel.create({
      data: [
        { name: "discount 50% off", email: "a@test.com", role: "viewer" },
        { name: "discount 500 off", email: "b@test.com", role: "viewer" },
        { name: "user_1", email: "c@test.com", role: "viewer" },
        { name: "userX1", email: "d@test.com", role: "viewer" },
        { name: "bang!end", email: "e@test.com", role: "viewer" },
      ],
    });

    const pct = await UserModel.find({
      where: { name: { contains: "50%" } },
    });
    assert.deepEqual(
      pct.map((u) => u.email),
      ["a@test.com"],
    );

    const under = await UserModel.find({
      where: { name: { startsWith: "user_" } },
    });
    assert.deepEqual(
      under.map((u) => u.email),
      ["c@test.com"],
    );

    const bang = await UserModel.find({
      where: { name: { endsWith: "!end" } },
    });
    assert.deepEqual(
      bang.map((u) => u.email),
      ["e@test.com"],
    );

    await db.close();
  });

  it("does not treat Uint8Array or Buffer as plain condition objects", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const buf = Buffer.from([5, 6, 7]);
    assert.equal(isPlainObject(bytes), false);
    assert.equal(isPlainObject(buf), false);
    assert.equal(isPlainObject(new Date()), false);
    assert.equal(isPlainObject({ a: 1 }), true);

    const { db, UserModel } = await setupSqliteDb();
    await UserModel.create({
      data: [
        {
          name: "BinOne",
          email: "bin1@test.com",
          role: "viewer",
          payload: bytes,
        },
        {
          name: "BinTwo",
          email: "bin2@test.com",
          role: "viewer",
          payload: buf,
        },
      ],
    });

    const found = await UserModel.find({
      where: { payload: bytes },
    });
    assert.equal(found.length, 1);
    assert.equal(found[0].email, "bin1@test.com");

    await db.close();
  });

  it("isolates concurrent transactions and supports nested savepoints", async () => {
    const { db, UserModel } = await setupSqliteDb();

    // Concurrent transactions: tx1 rolls back, tx2 commits
    const tx1 = db
      .transaction(async () => {
        await UserModel.create({
          data: { name: "Rollback", email: "rb@test.com", role: "viewer" },
          transaction: false,
        });
        await new Promise((r) => setTimeout(r, 20));
        throw new Error("Abort tx1");
      })
      .catch((err) => err);

    const tx2 = db.transaction(async () => {
      await UserModel.create({
        data: { name: "Commit", email: "ok@test.com", role: "admin" },
      });
    });

    const [err1] = await Promise.all([tx1, tx2]);
    assert.ok(err1 instanceof Error);
    assert.equal(await UserModel.count(), 1);

    // Nested transaction savepoint rollback inside outer commit
    await db.transaction(async () => {
      await UserModel.create({
        data: { name: "Outer", email: "outer@test.com", role: "editor" },
      });

      await db
        .transaction(async () => {
          await UserModel.create({
            data: { name: "Inner", email: "inner@test.com", role: "viewer" },
          });
          throw new Error("Rollback inner savepoint only");
        })
        .catch(() => undefined);
    });

    const all = await UserModel.find({ order: { id: "asc" } });
    assert.deepEqual(
      all.map((u) => u.email),
      ["ok@test.com", "outer@test.com"],
    );

    // Verify model writes inside db.transaction() skip SAVEPOINT by default unless transaction: true
    const txSqls: string[] = [];
    const spyDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      hooks: {
        beforeQuery: (sql) => {
          txSqls.push(sql);
        },
      },
    });
    const SpyUser = spyDb.model(UserSchema);
    for (const sql of generatePushSql(spyDb.models, "sqlite")) {
      await spyDb.query(sql);
    }
    txSqls.length = 0;

    await spyDb.transaction(async () => {
      assert.equal(spyDb.inTransaction, true);
      const [u] = await SpyUser.create({
        data: { name: "NoSP", email: "nosp@test.com", role: "viewer" },
      });
      await SpyUser.update({ where: { id: u.id }, data: { name: "NoSP2" } });
      assert.equal(
        txSqls.some((s) => s.startsWith("SAVEPOINT")),
        false,
      );

      await SpyUser.delete({ where: { id: u.id }, transaction: true });
      assert.equal(
        txSqls.some((s) => s.startsWith("SAVEPOINT")),
        true,
      );
    });
    assert.equal(spyDb.inTransaction, false);

    await spyDb.close();
    await db.close();
  });

  it("pins connection during transactions and builds sequential Postgres placeholders", async () => {
    const log: { conn: number; sql: string; params?: unknown[] }[] = [];
    let connSeq = 0;

    const mockPostgres: Dialect = {
      engine: "postgres",
      execute: async (sql, params): Promise<DialectResult> => {
        log.push({ conn: ++connSeq, sql, params });
        return { results: [], insertId: null, affectedRows: 0 };
      },
      withConnection: async (fn) => {
        const pinnedId = ++connSeq;
        const connDialect: Dialect = {
          engine: "postgres",
          execute: async (sql, params) => {
            log.push({ conn: pinnedId, sql, params });
            if (sql.startsWith("SELECT") && sql.includes('t0."id"')) {
              return { results: [{ id: 42 }], insertId: null, affectedRows: 0 };
            }
            return { results: [], insertId: null, affectedRows: 1 };
          },
        };
        return fn(connDialect);
      },
    };

    const db = new Xansql({ dialect: mockPostgres });
    const UserModel = db.model(UserSchema);

    await db.transaction(async () => {
      await UserModel.update({
        where: { id: 42 },
        data: { name: "Updated", role: "admin" },
        transaction: false,
      });
    });

    assert.ok(log.length >= 4);
    const pinnedConn = log[0].conn;
    assert.ok(
      log.every((entry) => entry.conn === pinnedConn),
      "All queries inside transaction must share the same pinned connection",
    );
    const updateEntry = log.find((e) => e.sql.startsWith("UPDATE"));
    assert.ok(updateEntry);
    assert.equal(
      updateEntry.sql,
      'UPDATE "users" AS t0 SET "name" = $1, "role" = $2 WHERE t0."id" IN ($3)',
    );
    assert.deepEqual(updateEntry.params, ["Updated", "admin", 42]);
  });

  it("supports distinct array combined with order on unselected columns", async () => {
    const { db, UserModel } = await setupSqliteDb();
    await UserModel.create({
      data: [
        { name: "Zed", email: "z@test.com", role: "admin" },
        { name: "Amy", email: "a@test.com", role: "admin" },
        { name: "Bob", email: "b@test.com", role: "viewer" },
      ],
    });

    const rows = await UserModel.find({
      select: { id: true, role: true },
      distinct: ["role"],
      order: { name: "asc" },
    });

    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((r) => r.role),
      ["admin", "viewer"],
    );
    assert.equal("name" in rows[0], false);

    await db.close();
  });

  it("chunks bulk updates and deletes beyond 500 rows", async () => {
    const { db, UserModel } = await setupSqliteDb();
    const batch = Array.from({ length: 550 }, (_, i) => ({
      name: `User ${i}`,
      email: `user${i}@test.com`,
      role: "viewer" as const,
      score: i,
    }));

    const created = await UserModel.create({ data: batch });
    assert.equal(created.length, 550);

    const updated = await UserModel.update({
      where: { role: "viewer" },
      data: { role: "editor" },
    });
    assert.equal(updated.length, 550);
    assert.equal(await UserModel.count({ role: "editor" }), 550);

    const deleted = await UserModel.delete({
      where: { role: "editor" },
    });
    assert.equal(deleted.length, 550);
    assert.equal(await UserModel.count(), 0);

    await db.close();
  });

  it("respects config.validate and validates file string refs", async () => {
    const strictDb = await setupSqliteDb();
    await assert.rejects(() =>
      strictDb.UserModel.create({
        data: { name: "Bad", email: "not-an-email", role: "viewer" },
      }),
    );
    await assert.rejects(() =>
      strictDb.UserModel.create({
        data: {
          name: "BadFile",
          email: "good@test.com",
          role: "viewer",
          avatar: "" as any,
        },
      }),
    );
    await strictDb.db.close();

    const relaxedDb = await setupSqliteDb({ validate: false });
    const [row] = await relaxedDb.UserModel.create({
      data: { name: "Skip", email: "not-an-email", role: "viewer" },
    });
    assert.equal(row.email, "not-an-email");
    await relaxedDb.db.close();
  });

  it("returns null for min/max/sum/avg on empty sets while count returns 0", async () => {
    const { db, UserModel } = await setupSqliteDb();
    assert.equal(await UserModel.count(), 0);
    assert.equal(await UserModel.min("score"), null);
    assert.equal(await UserModel.max("score"), null);
    assert.equal(await UserModel.sum("score"), null);
    assert.equal(await UserModel.avg("score"), null);

    await UserModel.create({
      data: { name: "Zero", email: "zero@test.com", role: "viewer", score: 0 },
    });
    assert.equal(await UserModel.min("score"), 0);
    assert.equal(await UserModel.sum("score"), 0);

    await db.close();
  });

  it("disables raw /query bridge and authorizes structured /rpc calls", async () => {
    const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-test-"));
    tempDirs.push(uploadDir);

    const seenAuth: unknown[] = [];
    let allow = false;

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      file: uploadDir,
      bridge: {
        basepath: "/xansql",
        authorized: (_ctx, meta) => {
          seenAuth.push(meta);
          return allow;
        },
      },
    });
    const UserModel = db.model(UserSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }
    await UserModel.create({
      data: { name: "RpcUser", email: "rpc@test.com", role: "admin" },
    });

    // Bridge payload round-trip for Date and Uint8Array
    const sampleDate = new Date("2026-12-10T01:00:00.000Z");
    const sampleBytes = new Uint8Array([9, 8, 7]);
    const roundTripped = deserializeBridgePayload(
      JSON.parse(
        JSON.stringify(
          serializeBridgePayload({ date: sampleDate, bytes: sampleBytes }),
        ),
      ),
    ) as { date: Date; bytes: Uint8Array };
    assert.ok(roundTripped.date instanceof Date);
    assert.equal(roundTripped.date.toISOString(), sampleDate.toISOString());
    assert.deepEqual(Array.from(roundTripped.bytes), [9, 8, 7]);

    const jiti = createJiti(import.meta.url);
    const { default: httpsealCrypto } = (await jiti.import(
      "httpseal/crypto",
    )) as typeof import("httpseal/crypto");

    // 1) Perform httpseal handshake
    const hsRes = await db.serve(
      new Request("http://localhost/xansql/handshake", {
        method: "POST",
        headers: { "X-request-action": "handshake" },
      }),
    );
    assert.equal(hsRes.status, 200);
    const cookie = (hsRes.headers.get("set-cookie") ?? "").split(";")[0];
    const hsData = (await hsRes.json()) as { key: string };
    assert.ok(hsData.key);

    async function callBridge(
      subPath: string,
      payload: Record<string, unknown>,
    ) {
      const sig = await httpsealCrypto.encrypt(
        {
          t: Date.now(),
          m: "POST",
          p: subPath,
          n: await httpsealCrypto.randomToken(16),
        },
        hsData.key,
      );
      const encryptedBody = await httpsealCrypto.encryptBuffer(
        payload,
        hsData.key,
      );
      return db.serve(
        new Request(`http://localhost/xansql${subPath}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-sig": sig,
            Cookie: cookie,
          },
          body: encryptedBody as unknown as BodyInit,
        }),
      );
    }

    // /rpc without authorization -> 403
    const deniedRes = await callBridge("/rpc", {
      model: "users",
      action: "find",
      args: { select: { id: true, name: true } },
    });
    assert.equal(deniedRes.status, 403);

    // /rpc with authorization -> 200 and executes model action
    allow = true;

    // Old raw /query endpoint must not match any bridge route (undefined -> falls through to 404)
    const rawQueryRes = await callBridge("/query", {
      sql: "SELECT * FROM users",
    });
    assert.equal(rawQueryRes, undefined);

    const okRes = await callBridge("/rpc", {
      model: "users",
      action: "find",
      args: { select: { id: true, name: true } },
    });
    assert.equal(okRes.status, 200);
    const body = deserializeBridgePayload(await okRes.json()) as any[];
    assert.equal(Array.isArray(body), true);
    assert.equal(body[0].name, "RpcUser");
    assert.ok(
      seenAuth.some((m: any) => m?.model === "users" && m?.action === "find"),
    );

    // Unknown action -> 400
    const badActionRes = await callBridge("/rpc", {
      model: "users",
      action: "rawSql",
    });
    assert.equal(badActionRes.status, 400);

    // Concurrent handshake + RPC calls on a fresh bridge must share one router instance
    const freshDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      file: uploadDir,
      bridge: { basepath: "/xansql" },
    });
    const FreshUser = freshDb.model(UserSchema);
    for (const sql of generatePushSql(freshDb.models, "sqlite")) {
      await freshDb.query(sql);
    }
    await FreshUser.create({
      data: { name: "Concurrent", email: "conc@test.com", role: "viewer" },
    });

    const [hsA, hsB] = await Promise.all([
      freshDb.serve(
        new Request("http://localhost/xansql/handshake", {
          method: "POST",
          headers: { "X-request-action": "handshake" },
        }),
      ),
      freshDb.serve(
        new Request("http://localhost/xansql/handshake", {
          method: "POST",
          headers: { "X-request-action": "handshake" },
        }),
      ),
    ]);
    assert.equal(hsA.status, 200);
    assert.equal(hsB.status, 200);
    const hsACookie = (hsA.headers.get("set-cookie") ?? "").split(";")[0];
    const hsAData = (await hsA.json()) as { key: string };

    // Session from hsA must work across concurrent /rpc calls
    const [countRes, findRes] = await Promise.all([
      freshDb.serve(
        new Request("http://localhost/xansql/rpc", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-sig": await httpsealCrypto.encrypt(
              {
                t: Date.now(),
                m: "POST",
                p: "/rpc",
                n: await httpsealCrypto.randomToken(16),
              },
              hsAData.key,
            ),
            Cookie: hsACookie,
          },
          body: (await httpsealCrypto.encryptBuffer(
            { model: "users", action: "count", args: {} },
            hsAData.key,
          )) as unknown as BodyInit,
        }),
      ),
      freshDb.serve(
        new Request("http://localhost/xansql/rpc", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-sig": await httpsealCrypto.encrypt(
              {
                t: Date.now(),
                m: "POST",
                p: "/rpc",
                n: await httpsealCrypto.randomToken(16),
              },
              hsAData.key,
            ),
            Cookie: hsACookie,
          },
          body: (await httpsealCrypto.encryptBuffer(
            { model: "users", action: "find", args: {} },
            hsAData.key,
          )) as unknown as BodyInit,
        }),
      ),
    ]);
    assert.equal(countRes.status, 200);
    assert.equal(findRes.status, 200);
    assert.equal(await countRes.json(), 1);
    const findRows = (await findRes.json()) as any[];
    assert.equal(findRows.length, 1);

    await freshDb.close();
    await db.close();
  });

  it("throws matching validation and server errors on client bridge and server", async () => {
    class StrictUserSchema extends Model {
      table = "strict_users";
      schema = {
        id: XQL.id(),
        name: XQL.name(),
        email: XQL.email().unique(),
        role: XQL.enum(["admin", "viewer"] as const).default("viewer"),
      };
    }

    const serverDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      bridge: { basepath: "/xansql", engine: "sqlite" },
    });
    const ServerUser = serverDb.model(StrictUserSchema);
    for (const sql of generatePushSql(serverDb.models, "sqlite")) {
      await serverDb.query(sql);
    }

    const jiti = createJiti(import.meta.url);
    const { default: httpsealCrypto } = (await jiti.import(
      "httpseal/crypto",
    )) as typeof import("httpseal/crypto");

    const hsRes = await serverDb.serve(
      new Request("http://localhost/xansql/handshake", {
        method: "POST",
        headers: { "X-request-action": "handshake" },
      }),
    );
    assert.equal(hsRes.status, 200);
    const hsCookie = (hsRes.headers.get("set-cookie") ?? "").split(";")[0];
    const hsData = (await hsRes.json()) as { key: string };

    // Server /rpc action error preserves exact Error name & message instead of generic HTTP 400
    const badRpcRes = await serverDb.serve(
      new Request("http://localhost/xansql/rpc", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-sig": await httpsealCrypto.encrypt(
            {
              t: Date.now(),
              m: "POST",
              p: "/rpc",
              n: await httpsealCrypto.randomToken(16),
            },
            hsData.key,
          ),
          Cookie: hsCookie,
        },
        body: (await httpsealCrypto.encryptBuffer(
          {
            model: "strict_users",
            action: "create",
            args: { data: { name: "User 123", email: "user@test.com" } },
          },
          hsData.key,
        )) as unknown as BodyInit,
      }),
    );
    assert.equal(badRpcRes.status, 200);
    const serializedErr = await badRpcRes.json();
    const reconstructedErr = deserializeBridgeError(serializedErr);
    assert.ok(reconstructedErr instanceof Error);
    assert.ok(reconstructedErr instanceof XansqlError);
    assert.equal(
      reconstructedErr.message,
      'Field "name" has an invalid name format.',
    );
    assert.equal(reconstructedErr.code, "INVALID_FORMAT");
    assert.equal(reconstructedErr.model, "StrictUserSchema");
    assert.equal(reconstructedErr.table, "strict_users");
    assert.equal(reconstructedErr.field, "name");
    assert.equal(reconstructedErr.action, "create");

    // Capture server-side errors while typeof window === "undefined"
    let serverErr: Error | null = null;
    try {
      await ServerUser.create({
        data: { name: "User 123", email: "ok@test.com" },
      });
    } catch (err) {
      serverErr = err as Error;
    }

    let serverUpdateErr: Error | null = null;
    try {
      await ServerUser.update({
        where: { id: 1 },
        data: { id: 2 } as any,
      });
    } catch (err) {
      serverUpdateErr = err as Error;
    }

    // Client bridge pre-validates write payloads and throws the exact same XansqlError as server
    const prevWindow = (globalThis as any).window;
    (globalThis as any).window = {};
    try {
      const clientDb = new Xansql({
        bridge: { basepath: "/xansql", engine: "sqlite" },
      });
      const ClientUser = clientDb.model(StrictUserSchema);

      let clientErr: Error | null = null;
      try {
        await ClientUser.create({
          data: { name: "User 123", email: "ok@test.com" },
        });
      } catch (err) {
        clientErr = err as Error;
      }

      assert.ok(serverErr instanceof XansqlError);
      assert.ok(clientErr instanceof XansqlError);
      assert.equal(clientErr.message, serverErr.message);
      assert.equal(clientErr.code, serverErr.code);
      assert.equal(clientErr.model, serverErr.model);
      assert.equal(clientErr.table, serverErr.table);
      assert.equal(clientErr.field, serverErr.field);
      assert.equal(clientErr.action, serverErr.action);

      // Update shape validation also matches between client and server
      let clientUpdateErr: Error | null = null;
      try {
        await ClientUser.update({
          where: { id: 1 },
          data: { id: 2 } as any,
        });
      } catch (err) {
        clientUpdateErr = err as Error;
      }

      assert.ok(serverUpdateErr instanceof XansqlError);
      assert.ok(clientUpdateErr instanceof XansqlError);
      assert.equal(clientUpdateErr.message, serverUpdateErr.message);
      assert.equal(clientUpdateErr.model, serverUpdateErr.model);
      assert.equal(clientUpdateErr.table, serverUpdateErr.table);
      assert.equal(clientUpdateErr.action, serverUpdateErr.action);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window = prevWindow;
      }
    }

    // Server DB constraint error over /rpc also preserves the exact XansqlError metadata
    await ServerUser.create({
      data: { name: "Unique User", email: "dup@test.com" },
    });

    let serverDupErr: Error | null = null;
    try {
      await ServerUser.create({
        data: { name: "Unique User", email: "dup@test.com" },
      });
    } catch (err) {
      serverDupErr = err as Error;
    }

    const dupRpcRes = await serverDb.serve(
      new Request("http://localhost/xansql/rpc", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-sig": await httpsealCrypto.encrypt(
            {
              t: Date.now(),
              m: "POST",
              p: "/rpc",
              n: await httpsealCrypto.randomToken(16),
            },
            hsData.key,
          ),
          Cookie: hsCookie,
        },
        body: (await httpsealCrypto.encryptBuffer(
          {
            model: "strict_users",
            action: "create",
            args: { data: { name: "Unique User", email: "dup@test.com" } },
          },
          hsData.key,
        )) as unknown as BodyInit,
      }),
    );
    assert.equal(dupRpcRes.status, 200);
    const rpcDupErr = deserializeBridgeError(await dupRpcRes.json());

    assert.ok(serverDupErr instanceof XansqlError);
    assert.ok(rpcDupErr instanceof XansqlError);
    assert.equal(rpcDupErr.message, serverDupErr.message);
    assert.equal(rpcDupErr.model, serverDupErr.model);
    assert.equal(rpcDupErr.table, serverDupErr.table);
    assert.equal(rpcDupErr.action, serverDupErr.action);
    assert.equal(rpcDupErr.dbCode, serverDupErr.dbCode);

    await serverDb.close();
  });
});
