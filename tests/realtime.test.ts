import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import Xansql, { Model, XQL, type XansqlConfig, type XansqlRealtimeAdapter } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function installNodeXhrShim() {
  const prevXhr = (globalThis as any).XMLHttpRequest;
  const cookieJar = new Map<string, string>();

  class NodeXhrShim {
    responseType = "";
    withCredentials = false;
    timeout = 0;
    status = 0;
    statusText = "";
    response: unknown = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    upload: { onprogress?: (e: any) => void } = {};
    onprogress: ((e: any) => void) | null = null;

    #method = "GET";
    #url = "";
    #headers: Record<string, string> = {};
    #rawHeaders = "";
    #abort = new AbortController();

    open(method: string, url: string) {
      this.#method = method;
      this.#url = url;
    }

    setRequestHeader(key: string, value: string) {
      this.#headers[key] = value;
    }

    getAllResponseHeaders() {
      return this.#rawHeaders;
    }

    abort() {
      this.#abort.abort();
    }

    send(body?: unknown) {
      const host = new URL(this.#url).host;
      const storedCookie = cookieJar.get(host);
      if (storedCookie) {
        this.#headers.Cookie = storedCookie;
      }

      void fetch(this.#url, {
        method: this.#method,
        headers: this.#headers,
        body: body == null ? undefined : (body as BodyInit),
        signal: this.#abort.signal,
      })
        .then(async (res) => {
          this.status = res.status;
          this.statusText = res.statusText;
          const setCookies =
            typeof (res.headers as any).getSetCookie === "function"
              ? ((res.headers as any).getSetCookie() as string[])
              : [];
          if (setCookies.length > 0) {
            cookieJar.set(
              host,
              setCookies.map((c) => c.split(";")[0]).join("; "),
            );
          } else {
            const sc = res.headers.get("set-cookie");
            if (sc) cookieJar.set(host, sc.split(";")[0]);
          }

          const lines: string[] = [];
          res.headers.forEach((v, k) => {
            lines.push(`${k}: ${v}`);
          });
          this.#rawHeaders = lines.join("\r\n");

          const buf = await res.arrayBuffer();
          if (this.responseType === "arraybuffer") {
            this.response = buf;
          } else {
            this.response = new TextDecoder().decode(buf);
          }
          this.onload?.();
        })
        .catch(() => {
          this.onerror?.();
        });
    }
  }

  (globalThis as any).XMLHttpRequest = NodeXhrShim;
  return () => {
    if (prevXhr === undefined) {
      delete (globalThis as any).XMLHttpRequest;
    } else {
      (globalThis as any).XMLHttpRequest = prevXhr;
    }
  };
}

function createBridgeClient(config: XansqlConfig): Xansql {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {};
  try {
    return new Xansql(config);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = prevWindow;
    }
  }
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 3000,
  stepMs = 15,
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting after ${timeoutMs}ms`);
    }
    await delay(stepMs);
  }
}

function startBridgeHttpServer(db: Xansql) {
  const server = http.createServer(async (req, res) => {
    const abort = new AbortController();
    res.on("close", () => abort.abort());

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const host = req.headers.host ?? "127.0.0.1";
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else {
        headers.set(k, v);
      }
    }

    const request = new Request(`http://${host}${req.url ?? "/"}`, {
      method: req.method,
      headers,
      body:
        req.method === "GET" || req.method === "HEAD"
          ? undefined
          : (body as unknown as BodyInit),
      signal: abort.signal,
    });

    const response = await db.serve(request);
    if (!response) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") {
        const existing = res.getHeader("Set-Cookie");
        const list = Array.isArray(existing)
          ? [...existing.map(String), value]
          : existing
            ? [String(existing), value]
            : [value];
        res.setHeader("Set-Cookie", list);
      } else {
        res.setHeader(key, value);
      }
    });

    if (!response.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(response.body as any);
    nodeStream.on("error", () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  });

  return server;
}

async function listenHttp(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  return (server.address() as AddressInfo).port;
}

