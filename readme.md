# xansql

The full-stack, zero-codegen TypeScript SQL ORM for **SQLite**, **MySQL**, and **PostgreSQL** — featuring declarative relations, schema migrations, query caching, dynamic sharding, read replicas, realtime SSE/WebSocket query buckets, schema transforms, lifecycle hooks, chunked file uploads, and an encrypted browser RPC bridge.

Website & Docs: **https://xansql.devnax.com**

---

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Dialects](#dialects)
- [Configuration (`XansqlConfig`) & `idleTimeout`](#configuration-xansqlconfig--idletimeout)
- [Models & `XQL` Fields](#models--xql-fields)
- [Schema-Level Result Transforms (`.transform()`)](#schema-level-result-transforms-transform)
- [Relations](#relations)
- [Querying, Mutations & Aggregations](#querying-mutations--aggregations)
- [Transactions](#transactions)
- [Query Caching](#query-caching)
- [Dynamic Sharding (`{ shard }` & `db.withShard`)](#dynamic-sharding--shard--dbwithshard)
- [Read Replicas & Synchronization](#read-replicas--synchronization)
- [Lifecycle Hooks (`Model` & `config.hooks`)](#lifecycle-hooks-model--confighooks)
- [Realtime Updates (SSE & WebSocket)](#realtime-updates-sse--websocket)
- [Encrypted Browser Bridge & File Uploads (`httpseal`)](#encrypted-browser-bridge--file-uploads-httpseal)
- [Error Handling (`XansqlError`)](#error-handling-xansqlerror)
- [CLI & Migrations](#cli--migrations)
- [License](#license)

---

## Features

- **Multi-dialect:** SQLite (`better-sqlite3`), MySQL (`mysql2/promise`), and PostgreSQL (`pg`) via `xansql/dialect/*`.
- **Type-safe schemas & inference:** Define models by extending `Model` with `XQL` field builders, structured JSON types (`object`, `record`, `array`, `tuple`, `union`), and semantic presets.
- **Parameterized SQL:** All query values use bound parameters (`?` / `$N`) with automatic `LIKE` wildcard escaping (`%`, `_`).
- **Schema transforms (`.transform()`):** Shape read results across top-level queries, nested relations, and composite fields (or omit sensitive keys via `undefined`), with `{ transform: false }` opt-out.
- **Relations:** Declarative `XQL.one(...)` and `XQL.many(...)` with nested `select`, `where` (`EXISTS`), `order`, `limit`, nested writes, and referential actions (`CASCADE`, `SET NULL`, `RESTRICT`, `NO ACTION`).
- **Connection-pinned transactions:** `db.transaction()` isolates concurrent async flows via `AsyncLocalStorage`, pins connections on MySQL/PostgreSQL, serializes SQLite transactions, and supports nested `SAVEPOINT`s.
- **Query caching:** Disabled by default; pass `cache: { ... }` to enable built-in LRU/TTL memory caching or `MemoryCacheAdapter`, `FileCacheAdapter`, and `RedisCacheAdapter` (`xansql/cache/*`) with relation-aware invalidation and `db.purgeCache()`.
- **Dynamic sharding:** Route queries, mutations, transactions, cache, and realtime dynamically across keyed, hashed, or resolved shard `Dialect`s via `{ shard }` or `db.withShard(key, fn)`.
- **Read replicas:** `round-robin` / `random` load balancing, `fallbackToPrimary`, `{ primary: true }` overrides, committed write sync with retries, quarantine protection, and `db.syncReplicas()`.
- **Lifecycle & SQL hooks:** Per-model and global `config.hooks` (`beforeFind`/`afterFind`, `beforeAggregate`/`afterAggregate`, `beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, `beforeDelete`/`afterDelete`) plus `beforeQuery`, `afterQuery`, `onError`, and `onReplicaSyncError`.
- **Realtime updates (SSE & WebSocket):** Canonical query buckets for `find`, `findOne`, `findById`, and `paginate` using built-in **SSE** (`realtime: true`) via `db.serve()` or optional **WebSockets** (`transport: "ws"` / `db.attachWebSocket`), with transaction buffering and pub/sub adapter support.
- **Auto idle close (`idleTimeout`):** Automatically closes inactive per-dialect/shard pools after a timeout and transparently reconnects on the next query.
- **Unified error handling (`XansqlError`):** Structured validation and SQL errors carrying `code`, `model`, `table`, `field`, `action`, and `dbCode` identically across server and browser bridge.
- **Encrypted browser bridge & files:** Optional `httpseal` RPC bridge (`db.serve()`) executing allowlisted `Model` actions on the server (no raw SQL accepted from browsers) plus chunked uploads (`XQL.file`, `XQL.photo`).
- **CLI & Migrations:** Interactive `xansql init`, `list`, `status`, `make:model`, `push`, `migrate` (diffing, `--name`, `--status`, `--rollback`, `--force`), `seed`, `query`, `replica:sync`, and `cache:purge` (with `--shard` support).

---

## Installation

```bash
npm install xansql

# Install the database driver(s) you use:
npm install better-sqlite3   # SQLite
# or
npm install mysql2           # MySQL
# or
npm install pg               # PostgreSQL

# Optional extras:
npm install ws               # Only if using realtime: { transport: "ws" }
npm install ioredis          # Or "redis" if using RedisCacheAdapter
```

Requires Node.js `>=18.0.0` and ESM / TypeScript 5+.

---

## Quick Start

```ts
import Xansql, { Model, XQL } from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().min(1).max(100),
    email: XQL.email().unique(),
    password: XQL.password(true).transform(() => undefined), // hidden in read outputs
    role: XQL.role(["admin", "editor", "viewer"] as const).default("viewer"),
    active: XQL.boolean().default(true),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}

const db = new Xansql({
  dialect: SqliteDialect("./app.sqlite"),
});

export const UserModel = db.model(UserSchema);

const [user] = await UserModel.create({
  data: {
    name: "Alice",
    email: "alice@example.com",
    password: "Strong!Password1",
    role: "admin",
  },
});

const admins = await UserModel.find({
  where: { role: "admin", active: true },
  select: { id: true, name: true, email: true },
  order: { id: "asc" },
});

await db.close();
```

---

## Dialects

```ts
import SqliteDialect from "xansql/dialect/Sqlite";
import MysqlDialect from "xansql/dialect/Mysql";
import PostgresDialect from "xansql/dialect/Postgres";

// SQLite (disk path or ":memory:")
SqliteDialect("./main.sqlite");

// MySQL (mysql2/promise PoolOptions or URI string)
MysqlDialect({ host: "localhost", user: "root", password: "", database: "app" });

// PostgreSQL (pg PoolConfig or connectionString)
PostgresDialect({ connectionString: process.env.DATABASE_URL });
```

---

## Configuration (`XansqlConfig`) & `idleTimeout`

```ts
import Xansql from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

const db = new Xansql({
  dialect: SqliteDialect("./main.sqlite"),
  replicas: {                  // optional read replicas (same engine as dialect)
    read: [SqliteDialect("./replica.sqlite")],
    strategy: "round-robin",   // "round-robin" (default) | "random"
    fallbackToPrimary: true,   // fallback to primary on replica error (default: true)
    sync: false,               // set true to replay committed writes to replicas in order
    syncRetries: 2,            // retries per replica write sync failure before quarantine (default: 2)
    strictSync: false,         // throw if a replica fails sync after retries (default: false)
  },
  file: "./uploads",           // directory path or httpseal FileHooks
  debug: true,                 // boolean or (log: XansqlQueryLog) => void
  validate: true,              // enable/disable XQL validation on writes (default: true)
  tablePrefix: "app_",         // optional prefix applied to registered model tables
  idleTimeout: 15 * 60_000,    // optional per-dialect auto-close timeout in ms (reconnects on next query)
  migrations: {
    dir: "./migrations",       // custom migration directory
    table: "_xansql_migrations",
  },
  hooks: {
    beforeQuery: async (sql, params) => {},
    afterQuery: async (sql, result, params) => result,
    onError: async (error, sql, params) => {},
    onReplicaSyncError: async ({ error, sql, params, replicaIndex }) => {},
    beforeFind: (args, ctx) => {},
    afterFind: (results, args, ctx) => results,
    beforeCreate: (args, ctx) => {},
    afterCreate: (results, args, ctx) => results,
    // Also: beforeAggregate/afterAggregate, beforeUpdate/afterUpdate, beforeDelete/afterDelete
  },
  cache: {                     // optional (omitted = cache disabled, object = cache enabled)
    ttl: 60_000,               // default TTL in ms (default: 60000)
    maxEntries: 500,           // built-in memory LRU capacity (default: 500)
    // adapter: customAdapter, // optional external store (e.g. FileCacheAdapter, RedisCacheAdapter)
  },
  realtime: true,              // true = SSE inside db.serve() by default; or { transport: "ws", port } / attachWebSocket()
  shards: {                    // optional dynamic shards (map, array, or resolver)
    nodes: {
      us: SqliteDialect("./us.sqlite"),
      eu: SqliteDialect("./eu.sqlite"),
    },
    // strategy: "exact",      // "exact" (default) | "hash"
    // resolve: (key) => SqliteDialect(`./tenants/${key}.sqlite`),
  },
  bridge: {
    basepath: "/xansql",
    engine: "sqlite",
    authorized: async (ctx, meta) => true,
  },
});
```

### About `idleTimeout` & `db.close()`

- `idleTimeout` tracks each primary, shard, and replica dialect independently and closes idle pools/handles automatically after inactivity, transparently reconnecting on the next query.
- `SqliteDialect(":memory:")` is automatically skipped so in-memory databases are never discarded.
- Closing is deferred while queries or `db.transaction()` calls are active, and timers call `.unref()` so short-lived scripts exit cleanly.
- Call `await db.close()` on shutdown to close all dialects, idle timers, realtime servers/streams, and adapters cleanly.

---

## Models & `XQL` Fields

Every `XQL` field supports `.nullable()`, `.default(val | fn)`, `.unique()`, `.index()`, and `.transform((value, row) => nextValue)`.

- **Core types:** `XQL.id()`, `XQL.string(maxLen?)` (`.min()`, `.max()`, `.length()`, `.regex()`), `XQL.number()` (`.int()`, `.float()`, `.decimal(p, s)`, `.min()`, `.max()`, `.positive()`), `XQL.boolean()`, `XQL.date()` (`.now()`, `.onUpdate()`, `.min()`, `.max()`), `XQL.enum(values)`, `XQL.json<T>()`, `XQL.binary()` (`.maxSize(bytes)`), `XQL.file(maxBytes?)` (`.maxSize(bytes)`, `.mime(types)`).
- **Structured JSON types:** `XQL.object(shape)`, `XQL.record(key?, value)`, `XQL.union(types)`, `XQL.tuple(items)`, `XQL.array(item)` (`.min()`, `.max()`, `.length()`).
- **Presets:** `XQL.uuid()`, `XQL.email()`, `XQL.url()`, `XQL.slug()`, `XQL.name()`, `XQL.username()`, `XQL.password(strong?)`, `XQL.phone()`, `XQL.ip()`, `XQL.photo(maxBytes?)`, `XQL.title()`, `XQL.description()`, `XQL.token(length?)`, `XQL.amount()`, `XQL.gender()`, `XQL.status(values)`, `XQL.role(values)`, `XQL.metadata()`, `XQL.key()`, `XQL.value()`, `XQL.createdAt()`, `XQL.updatedAt()`.

---

## Schema-Level Result Transforms (`.transform()`)

Attach `.transform((value, row) => ...)` to any field to shape query output everywhere that field is read (`find`, `findOne`, `findById`, `paginate`, nested relations, and `create`/`update`/`delete` return payloads) while keeping input types (`create`, `update`, `where`, `order`) unchanged:

```ts
class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().transform((v) => v.trim()),
    email: XQL.email(),
    password: XQL.password().transform(() => undefined), // omit from results
    avatar: XQL.photo().transform((key) => `https://cdn.example.com/${key}`),
    createdAt: XQL.createdAt().transform((d) => d.toISOString()),
  };
}

// Nested relations transform automatically too:
const posts = await PostModel.find({
  select: { id: true, title: true, author: { name: true, avatar: true, password: true } },
});

// Opt out per query to get raw parsed DB values:
const rawUser = await UserModel.findById(1, { transform: false });
```

- Returning `undefined` removes the key from the returned object.
- Composite fields (`XQL.object`, `XQL.array`, `XQL.record`, `XQL.tuple`) transform nested field schemas recursively before running any outer `.transform()`.
- Multiple `.transform(...)` calls chain sequentially, and TypeScript infers the final transformed output types on `FindResult`.
- Internal `UpdateExecutor` / `DeleteExecutor` file cleanup lookups always pass `transform: false` so formatting `XQL.photo()` as a URL never breaks deleting the raw storage key.

---

## Relations

```ts
class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
  };
}

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    posts: XQL.many(PostSchema, "author"),
  };
}
```

Supported referential actions on `XQL.one(...)`: `.onDelete("CASCADE" | "SET NULL" | "RESTRICT" | "NO ACTION")` and `.onUpdate(...)`. Self-referential `XQL.one` / `XQL.many` relations are also supported.

---

## Querying, Mutations & Aggregations

### `find`, `findOne`, `findById`, `paginate`

```ts
const posts = await PostModel.find({
  where: {
    OR: [{ status: "published" }, { views: { gte: 100 } }],
    title: { contains: "xansql", mode: "insensitive" },
    author: { role: { in: ["admin", "editor"] } },
  },
  select: {
    id: true,
    title: true,
    author: { id: true, name: true },
  },
  order: { author: { name: "asc" }, views: "desc" },
  limit: { take: 10, skip: 0 },
});

const uniqueByAuthor = await PostModel.find({ distinct: ["author"], order: { id: "desc" } });
const one = await UserModel.findOne({ where: { email: "alice@example.com" } });
const byId = await UserModel.findById(1, { primary: true }); // bypasses read replicas
const page = await UserModel.paginate({ page: 1, perpage: 20 });
```

Supported `where` operators: `is`, `not`, `lt`, `lte`, `gt`, `gte`, `between`, `in`, `notIn`, `contains`, `startsWith`, `endsWith`, `mode` (`"default" | "insensitive"`), plus `AND`, `OR`, `NOT` (and arrays for `OR` branches).

### `create`, `update`, `delete`

```ts
// Nested create
await UserModel.create({
  data: {
    name: "Alice",
    email: "alice@example.com",
    posts: [{ title: "Hello World" }],
  },
});

// Update (supports nested many-relations & auto-updates XQL.updatedAt())
await UserModel.update({
  where: { id: 1 },
  data: { name: "Alice Updated" },
});

// Delete (runs configured CASCADE / SET NULL actions & cleans up uploaded files)
await UserModel.delete({ where: { id: 1 } });
```

### `aggregate`, Helpers & Raw SQL

```ts
const stats = await PostModel.aggregate({
  group: ["status"],
  select: { views: { count: true, sum: true, avg: true, min: true, max: true } },
  order: { status: "asc" },
});

const total = await PostModel.count();
const hasAdmin = await UserModel.exists({ role: "admin" });
const minViews = await PostModel.min("views"); // number | null
const maxViews = await PostModel.max("views"); // number | null
const sumViews = await PostModel.sum("views"); // number | null
const avgViews = await PostModel.avg("views"); // number | null

// Raw parameterized SQL
const raw = await db.query("SELECT id, name FROM users WHERE active = ?", [true], { primary: true });
```

---

## Transactions

```ts
await db.transaction(async () => {
  const [user] = await UserModel.create({
    data: { name: "Bob", email: "bob@example.com" },
  });

  // Nested db.transaction() calls use SQL SAVEPOINTs
  await db.transaction(async () => {
    await PostModel.create({
      data: { title: "First Post", author: user.id },
    });
  });
});
```

Transactions pin dedicated MySQL/PostgreSQL connections via `AsyncLocalStorage`, serialize SQLite execution, always run against primary, and buffer replica sync writes, cache invalidations, and realtime bucket notifications until `COMMIT`.

---

## Query Caching

Caching is **disabled by default** when `config.cache` is omitted. Pass `cache: { ... }` (even `{}`) in `new Xansql({ ... })` to enable caching with the built-in in-memory LRU/TTL store or a custom adapter.

### Per-Query `cache` Option

Supported on `find`, `findOne`, `findById`, `aggregate`, `paginate`, `exists`, `count`, `min`, `max`, `sum`, `avg`, and `db.query()`:

```ts
const admins = await UserModel.find({ where: { role: "admin" }, cache: true });
const total = await PostModel.count({ status: "published" }, { cache: 30_000 });
const user = await UserModel.findById(1, {
  cache: { ttl: 15_000, key: "user:1", tags: ["profile"] },
});
const fresh = await UserModel.find({ cache: false });
const fromPrimary = await UserModel.find({ cache: true, primary: true });
```

### Built-in Cache Adapters (`MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`)

```ts
import Xansql from "xansql";
import MemoryCacheAdapter from "xansql/cache/Memory";
import FileCacheAdapter from "xansql/cache/File";
import RedisCacheAdapter from "xansql/cache/Redis";

const dbMem = new Xansql({
  dialect,
  cache: { adapter: MemoryCacheAdapter({ maxEntries: 1000, ttl: 60_000 }) },
});

const dbDisk = new Xansql({
  dialect,
  cache: { adapter: FileCacheAdapter({ dir: "./.xansql-cache", ttl: 60_000 }) },
});

const dbRedis = new Xansql({
  dialect,
  cache: {
    adapter: RedisCacheAdapter({
      url: process.env.REDIS_URL, // or client: existingRedisClient
      prefix: "xansql:cache:",
      ttl: 60_000,
    }),
  },
});
```

You can also pass any custom `XansqlCacheAdapter` (`{ get, set, delete?, clear? }`).

### Auto-Invalidation & Manual Purge

- **Relation-aware invalidation:** Cached reads track the model's table plus related tables referenced in `select`, `where`, and `order`. Any `create()`, `update()`, or `delete()` invalidates affected entries automatically (buffered until `COMMIT` in transactions).
- **Manual purge:** `db.purgeCache(options?)`, `db.clearCache(tagOrKey?)`, or `UserModel.clearCache()`:

```ts
await db.purgeCache();
await db.purgeCache({ all: true });
await db.purgeCache({ expiredOnly: true });
await db.purgeCache({ key: "user:1" });
await db.purgeCache({ tag: "profile" });
await db.purgeCache({ table: "users" });
await db.purgeCache({ model: UserModel });
await db.purgeCache({ shard: "eu" });
```

---

## Dynamic Sharding (`{ shard }` & `db.withShard`)

Keep models completely normal (`XQL.id()`, relations, nested writes, transactions, caching, and realtime all work per shard) and route dynamically:

```ts
const db = new Xansql({
  dialect: SqliteDialect("./default.sqlite"), // used when no shard is passed or active
  shards: {
    nodes: {
      us: PostgresDialect({ connectionString: process.env.US_DB }),
      eu: PostgresDialect({ connectionString: process.env.EU_DB }),
    },
    // Or hash-routed array: nodes: [d0, d1, d2], strategy: "hash"
    // Or lazy DB-per-tenant: resolve: (tenantId) => SqliteDialect(`./tenants/${tenantId}.sqlite`)
  },
});

// 1. Per-query / mutation / transaction routing
await UserModel.create({
  shard: "eu",
  data: { name: "Alice", email: "alice@eu.dev" },
});
const euUsers = await UserModel.find({ shard: "eu", cache: true });

await db.transaction(
  async () => {
    await UserModel.create({ data: { name: "Bob", email: "bob@eu.dev" } });
  },
  { shard: "eu" },
);

// 2. Request-scoped middleware (AsyncLocalStorage-isolated across concurrent requests)
app.use((req, res, next) => {
  const tenantId = req.headers["x-tenant-id"] as string;
  db.withShard(tenantId, () => next());
});

app.get("/users", async (_req, res) => {
  res.json(await UserModel.find({ cache: true }));
});
```

---

## Read Replicas & Synchronization

- Read-only `SELECT` queries route across `replicas.read` (`round-robin` or `random`), falling back to primary on errors when `fallbackToPrimary: true`.
- Force strongly consistent reads anytime with `{ primary: true }`.
- When `replicas.sync: true`, committed writes replay to replicas in order and retry up to `syncRetries` times. Replicas that still fail are quarantined (preventing stale reads) and trigger `hooks.onReplicaSyncError`.
- Inspect health with `db.getReplicaStatus()` and resynchronize with `await db.syncReplicas()` or `npx xansql replica:sync`.

---

## Lifecycle Hooks (`Model` & `config.hooks`)

Define hooks directly on a `Model` subclass, globally in `config.hooks`, or both. Execution order is `config.hooks.before*` -> `model.before*` -> query -> `model.after*` -> `config.hooks.after*`.

Available pairs: `beforeFind`/`afterFind`, `beforeAggregate`/`afterAggregate`, `beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, and `beforeDelete`/`afterDelete`:

```ts
class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name(),
    slug: XQL.slug(),
    password: XQL.string(),
    deletedAt: XQL.date().nullable(),
  };

  beforeCreate(args: any) {
    const items = Array.isArray(args.data) ? args.data : [args.data];
    for (const item of items) {
      item.slug ??= item.name.toLowerCase().replace(/\s+/g, "-");
    }
  }

  beforeFind(args: any) {
    args.where = args.where
      ? { AND: [args.where, { deletedAt: null }] }
      : { deletedAt: null };
  }

  afterFind(results: any[]) {
    return results.map(({ password, ...rest }) => rest);
  }
}
```

- Hook context `ctx` provides `{ db, model, table, action, shard }`.
- `beforeFind` / `beforeAggregate` run before cache key lookup; `afterFind` / `afterAggregate` run after `.transform()` and before storing into cache.
- Write hooks run inside the mutation transaction, rolling back automatically on error.

---

## Realtime Updates (SSE & WebSocket)

Enable realtime query buckets by setting `realtime: true` (uses **SSE** inside `db.serve()` by default) or `{ transport: "ws" }` for **WebSockets**:

```ts
const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  realtime: true, // Default SSE on GET <bridge.basepath>/realtime
  // Or WebSocket:
  // realtime: { transport: "ws", port: 4001 }, // or attach to httpServer: await db.attachWebSocket(httpServer)
  bridge: { basepath: "/xansql" },
});
```

Identical queries share one canonical **query bucket** scoped by shard, model, and query arguments, refreshing automatically when their table or selected/filtered relations commit a write:

```ts
const controller = new AbortController();

// Works on find, findOne, findById, and paginate:
const posts = await PostModel.find({
  where: { role: "admin" },
  select: { id: true, title: true, author: { name: true } },
  realtime: {
    bucket: "admin-posts", // optional custom bucket tag
    signal: controller.signal,
    onUpdate: (nextPosts, event) => {
      setPosts(nextPosts);
    },
  },
});

// Cleanup on unmount
controller.abort();

// Manual trigger or cleanup:
await db.emitRealtime("admin-posts");
db.unsubscribeRealtime("admin-posts");
```

- **Transaction-safe:** Realtime updates inside `db.transaction()` buffer until `COMMIT` and are discarded on `ROLLBACK`.
- **Auth & Transforms:** Remote subscriptions pass through `bridge.authorized(ctx, { model, action: "subscribe", args })`, and pushed rows apply `.transform()` and `afterFind` hooks.
- **Multi-server scaling:** Pass `realtime: { adapter }` (`{ publish, subscribe }`) to broadcast updates across server instances (e.g., via Redis Pub/Sub).

---

## Encrypted Browser Bridge & File Uploads (`httpseal`)

Guard server-only config with `typeof window === "undefined"` and mount `db.serve(request)` on your server before JSON body parsers:

```ts
// Shared server/client db
export const db = new Xansql({
  ...(typeof window === "undefined"
    ? {
        dialect: SqliteDialect("./app.sqlite"),
        file: "./uploads",
      }
    : {}),
  realtime: true,
  bridge: {
    basepath: "/api/xansql",
    engine: "sqlite",
    authorized: async (ctx, meta) => true,
  },
});

// Next.js App Router: app/api/xansql/[...route]/route.ts
export async function GET(req: Request) { return db.serve(req); }
export async function POST(req: Request) { return db.serve(req); }
export async function DELETE(req: Request) { return db.serve(req); }
```

Browser `Model` methods send encrypted `/rpc` calls via `httpseal` (never raw SQL) and chunk-upload `File` values (`XQL.file`, `XQL.photo`) automatically before persisting records.

---

## Error Handling (`XansqlError`)

All `Model` methods throw `XansqlError` with structured metadata so `try/catch` works identically on server and browser bridge:

```ts
import { XansqlError } from "xansql";

try {
  await UserModel.create({
    data: { name: "User 123", email: "alice@example.com" },
  });
} catch (err) {
  if (err instanceof XansqlError) {
    console.error({
      message: err.message, // 'Field "name" has an invalid name format.'
      code: err.code,       // "INVALID_FORMAT"
      model: err.model,     // "UserSchema"
      table: err.table,     // "users"
      field: err.field,     // "name"
      action: err.action,   // "create"
      dbCode: err.dbCode,   // SQL driver error code if thrown by DB
    });
  }
}
```

Error codes: `REQUIRED_FIELD`, `NULL_NOT_ALLOWED`, `INVALID_TYPE`, `INVALID_FORMAT`, `INVALID_RANGE`, `INVALID_VALUE`, `UNKNOWN_COLUMN`, `INVALID_RELATION`, `INVALID_ARGS`, `QUERY_ERROR`, `BRIDGE_ERROR`, `CONFIG_ERROR`, `REPLICA_ERROR`, `SHARD_ERROR`, `SHARD_NOT_FOUND`, `XANSQL_ERROR`.

---

## CLI & Migrations

```bash
npx xansql init [db] [--dialect sqlite|mysql|postgres] [--cache <adapter>] [--realtime <sse|ws>] [--ws-port <port>] [--idle-timeout <ms>] [--shards <keys>] [--shard-strategy <exact|hash>] [--replicas <count>] [--hooks] [--debug] [--bridge [basepath]] [--uploads <dir>] [--prefix <prefix>] [--model <name>] [-y|--yes]
npx xansql list
npx xansql status [db] [--shard <key>]
npx xansql make:model <Name> [db]
npx xansql push [db] [--shard <key>]
npx xansql migrate [db] [-n <name>] [-s|--status] [-r|--rollback] [-f|--force] [--shard <key>]
npx xansql seed [db] [--shard <key>]
npx xansql query "<sql>" [db] [--shard <key>]
npx xansql replica:sync [db] [-f|--force] [-r|--replica <index>]
npx xansql cache:purge [db] [-a|--all] [-k|--key <key>] [--tag <tag>] [-t|--table <table>] [--shard <key>] [-e|--expired-only]
```

Interactive `xansql init` prompts via a feature checklist for Browser Bridge & File Uploads, Query Caching (`built-in`, `MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`), Realtime Updates (`SSE` or `WebSocket`), `idleTimeout`, Dynamic Sharding, Read Replicas, Lifecycle Hooks, and Debug logging.

Global options: `--db <name>` and `--dir <path>` (default `./xansql`).

---

## License

MIT
