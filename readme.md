# xansql

The full-stack, zero-codegen TypeScript SQL ORM for **SQLite**, **MySQL**, and **PostgreSQL** — featuring declarative relations, schema migrations, query caching, dynamic sharding, read replicas, realtime SSE/WebSocket query buckets, schema transforms, lifecycle hooks, chunked file uploads, and an encrypted browser RPC bridge.

Website & Docs: **https://xansql.devnax.com**

---

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Core](#core)
  - [Dialects](#dialects)
  - [Models & `XQL` Fields](#models--xql-fields)
  - [Schema-Level Result Transforms (`.transform()`)](#schema-level-result-transforms-transform)
  - [Relations](#relations)
  - [Querying, Mutations & Aggregations](#querying-mutations--aggregations)
  - [Error Handling (`XansqlError`)](#error-handling-xansqlerror)
- [Scaling, Performance & Lifecycle](#scaling-performance--lifecycle)
  - [Transactions](#transactions)
  - [Query Caching](#query-caching)
  - [Dynamic Sharding (`{ shard }` & `db.withShard`)](#dynamic-sharding--shard--dbwithshard)
  - [Read Replicas](#read-replicas)
  - [Lifecycle Hooks (`Model` & `config.hooks`)](#lifecycle-hooks-model--confighooks)
  - [Auto Idle Close (`idleTimeout` & `db.close()`)](#auto-idle-close-idletimeout--dbclose)
- [Full-Stack, Realtime & Bridge](#full-stack-realtime--bridge)
  - [Realtime Updates (SSE & WebSocket)](#realtime-updates-sse--websocket)
  - [Encrypted Browser Bridge & File Uploads (`httpseal`)](#encrypted-browser-bridge--file-uploads-httpseal)
- [CLI & Migrations](#cli--migrations)
- [Configuration Reference (`XansqlConfig`)](#configuration-reference-xansqlconfig)
- [License](#license)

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

# Optional packages:
npm install ws               # Only needed for realtime: { transport: "ws" }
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

## Core

### Dialects

Each dialect is exported from its own subpath (`xansql/dialect/*`) so unused database drivers are never imported:

```ts
import SqliteDialect from "xansql/dialect/Sqlite";
import MysqlDialect from "xansql/dialect/Mysql";
import PostgresDialect from "xansql/dialect/Postgres";

// SQLite (disk file or ":memory:")
SqliteDialect("./main.sqlite");

// MySQL (mysql2/promise PoolOptions or URI string)
MysqlDialect({ host: "localhost", user: "root", password: "", database: "app" });

// PostgreSQL (pg PoolConfig or connectionString)
PostgresDialect({ connectionString: process.env.DATABASE_URL });
```

---

### Models & `XQL` Fields

Define tables by extending `Model` (`table` + `schema`) and registering them with `db.model(SchemaClass)`. Every `XQL` field supports common modifiers:

| Modifier | Purpose |
|---|---|
| `.nullable()` | Allows `null` in DB, widens TS type to `T \| null`, and makes the field optional on `create()` |
| `.default(value \| fn)` | Sets a static default or generator function on `create()` when omitted |
| `.unique()` | Emits a SQL `UNIQUE` constraint during migrations/push |
| `.index()` | Emits a database `INDEX` on the column |
| `.transform((val, row) => next)` | Transforms read outputs while keeping write input types raw |
| `.seed(source)` | Faker hint (`"name"`, `"location.city"`, array, or `(faker, i) => val`) used by `xansql seed` |

#### Core & Structured Types

| Field Builder | TS Type | Validators / Options |
|---|---|---|
| `XQL.id()` | `number` | Auto-increment primary key (`SERIAL` / `AUTO_INCREMENT` / `INTEGER PRIMARY KEY AUTOINCREMENT`) |
| `XQL.string(maxLen?)` | `string` | `.min(n)`, `.max(n)`, `.length(n)`, `.regex(pattern, msgOrFn?)` |
| `XQL.number()` | `number` | `.int()`, `.float()`, `.decimal(p, s)`, `.min(v)`, `.max(v)`, `.positive()` |
| `XQL.boolean()` | `boolean` | Native boolean in Postgres/MySQL, `0`/`1` integer in SQLite |
| `XQL.date()` | `Date` | `.now()`, `.onUpdate()`, `.min(date)`, `.max(date)` |
| `XQL.enum(values)` | `T[number]` | Pass an `as const` tuple (e.g. `XQL.enum(["a", "b"] as const)`) |
| `XQL.json<T>()` | `T` | Validates JSON serializability and parses automatically on read |
| `XQL.binary()` | `Uint8Array` | `.maxSize(bytes)` — accepts `Uint8Array` or `Buffer` |
| `XQL.file(maxBytes?)` | `File` | `.maxSize(bytes)`, `.mime(types[])` — uploads via `httpseal` and stores string key |
| `XQL.object(shape)` | `{ ... }` | Fixed JSON object schema; recursively validates and transforms nested fields |
| `XQL.record(key?, value)` | `Record<K, V>` | Typed key-value JSON map |
| `XQL.array(item)` | `T[]` | `.min(len)`, `.max(len)`, `.length(exactLen)` |
| `XQL.tuple(items)` | `[A, B, ...]` | Fixed-length heterogeneous JSON tuple |
| `XQL.union(types)` | `A \| B \| ...` | Matches the first valid member schema |

#### Built-in Presets

| Preset | Underlying Definition |
|---|---|
| `XQL.uuid()` / `XQL.email()` / `XQL.url()` | Validated UUID, email, or HTTP/HTTPS URL string |
| `XQL.slug()` / `XQL.name()` / `XQL.username()` | Lowercase slug, name, or username format validation |
| `XQL.phone()` / `XQL.ip()` | Phone number or IPv4/IPv6 format validation |
| `XQL.password(strong?)` | `XQL.string().min(8).max(128)` (`true` or `.strong()` requires upper, lower, digit, symbol) |
| `XQL.photo(maxBytes = 2MB)` | `XQL.file(maxBytes).mime(["image/jpeg", "image/png", "image/webp", "image/gif"])` |
| `XQL.title()` / `XQL.description()` | `XQL.string().min(1).max(200)` / `XQL.string().max(1000)` |
| `XQL.token(length = 64)` | `XQL.string().length(length).unique().index()` |
| `XQL.amount()` | `XQL.number().decimal(12, 2).positive()` |
| `XQL.gender()` | `XQL.enum(["male", "female", "other"] as const).index()` |
| `XQL.status(values)` / `XQL.role(values)` | `XQL.enum(values).index()` |
| `XQL.metadata()` | `XQL.record(XQL.string(), XQL.union([XQL.string(), XQL.number(), XQL.boolean(), XQL.date()]))` |
| `XQL.key()` / `XQL.value()` | `XQL.string().max(100).index()` / `XQL.string().max(1000)` |
| `XQL.createdAt()` / `XQL.updatedAt()` | `XQL.date().now()` / `XQL.date().now().onUpdate()` |

---

### Schema-Level Result Transforms (`.transform()`)

Attach `.transform((value, row) => ...)` to any field to transform query outputs consistently across `find`, `findOne`, `findById`, `paginate`, nested relations, and `create`/`update`/`delete` return payloads while keeping write input types (`create`, `update`, `where`, `order`) raw:

```ts
class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().transform((v) => v.trim()),
    email: XQL.email(),
    password: XQL.password().transform(() => undefined), // omit key from results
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

- Returning `undefined` deletes the key from the returned object.
- Composite fields (`XQL.object`, `XQL.array`, `XQL.record`, `XQL.tuple`) transform nested field schemas recursively before running any outer `.transform()`.
- Multiple `.transform(...)` calls chain sequentially, and TypeScript infers final output types on `FindResult`.
- Internal `UpdateExecutor` and `DeleteExecutor` file-cleanup lookups always pass `transform: false` so formatting `XQL.photo()` as a URL never breaks deleting raw storage keys.

---

### Relations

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

- `XQL.one(...)` supports `.onDelete("CASCADE" | "SET NULL" | "RESTRICT" | "NO ACTION")` and `.onUpdate(...)`.
- Self-referential `XQL.one` / `XQL.many` relations and nested `select`, `where` (`EXISTS`), `order`, and `limit` are built in.

---

### Querying, Mutations & Aggregations

#### `find`, `findOne`, `findById`, `paginate`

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

// Export (always returns Web Response; auto-downloads in browser unless trigger: false)
const csvResponse = await UserModel.export({
  format: "csv", // "csv" | "tsv" | "json" | "ndjson" | "sql"
  where: { active: true },
  select: { id: true, name: true, email: true },
  headers: { email: "Email Address" },
  batchSize: 500,
  bom: true,
});

const rawExport = await UserModel.export({ format: "csv", trigger: false });
const { data, count, filename, mimeType } = await rawExport.json();
```

Supported `where` operators: `is`, `not`, `lt`, `lte`, `gt`, `gte`, `between`, `in`, `notIn`, `contains`, `startsWith`, `endsWith`, `mode` (`"default" | "insensitive"`), plus `AND`, `OR`, `NOT`.

#### `create`, `update`, `delete`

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

#### `aggregate`, Helpers & Raw Parameterized SQL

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

const raw = await db.query("SELECT id, name FROM users WHERE active = ?", [true], {
  primary: true,
});
```

All values in queries and mutations are SQL-parameterized (`?` / `$N`) with automatic `LIKE` wildcard escaping.

---

### Error Handling (`XansqlError`)

All `Model` methods validate inputs and throw `XansqlError` with structured metadata so `try / catch` works identically on server and browser bridge:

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

## Scaling, Performance & Lifecycle

### Transactions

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

Transactions isolate concurrent async calls via `AsyncLocalStorage`, pin a single pool connection on MySQL/PostgreSQL, serialize SQLite execution, always run against primary, and buffer replica writes, cache invalidations, and realtime notifications until `COMMIT` (discarding them on `ROLLBACK`).

---

### Query Caching

Caching is **disabled by default** when `config.cache` is omitted. Pass `cache: { ... }` (even `{}`) in `new Xansql({ ... })` to enable caching.

```ts
const admins = await UserModel.find({ where: { role: "admin" }, cache: true });
const total = await PostModel.count({ status: "published" }, { cache: 30_000 });
const user = await UserModel.findById(1, {
  cache: { ttl: 15_000, key: "user:1", tags: ["profile"] },
});
const fresh = await UserModel.find({ cache: false });
```

#### Built-in Cache Adapters (`"xansql/cache/*"`)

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

- **Relation-aware invalidation:** Cached reads track the model's table plus related tables referenced in `select`, `where`, and `order`. Any `create()`, `update()`, or `delete()` invalidates affected entries automatically.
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

### Dynamic Sharding (`{ shard }` & `db.withShard`)

Keep models completely normal (`XQL.id()`, relations, nested writes, transactions, caching, and realtime all work per shard) and route dynamically:

```ts
const db = new Xansql({
  dialect: SqliteDialect("./default.sqlite"), // fallback when no shard is passed or active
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

### Read Replicas

```ts
const db = new Xansql({
  dialect: PostgresDialect(process.env.PRIMARY_URL!),
  replicas: {
    read: [PostgresDialect(process.env.REPLICA_1_URL!)],
    strategy: "round-robin", // "round-robin" (default) | "random"
  },
});
// Shorthand: replicas: [replica1, replica2]
```

- Read-only `SELECT` queries automatically route across healthy `replicas.read`, falling back to primary automatically if a replica fails.
- Force strongly consistent reads anytime with `{ primary: true }`.
- Primary writes automatically replay to all healthy replicas in commit order (with built-in retries). Replicas that still fail are quarantined to avoid stale reads and trigger `hooks.onReplicaSyncError`.
- Inspect health with `db.getReplicaStatus()` and resynchronize with `await db.syncReplicas()` or `npx xansql replica:sync`.

---

### Lifecycle Hooks (`Model` & `config.hooks`)

Define hooks directly on a `Model` subclass, globally in `config.hooks`, or both. Execution order is `config.hooks.before*` -> `model.before*` -> query -> `model.after*` -> `config.hooks.after*`.

Available pairs: `beforeFind`/`afterFind`, `beforeAggregate`/`afterAggregate`, `beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, `beforeDelete`/`afterDelete`, plus SQL hooks (`beforeQuery`, `afterQuery`, `onError`, `onReplicaSyncError`):

```ts
class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name(),
    slug: XQL.slug(),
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
}
```

- Hook context `ctx` provides `{ db, model, table, action, shard }`.
- `beforeFind` / `beforeAggregate` run before cache key lookup; `afterFind` / `afterAggregate` run after `.transform()` and before storing into cache.

---

### Auto Idle Close (`idleTimeout` & `db.close()`)

```ts
const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  idleTimeout: 15 * 60_000, // 15 minutes
});
```

- Tracks each primary, shard, and replica dialect independently, closing idle pools/handles after inactivity and transparently reconnecting on the next query.
- `SqliteDialect(":memory:")` is automatically skipped so in-memory databases are never discarded.
- Defers closing while queries or `db.transaction()` blocks are running, and calls `timer.unref()` so short-lived CLI commands exit cleanly.
- Call `await db.close()` during shutdown to close all dialects, timers, and realtime connections cleanly.

---

## Full-Stack, Realtime & Bridge

### Realtime Updates (SSE & WebSocket)

Enable realtime query buckets with `realtime: true` (**SSE** inside `db.serve()` by default) or `{ transport: "ws" }` for **WebSockets**:

```ts
const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  realtime: true, // Default SSE on GET <bridge.basepath>/realtime
  // Or WebSocket:
  // realtime: { transport: "ws", port: 4001 }, // or await db.attachWebSocket(httpServer)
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

### Encrypted Browser Bridge & File Uploads (`httpseal`)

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

Browser `Model` methods send encrypted `/rpc` calls via `httpseal` (never raw SQL) and chunk-upload `File` values (`XQL.file`, `XQL.photo`) automatically before persisting records. Replacing or deleting rows automatically removes orphaned files from storage.

---

## CLI & Migrations

```bash
npx xansql init [db] [--dialect sqlite|mysql|postgres] [--cache <adapter>] [--realtime <sse|ws>] [--ws-port <port>] [--idle-timeout <ms>] [--shards <keys>] [--shard-strategy <exact|hash>] [--replicas <count>] [--hooks] [--debug] [--bridge [basepath]] [--uploads <dir>] [--prefix <prefix>] [--model <name>] [-y|--yes]
npx xansql list
npx xansql status [db] [--shard <key>]
npx xansql make:model <Name> [db]
npx xansql push [db] [--shard <key>]
npx xansql migrate [db] [-n <name>] [-s|--status] [-r|--rollback] [-f|--force] [--shard <key>]
npx xansql seed [db] [-m|--model <name>] [-c|--count <n>] [--seed <n>] [--reset] [--shard <key>]
npx xansql query "<sql>" [db] [--shard <key>]
npx xansql replica:sync [db] [-f|--force] [-r|--replica <index>]
npx xansql cache:purge [db] [-a|--all] [-k|--key <key>] [--tag <tag>] [-t|--table <table>] [--shard <key>] [-e|--expired-only]
npx xql studio [db] [-p|--port <number>] [--shard <key>] [--no-open]
```

Interactive `xansql init` prompts via a feature checklist for Browser Bridge & File Uploads, Query Caching (`built-in`, `MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`), Realtime Updates (`SSE` or `WebSocket`), `idleTimeout`, Dynamic Sharding, Read Replicas, Lifecycle Hooks, and Debug logging.

Global options: `--db <name>` and `--dir <path>` (default `./xansql`). Once `xansql` is installed, the **`xql`** shorthand binary is also available (`npx xql seed`, `npx xql push`, etc.).

---

## Configuration Reference (`XansqlConfig`)

| Option | Type | Default | Description |
|---|---|---|---|
| `dialect` | `Dialect` | `undefined` | Primary / fallback dialect (required on server unless `shards` handles all routing) |
| `shards` | `XansqlShardsConfig` | `undefined` | Dynamic shard nodes / resolver (`{ nodes, strategy, engine, resolve }`) |
| `replicas` | `XansqlReplicaConfig` | `undefined` | Read replicas (`Dialect[] \| { read, strategy }`) with auto write sync |
| `cache` | `XansqlCacheConfig` | `undefined` | Query caching (`{ ttl, maxEntries, adapter }`); disabled when omitted |
| `realtime` | `XansqlRealtimeConfig` | `undefined` | `true` (SSE) or `{ transport, path, port, url, debounceMs, adapter }` |
| `idleTimeout` | `number` | `undefined` | Per-dialect auto-close timeout in ms; reconnects on next query |
| `file` | `string \| FileHooks` | `undefined` | Uploads directory path or `httpseal` `FileHooks` |
| `bridge` | `{ basepath, engine?, authorized? }` | `undefined` | Encrypted `httpseal` browser RPC bridge |
| `hooks` | `XansqlHooks` | `undefined` | Global SQL & model lifecycle hooks |
| `tablePrefix` | `string` | `undefined` | Prefix prepended to all registered model table names |
| `debug` | `boolean \| ((log) => void)` | `false` | Log executed SQL statements, timings, engine, and role |
| `migrations` | `{ dir?: string; table?: string }` | `./migrations`, `_xansql_migrations` | CLI migration folder and tracking table |

---

## License

MIT
