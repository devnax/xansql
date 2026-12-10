# Realtime Updates (Query Buckets, SSE & WebSockets)

Xansql's realtime engine turns `find`, `findOne`, `findById`, and `paginate` calls into live **query buckets** that refresh automatically whenever relevant tables commit writes — across **SSE (default)** or **WebSockets (`ws`)**.

---

## Transport Options

| Mode | Config | Server Endpoint | Best For |
|---|---|---|---|
| **SSE (default)** | `realtime: true` | Built into `db.serve(request)` (`GET <basepath>/realtime`) | Next.js App Router, Express, serverless/Fetch handlers, zero extra ports |
| **WebSocket** | `realtime: { transport: "ws" }` | `db.attachWebSocket(httpServer)` or standalone `port` | Custom Node servers wanting `ws://` / `wss://` sockets |

> **Client query code stays identical** regardless of whether SSE or WebSocket is used underneath.

---

## Configuration

### 1. Default SSE (`realtime: true`)

```ts
// Server (Next.js App Router / HTTP Fetch)
export const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  realtime: true,
  bridge: {
    basepath: "/api/xansql",
    authorized: async (ctx, meta) => {
      // Runs on RPC actions AND realtime "subscribe" / "unsubscribe"
      return Boolean(ctx.headers.get("authorization"));
    },
  },
});

// Route handler
export async function GET(req: Request) {
  return db.serve(req); // GET /api/xansql/realtime (SSE stream)
}
export async function POST(req: Request) {
  return db.serve(req); // POST /api/xansql/rpc
}
```

### 2. WebSocket (`transport: "ws"`)

Requires the `ws` npm package (`npm install ws`) on the server:

```ts
import http from "node:http";

const server = http.createServer(app);
const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  realtime: { transport: "ws" },
  bridge: { basepath: "/xansql" },
});

// Attach onto existing Node http.Server / WebSocketServer:
await db.attachWebSocket(server, { path: "/xansql/realtime" });

// OR start an isolated WebSocket server port automatically:
const standaloneWsDb = new Xansql({
  dialect,
  realtime: { transport: "ws", port: 4001, path: "/realtime" },
  bridge: { basepath: "/xansql" },
});
```

Client config:
```ts
const clientDb = new Xansql({
  bridge: { basepath: "/api/xansql" },
  realtime: true, // SSE (or { transport: "ws" } / { transport: "ws", url: "ws://localhost:4001/realtime" })
});
```

### `XansqlRealtimeConfig` Reference

| Field | Type | Default | Description |
|---|---|---|---|
| `transport` | `"sse" \| "ws"` | `"sse"` (or `"ws"` if `port` set) | Transport protocol |
| `path` | `string` | `"/realtime"` | Subpath under `bridge.basepath` / WS path |
| `port` | `number` | `undefined` | Optional standalone WS port on server |
| `url` | `string` | Auto-derived | Client WebSocket URL override |
| `debounceMs` | `number` | `10` | Coalesce rapid write bursts per bucket (ms) |
| `adapter` | `XansqlRealtimeAdapter` | Built-in memory | Pub/sub adapter for multi-server deployments |

---

## Using `realtime` in Queries

```ts
const controller = new AbortController();

const posts = await PostModel.find({
  where: { role: "admin" },
  select: { id: true, title: true, author: { name: true } },
  realtime: {
    bucket: "admin-posts", // optional explicit tag
    signal: controller.signal,
    onUpdate: (nextPosts, event) => {
      // Called whenever `posts` or `users` (author) commits a write!
      setPosts(nextPosts);
      console.log(event.action, event.tables, event.bucket);
    },
    onError: (err) => console.error(err),
  },
});

// Cleanup when component unmounts / subscription ends:
controller.abort();
```

Works identically on `find`, `findOne`, `findById`, and `paginate`.

---

## How Query Buckets Work

1. **Deduplication & isolation:** Queries are grouped into canonical buckets keyed by `shard + table + action + args`. If 100 users run `PostModel.find({ where: { role: "admin" } })`, they share 1 bucket (re-queried once per write and pushed to all 100 sockets), while `{ where: { role: "viewer" } }` uses a separate bucket.
2. **Relation dependency tracking:** A bucket tracks its main table plus every related table referenced in `select`, `where`, and `order`.
3. **Transaction-safe:** Writes inside `db.transaction()` are buffered and emitted **only after `COMMIT`** (discarded on `ROLLBACK`).
4. **Transforms & Auth respected:** Refreshed rows run `.transform()` (omitting keys that return `undefined`) and `afterFind` hooks. Remote streams require a valid `streamToken` issued after `bridge.authorized(ctx, { model, action: "subscribe", args })` passes.
5. **Cleanup & Reconnect:** Closing via `signal.abort()`, closing a socket/stream, or calling `db.unsubscribeRealtime(bucketOrAll?)` removes listeners automatically.

---

## Manual Emit & Multi-Server Pub/Sub (`adapter`)

```ts
// Manually refresh all subscribers in a bucket or table
await db.emitRealtime("admin-posts");
await db.emitRealtime("admin-posts", "us"); // scoped to shard

// Unsubscribe specific bucket/table or everything
db.unsubscribeRealtime("admin-posts");
```

Multi-server Redis Pub/Sub example:

```ts
const db = new Xansql({
  dialect,
  realtime: {
    adapter: {
      publish: (channel, payload) => redisPub.publish(channel, payload).then(() => {}),
      subscribe: async (channel, handler) => {
        await redisSub.subscribe(channel);
        const listener = (ch: string, msg: string) => {
          if (ch === channel) handler(msg);
        };
        redisSub.on("message", listener);
        return () => {
          redisSub.off("message", listener);
          return redisSub.unsubscribe(channel).then(() => {});
        };
      },
    },
  },
});
```