describe("Realtime Buckets, SSE & WebSocket", () => {
  it("supports query buckets, shared deduplication, relations, transforms, and AbortSignal cleanup", async () => {
    class AuthorSchema extends Model {
      table = "rt_authors";
      schema = {
        id: XQL.id(),
        name: XQL.string(),
        posts: XQL.many(PostSchema, "author"),
      };
    }

    class PostSchema extends Model {
      table = "rt_posts";
      schema = {
        id: XQL.id(),
        title: XQL.string(),
        role: XQL.string().default("viewer"),
        secret: XQL.string().transform(() => undefined),
        author: XQL.one(AuthorSchema),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      realtime: { debounceMs: 5 },
    });
    const authors = db.model(AuthorSchema);
    const posts = db.model(PostSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }

    const [alice] = await authors.create({ data: { name: "Alice" } });

    const adminUpdatesA: any[][] = [];
    const adminUpdatesB: any[][] = [];
    const viewerUpdates: any[][] = [];
    const ctrlA = new AbortController();
    const ctrlB = new AbortController();
    const ctrlV = new AbortController();

    // Two clients run identical { where: { role: "admin" } } -> share 1 canonical bucket!
    const initialA = await posts.find({
      where: { role: "admin" },
      select: { id: true, title: true, secret: true, author: { name: true } },
      realtime: {
        bucket: "posts-admin",
        signal: ctrlA.signal,
        onUpdate: (rows) => adminUpdatesA.push(rows),
      },
    });
    const initialB = await posts.find({
      where: { role: "admin" },
      select: { id: true, title: true, secret: true, author: { name: true } },
      realtime: {
        bucket: "posts-admin",
        signal: ctrlB.signal,
        onUpdate: (rows) => adminUpdatesB.push(rows),
      },
    });
    // Third client queries { where: { role: "viewer" } } -> separate bucket!
    await posts.find({
      where: { role: "viewer" },
      select: { id: true, title: true },
      realtime: {
        bucket: "posts-viewer",
        signal: ctrlV.signal,
        onUpdate: (rows) => viewerUpdates.push(rows),
      },
    });

    assert.equal(initialA.length, 0);
    assert.equal(initialB.length, 0);

    // Creating an admin post updates admin buckets cleanly without exposing transformed `secret`
    await posts.create({
      data: {
        title: "Admin Notice",
        role: "admin",
        secret: "top-secret",
        author: alice.id,
      },
    });

    await waitFor(
      () => adminUpdatesA.length === 1 && adminUpdatesB.length === 1,
    );
    assert.equal(adminUpdatesA[0].length, 1);
    assert.equal(adminUpdatesA[0][0].title, "Admin Notice");
    assert.equal("secret" in adminUpdatesA[0][0], false);
    assert.deepEqual(adminUpdatesA[0][0].author, { name: "Alice" });
    assert.equal(adminUpdatesB[0].length, 1);
    assert.equal(viewerUpdates.length, 1); // same table "rt_posts", returns [] for viewer

    // Updating related author refreshes the post bucket (relation dependency!)
    await authors.update({
      where: { id: alice.id },
      data: { name: "Alice Updated" },
    });
    await waitFor(() => adminUpdatesA.length === 2);
    assert.deepEqual(adminUpdatesA[1][0].author, { name: "Alice Updated" });

    // Unsubscribing ctrlA stops A while B still receives updates
    ctrlA.abort();
    await posts.update({
      where: { title: "Admin Notice" },
      data: { title: "Edited Notice" },
    });
    await waitFor(() => adminUpdatesB.length === 3);
    assert.equal(adminUpdatesA.length, 2);
    assert.equal(adminUpdatesB[2][0].title, "Edited Notice");

    // Manual emitRealtime by custom bucket name works
    await db.emitRealtime("posts-admin");
    await waitFor(() => adminUpdatesB.length === 4);

    ctrlB.abort();
    ctrlV.abort();
    await db.close();
  });

  it("buffers transaction realtime updates until COMMIT and discards on ROLLBACK", async () => {
    class TaskSchema extends Model {
      table = "rt_tasks";
      schema = {
        id: XQL.id(),
        title: XQL.string(),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      realtime: { debounceMs: 0 },
    });
    const tasks = db.model(TaskSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }

    const snapshots: any[][] = [];
    const ctrl = new AbortController();
    const initial = await tasks.find({
      order: { id: "asc" },
      realtime: {
        signal: ctrl.signal,
        onUpdate: (rows) => snapshots.push(rows),
      },
    });
    assert.equal(initial.length, 0);

    // Rolled back transaction must NOT emit realtime updates
    await assert.rejects(
      db.transaction(async () => {
        await tasks.create({ data: { title: "Rolled Back" } });
        throw new Error("abort tx");
      }),
      /abort tx/,
    );
    await delay(30);
    assert.equal(snapshots.length, 0);

    // Committed transaction emits ONCE with all committed writes
    await db.transaction(async () => {
      await tasks.create({ data: { title: "Task 1" } });
      assert.equal(snapshots.length, 0); // not yet committed
      await tasks.create({ data: { title: "Task 2" } });
    });

    await waitFor(() => snapshots.length === 1);
    assert.deepEqual(
      snapshots[0].map((r) => r.title),
      ["Task 1", "Task 2"],
    );

    ctrl.abort();
    await db.close();
  });

  it("pushes User A mutations to User B state over default SSE (realtime: true) and enforces bridge.authorized", async () => {
    class FeedSchema extends Model {
      table = "sse_feeds";
      schema = {
        id: XQL.id(),
        title: XQL.string(),
        role: XQL.string(),
        createdAt: XQL.date(),
      };
    }

    let allowSubscribe = true;
    const authEvents: Array<{ model: string; action: string }> = [];

    const serverDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      realtime: true, // Default SSE!
      bridge: {
        basepath: "/xansql",
        authorized: async (_ctx, meta) => {
          if (meta) {
            authEvents.push({ model: meta.model, action: meta.action });
          }
          if (meta?.action === "subscribe") return allowSubscribe;
          return true;
        },
      },
    });
    const serverFeeds = serverDb.model(FeedSchema);
    for (const sql of generatePushSql(serverDb.models, "sqlite")) {
      await serverDb.query(sql);
    }

    const httpServer = startBridgeHttpServer(serverDb);
    const port = await listenHttp(httpServer);
    const baseUrlA = `http://localhost:${port}/xansql`;
    const baseUrlB = `http://127.0.0.1:${port}/xansql`;

    const restoreXhr = installNodeXhrShim();
    let clientA: Xansql | null = null;
    let clientB: Xansql | null = null;
    try {
      clientA = createBridgeClient({
        bridge: { basepath: baseUrlA, engine: "sqlite" },
        realtime: true,
      });
      clientB = createBridgeClient({
        bridge: { basepath: baseUrlB, engine: "sqlite" },
        realtime: true,
      });

      const FeedA = clientA.model(FeedSchema);
      const FeedB = clientB.model(FeedSchema);

      // User B loads admin posts over HTTP bridge + opens default SSE stream
      const bCtrl = new AbortController();
      const bStates: any[][] = [];
      const initialB = await FeedB.find({
        where: { role: "admin" },
        realtime: {
          bucket: "admin-feed",
          signal: bCtrl.signal,
          onUpdate: (rows) => bStates.push(rows),
        },
      });
      assert.equal(initialB.length, 0);
      assert.ok(
        authEvents.some(
          (e) => e.model === "sse_feeds" && e.action === "subscribe",
        ),
      );

      // Give SSE GET handshake a brief moment to settle
      await delay(50);

      // User A creates a post over HTTP bridge -> User B updates automatically over SSE!
      const when = new Date("2026-01-01T00:00:00.000Z");
      await FeedA.create({
        data: { title: "Hello SSE", role: "admin", createdAt: when },
      });

      await waitFor(() => bStates.length === 1);
      assert.equal(bStates[0].length, 1);
      assert.equal(bStates[0][0].title, "Hello SSE");
      assert.ok(bStates[0][0].createdAt instanceof Date);

      // User A updates the post -> User B receives updated row over SSE
      await FeedA.update({
        where: { role: "admin" },
        data: { title: "Updated via A" },
      });

      await waitFor(() => bStates.length === 2);
      assert.equal(bStates[1][0].title, "Updated via A");

      // Deny subscribe when bridge.authorized rejects
      allowSubscribe = false;
      await assert.rejects(
        FeedB.find({
          where: { role: "viewer" },
          realtime: {
            onUpdate: () => {},
          },
        }),
        /403|Forbidden/i,
      );

      bCtrl.abort();
      // Give unsubscribe RPC/abort a moment to close cleanly before server shutdown
      await delay(30);
    } finally {
      await clientA?.close();
      await clientB?.close();
      restoreXhr();
      await serverDb.close();
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it("pushes User A mutations to User B state over WebSocket when transport: 'ws' is configured", async () => {
    class MsgSchema extends Model {
      table = "ws_msgs";
      schema = {
        id: XQL.id(),
        room: XQL.string(),
        text: XQL.string(),
      };
    }

    const serverDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      realtime: { transport: "ws", debounceMs: 5 },
      bridge: { basepath: "/xansql" },
    });
    const serverMsgs = serverDb.model(MsgSchema);
    for (const sql of generatePushSql(serverDb.models, "sqlite")) {
      await serverDb.query(sql);
    }

    const httpServer = startBridgeHttpServer(serverDb);
    await serverDb.attachWebSocket(httpServer, { path: "/xansql/realtime" });
    const port = await listenHttp(httpServer);
    const baseUrlA = `http://localhost:${port}/xansql`;
    const baseUrlB = `http://127.0.0.1:${port}/xansql`;

    const restoreXhr = installNodeXhrShim();
    let clientA: Xansql | null = null;
    let clientB: Xansql | null = null;
    try {
      clientA = createBridgeClient({
        bridge: { basepath: baseUrlA, engine: "sqlite" },
        realtime: { transport: "ws" },
      });
      clientB = createBridgeClient({
        bridge: { basepath: baseUrlB, engine: "sqlite" },
        realtime: { transport: "ws" },
      });

      const MsgA = clientA.model(MsgSchema);
      const MsgB = clientB.model(MsgSchema);

      const bCtrl = new AbortController();
      const roomUpdates: any[][] = [];
      await MsgB.find({
        where: { room: "general" },
        realtime: {
          bucket: "room:general",
          signal: bCtrl.signal,
          onUpdate: (rows) => roomUpdates.push(rows),
        },
      });

      await MsgA.create({
        data: { room: "general", text: "Hello WebSocket!" },
      });

      await waitFor(() => roomUpdates.length === 1);
      assert.equal(roomUpdates[0].length, 1);
      assert.equal(roomUpdates[0][0].text, "Hello WebSocket!");

      bCtrl.abort();
      await delay(30);
    } finally {
      await clientA?.close();
      await clientB?.close();
      restoreXhr();
      await serverDb.close();
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it("supports external pub/sub adapters for cross-instance realtime updates and shard isolation", async () => {
    class ShardItemSchema extends Model {
      table = "shard_items";
      schema = {
        id: XQL.id(),
        title: XQL.string(),
      };
    }

    const bus = new Map<string, Set<(payload: string) => void>>();
    const createMemoryPubSub = (): XansqlRealtimeAdapter => ({
      publish(channel, payload) {
        for (const handler of bus.get(channel) ?? []) {
          handler(payload);
        }
      },
      subscribe(channel, handler) {
        let handlers = bus.get(channel);
        if (!handlers) {
          handlers = new Set();
          bus.set(channel, handlers);
        }
        handlers.add(handler);
        return () => {
          handlers?.delete(handler);
        };
      },
    });

    const sharedUs = SqliteDialect(":memory:");
    const sharedEu = SqliteDialect(":memory:");

    const server1 = new Xansql({
      realtime: { adapter: createMemoryPubSub(), debounceMs: 5 },
      shards: { nodes: { us: sharedUs, eu: sharedEu } },
    });
    const server2 = new Xansql({
      realtime: { adapter: createMemoryPubSub(), debounceMs: 5 },
      shards: { nodes: { us: sharedUs, eu: sharedEu } },
    });

    const items1 = server1.model(ShardItemSchema);
    const items2 = server2.model(ShardItemSchema);

    for (const sql of generatePushSql(server1.models, "sqlite")) {
      await server1.query(sql, { shard: "us" });
      await server1.query(sql, { shard: "eu" });
    }

    const usOnServer2: any[][] = [];
    const euOnServer2: any[][] = [];
    const ctrlUs = new AbortController();
    const ctrlEu = new AbortController();

    await items2.find({
      shard: "us",
      realtime: {
        signal: ctrlUs.signal,
        onUpdate: (rows) => usOnServer2.push(rows),
      },
    });
    await items2.find({
      shard: "eu",
      realtime: {
        signal: ctrlEu.signal,
        onUpdate: (rows) => euOnServer2.push(rows),
      },
    });

    // Write on server1 shard "us" propagates via pub/sub adapter to server2 shard "us" only!
    await items1.create({
      shard: "us",
      data: { title: "Cross-server US" },
    });

    await waitFor(() => usOnServer2.length === 1);
    assert.equal(usOnServer2[0][0].title, "Cross-server US");
    assert.equal(euOnServer2.length, 0);

    ctrlUs.abort();
    ctrlEu.abort();
    await server1.close();
    await server2.close();
  });
});
