# xansql

Type-safe, multi-dialect SQL ORM for Node.js and TypeScript with schema-driven migrations, composable relations, parameterized queries, `AsyncLocalStorage` transactions, built-in query caching, structured `XansqlError` handling, encrypted browser RPC bridge, and CLI.

---

## Features

- **Multi-dialect:** SQLite (`better-sqlite3`), MySQL (`mysql2/promise`), and PostgreSQL (`pg`) via `xansql/dialect/*`.
- **Type-safe schemas & inference:** Define models by extending `Model` with `XQL` field builders and validators.
- **Parameterized SQL:** All query values in `WhereBuilder`, `CreateExecutor`, `UpdateExecutor`, `DeleteExecutor`, `FindExecutor`, and `AggregateExecutor` use bound parameters (`?` / `$N`) with `LIKE` wildcard escaping.
- **Lifecycle & SQL hooks:** Global `config.hooks` and `Model` methods (`beforeFind`/`afterFind`, `beforeAggregate`/`afterAggregate`, `beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, `beforeDelete`/`afterDelete`) plus low-level SQL hooks (`beforeQuery`, `afterQuery`, `onError`, `onReplicaSyncError`).
- **Relations:** Declarative `XQL.one(...)` and `XQL.many(...)` with nested `select`, `where` (`EXISTS` subqueries), `order`, `limit`, and referential actions (`CASCADE`, `SET NULL`, `RESTRICT`, `NO ACTION`).
- **Connection-pinned transactions:** `db.transaction()` isolates concurrent async flows via `AsyncLocalStorage`, pins a dedicated pool connection on MySQL/PostgreSQL (or serializes on SQLite), and supports nested `SAVEPOINT`s.
- **Query caching:** Built-in in-memory LRU/TTL cache or `MemoryCacheAdapter`, `FileCacheAdapter`, and `RedisCacheAdapter` (`xansql/cache/*`) with per-query `{ cache }` options and transaction-safe, relation-aware write invalidation.
- **Dynamic sharding:** Route queries, mutations, transactions, and cache dynamically across keyed/hashed/resolved shard `Dialect`s via `{ shard }` or `AsyncLocalStorage`-isolated `db.withShard(key, fn)`.
- **Unified error handling (`XansqlError`):** Consistent field validation and database errors carrying `code`, `model`, `table`, `field`, `action`, and `dbCode` on both server and browser bridge.
- **Encrypted browser bridge:** Optional `httpseal` RPC bridge (`db.serve()`) executing allowlisted `Model` actions on the server (no raw SQL accepted from browsers) plus chunked file uploads (`XQL.file`, `XQL.photo`).
- **Realtime updates (SSE & WebSocket):** Query buckets for `find`/`findOne`/`findById`/`paginate` using default **SSE** over `db.serve()` (`realtime: true`) or optional **WebSockets** (`transport: "ws"` / `db.attachWebSocket`), with transaction buffering and pub/sub adapter support.
- **Schema transforms & idle timeout:** Output transformations via `XQLField.transform()` and per-dialect `idleTimeout` auto-close with transparent reconnect.
- **CLI & Migrations:** Interactive `xansql init`, `status`, `push`, `migrate` (diffing, `--name`, `--status`, `--rollback`, `--force`), `seed`, `make:model`, `list`, `query`, `replica:sync`, and `cache:purge` (with `--shard` support).

---

## Documentation

Full feature guides and full-stack examples live in [`docs/`](./docs/README.md):

- [Configuration & Dialects](./docs/config.md)
- [Models & `XQL` Fields](./docs/models-and-fields.md)
- [Relations](./docs/relations.md)
- [Queries, Mutations & Aggregations](./docs/queries.md)
- [Schema Transforms (`.transform()`)](./docs/transforms.md)
- [Transactions](./docs/transactions.md)
- [Query Caching](./docs/cache.md)
- [Dynamic Sharding](./docs/sharding.md)
- [Read Replicas](./docs/replicas.md)
- [Lifecycle Hooks](./docs/hooks.md)
- [Realtime Updates (SSE & WebSocket)](./docs/realtime.md)
- [Encrypted Browser Bridge & Files](./docs/bridge-and-files.md)
- [Error Handling (`XansqlError`)](./docs/errors.md)
- [CLI & Migrations](./docs/cli.md)
- [Full-Stack Examples & Recipes](./docs/examples.md)

---

## Installation

```bash
npm install xansql
# Install the database driver(s) you use:
npm install better-sqlite3
# or
npm install mysql2
# or
npm install pg
```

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
  data: { name: "Alice", email: "alice@example.com", role: "admin" },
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

// SQLite
SqliteDialect("./main.sqlite");

// MySQL
MysqlDialect({ host: "localhost", user: "root", password: "", database: "app" });

// PostgreSQL
PostgresDialect({ connectionString: process.env.DATABASE_URL });
```

---

## Configuration (`XansqlConfig`)

```ts
const db = new Xansql({
  dialect: SqliteDialect("./main.sqlite"),
  replicas: {                  // optional read replicas (same engine as dialect)
    read: [SqliteDialect("./replica.sqlite")],
    strategy: "round-robin",   // "round-robin" (default) | "random"
    fallbackToPrimary: true,   // fallback to primary on replica error (default: true)
    sync: false,               // set true to replay committed writes to replicas in order
    syncRetries: 2,            // retries per replica write sync failure before quarantining (default: 2)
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
    // Low-level SQL hooks
    beforeQuery: async (sql, params) => {},
    afterQuery: async (sql, result, params) => result,
    onError: async (error, sql, params) => {},
    onReplicaSyncError: async ({ error, sql, params, replicaIndex }) => {},
    // Model lifecycle hooks (also definable as methods on Model subclasses)
    beforeFind: (args, ctx) => {},
    afterFind: (results, args, ctx) => results,
    beforeCreate: (args, ctx) => {},
    afterCreate: (results, args, ctx) => results,
    // Also: beforeAggregate/afterAggregate, beforeUpdate/afterUpdate, beforeDelete/afterDelete
  },
  cache: {                     // optional (omitted = cache disabled, object = cache enabled)
    ttl: 60_000,               // default TTL in ms (default: 60000)
    maxEntries: 500,           // built-in memory LRU capacity (default: 500)
    // adapter: customAdapter, // optional external store (e.g. Redis)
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

---

## Defining Models & `XQL` Fields

Every `XQL` field supports `.nullable()`, `.default(val | fn)`, `.unique()`, `.index()`, and `.transform((value, row) => nextValue)`.

- **Core types:** `XQL.id()`, `XQL.string(maxLen?)`, `XQL.number()` (`.int()`, `.float()`, `.decimal(p, s)`, `.min()`, `.max()`, `.positive()`), `XQL.boolean()`, `XQL.date()` (`.now()`, `.onUpdate()`, `.min()`, `.max()`), `XQL.enum(values)`, `XQL.json<T>()`, `XQL.binary()` (`.maxSize(bytes)`), `XQL.file(maxBytes?)` (`.maxSize(bytes)`, `.mime(types)`).
- **Structured JSON types:** `XQL.object(shape)`, `XQL.record(key?, value)`, `XQL.union(types)`, `XQL.tuple(items)`, `XQL.array(item)` (`.min()`, `.max()`, `.length()`).
- **Presets:** `XQL.uuid()`, `XQL.email()`, `XQL.url()`, `XQL.slug()`, `XQL.name()`, `XQL.username()`, `XQL.password(strong?)`, `XQL.phone()`, `XQL.ip()`, `XQL.photo(maxBytes?)`, `XQL.title()`, `XQL.description()`, `XQL.token(length?)`, `XQL.amount()`, `XQL.gender()`, `XQL.status(values)`, `XQL.role(values)`, `XQL.metadata()`, `XQL.key()`, `XQL.value()`, `XQL.createdAt()`, `XQL.updatedAt()`.

### Schema-Level Result Transforms (`.transform()`)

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
  select: { id: true, title: true, author: { name: true, avatar: true } },
});

// Opt out per query to get raw parsed DB values:
const rawUser = await UserModel.findById(1, { transform: false });
```

- Returning `undefined` removes the key from the returned object.
- Composite fields (`XQL.object`, `XQL.array`, `XQL.record`, `XQL.tuple`) transform nested field schemas recursively before running any outer `.transform()`.
- Multiple `.transform(...)` calls chain sequentially, and TypeScript infers the final transformed output types on `FindResult`.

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

// Update (supports nested many-relations)
await UserModel.update({
  where: { id: 1 },
  data: { name: "Alice Updated" },
});

// Delete (runs configured CASCADE / SET NULL actions)
await UserModel.delete({ where: { id: 1 } });
```

### `aggregate` & Helpers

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

---

## Query Caching

Caching is **disabled by default** when `config.cache` is omitted. Pass `cache: { ... }` (even `{}`) in `new Xansql({ ... })` to enable caching with the built-in in-memory LRU/TTL store or a custom adapter.

### Per-Query `cache` Option

Supported on `find`, `findOne`, `findById`, `aggregate`, `paginate`, `exists`, `count`, `min`, `max`, `sum`, and `avg`:

```ts
// 1. Boolean (uses config.cache.ttl or default 60s)
const admins = await UserModel.find({
  where: { role: "admin" },
  cache: true,
});

// 2. Number (TTL in milliseconds)
const total = await PostModel.count({ status: "published" }, { cache: 30_000 });

// 3. Object (custom TTL, key, extra tags, or opt-out)
const user = await UserModel.findById(1, {
  cache: { ttl: 15_000, key: "user:1", tags: ["profile"] },
});

// Bypass cache
const fresh = await UserModel.find({ cache: false });
const fromPrimary = await UserModel.find({ cache: true, primary: true });
```

### Built-in Cache Adapters (`MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`)

`xansql` ships cache adapters as separate subpath exports (`"xansql/cache/*"`, matching `"xansql/dialect/*"`):

```ts
import Xansql from "xansql";
import MemoryCacheAdapter from "xansql/cache/Memory";
import FileCacheAdapter from "xansql/cache/File";
import RedisCacheAdapter from "xansql/cache/Redis";

// 1. In-memory LRU + TTL cache (also used by default when adapter is omitted)
const dbMem = new Xansql({
  dialect,
  cache: { adapter: MemoryCacheAdapter({ maxEntries: 1000, ttl: 60_000 }) },
});

// 2. File-backed disk cache (preserves Date & Uint8Array, safe hashed filenames)
const dbDisk = new Xansql({
  dialect,
  cache: { adapter: FileCacheAdapter({ dir: "./.xansql-cache", ttl: 60_000 }) },
});

// 3. Redis cache (pass an existing ioredis / node-redis client, or connection options)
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

### Auto-Invalidation, Manual Purge & Transaction Safety

- **Relation-aware invalidation:** Cached reads automatically track the model's table plus any related tables referenced in `select`, `where`, or `order`. Calling `create()`, `update()`, or `delete()` on any affected model invalidates matching cache entries automatically.
- **Transaction safety:** Reads inside `db.transaction()` bypass the cache. Write invalidations inside a transaction are buffered until the outer transaction commits (and discarded on rollback).
- **Manual purge:** Use `db.purgeCache(options?)` (returns purged count), `db.clearCache(tagOrKey?)`, or `UserModel.clearCache()`:

```ts
await db.purgeCache();                              // purge everything
await db.purgeCache({ all: true });                 // purge everything
await db.purgeCache({ expiredOnly: true });         // purge expired entries only
await db.purgeCache({ key: "user:1" });             // purge by key (or keys: [...])
await db.purgeCache({ tag: "profile" });            // purge by tag (or tags: [...])
await db.purgeCache({ table: "users" });            // purge by table (or tables: [...])
await db.purgeCache({ model: UserModel });          // purge by Model or Schema class (or models: [...])
await db.purgeCache({ shard: "eu" });               // purge entries for a specific shard
```

---

## Dynamic Sharding (`{ shard }` & `db.withShard`)

Keep models completely normal (`XQL.id()`, relations, nested writes, transactions, caching all work natively per shard) and route dynamically:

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

app.get("/users", async (req, res) => {
  // Automatically uses this request's shard (and isolated cache)
  res.json(await UserModel.find({ cache: true }));
});
```

---

## Lifecycle Hooks (`Model` & `config.hooks`)

Define hooks directly on a `Model` subclass, globally in `config.hooks`, or both. Execution order is `config.hooks.before*` → `model.before*` → query → `model.after*` → `config.hooks.after*`.

Available pairs: `beforeFind`/`afterFind` (covers `find`, `findOne`, `findById`, `paginate`), `beforeAggregate`/`afterAggregate` (covers `aggregate`, `count`, `exists`, `min`, `max`, `sum`, `avg`), `beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, and `beforeDelete`/`afterDelete`:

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
- `beforeFind` / `beforeAggregate` run before cache key lookup, and `afterFind` / `afterAggregate` run before storing into cache.
- Write hooks (`beforeCreate`/`afterCreate`, `beforeUpdate`/`afterUpdate`, `beforeDelete`/`afterDelete`) run inside the write transaction, so throwing inside a hook rolls back automatically.

---

## Error Handling (`XansqlError`)

All `Model` methods throw `XansqlError` (a subclass of `Error`) with structured metadata so `try/catch` works identically on both the server and the encrypted browser bridge:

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
      dbCode: err.dbCode,   // SQL driver error code if thrown by a query
    });
  }
}
```

- **Error codes:** `REQUIRED_FIELD`, `NULL_NOT_ALLOWED`, `INVALID_TYPE`, `INVALID_FORMAT`, `INVALID_RANGE`, `INVALID_VALUE`, `UNKNOWN_COLUMN`, `INVALID_RELATION`, `INVALID_ARGS`, `BRIDGE_ERROR`, `XANSQL_ERROR`.
- **Client/server parity:** In browser bridge mode, `Model.create()` and `Model.update()` validate inputs client-side before uploading files or sending `/rpc`, and any server-side validation or database error thrown during `/rpc` is serialized and re-thrown as a matching `XansqlError` in the browser.

---

## Encrypted Client Bridge (`httpseal`)

Configure `bridge` without passing `dialect` on the browser (`typeof window === "undefined"` guard), and mount `db.serve(request)` on your server before JSON body parsers:

```ts
// Server (Express + xanout/http)
app.use("/xansql", async (req, res, next) => {
  const response = await db.serve(toRequest(req));
  if (response instanceof Response) return toResponse(res, response);
  next();
});
```

Browser `Model` methods send structured `/rpc` calls (never raw SQL) and automatically upload `File` values via `httpseal` before persisting records.

---

## Realtime Updates (SSE & WebSocket)

Enable realtime query buckets by setting `realtime: true` (uses **SSE** inside `db.serve()` by default) or `{ transport: "ws" }` for **WebSockets**:

```ts
// Server & Client both enable realtime
const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  realtime: true, // default SSE over GET <bridge.basepath>/realtime
  // Or WebSocket:
  // realtime: { transport: "ws", port: 4001 }, // or attach to httpServer: await db.attachWebSocket(httpServer)
  bridge: { basepath: "/xansql" },
});
```

### Subscribing via `find()` Buckets

Identical queries automatically share a canonical **query bucket** scoped by shard, model, and query arguments, and refresh only when their table or selected/filtered relations commit a write:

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
- **Auth & Transforms:** Subscriptions go through `bridge.authorized(ctx, { model, action: "subscribe", args })`, and pushed rows run `.transform()` and `afterFind` hooks.
- **Multi-server scaling:** Pass `realtime: { adapter }` (`{ publish, subscribe }`) to broadcast changes across server instances (e.g., via Redis Pub/Sub).

---

## CLI

```bash
npx xansql init [db] [--dialect sqlite|mysql|postgres] [--cache <adapter>] [--realtime <sse|ws>] [--idle-timeout <ms>] [--shards <keys>] [--replicas <count>] [--hooks] [--bridge [basepath]] [--prefix <prefix>] [--model <name>] [-y|--yes]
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

Interactive `xansql init` also prompts via a feature multiselect menu for Browser Bridge & File Uploads, Query Caching (`built-in`, `MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`), Realtime Updates (`SSE` or `WebSocket`), `idleTimeout`, Dynamic Sharding, Read Replicas, Lifecycle Hooks, and Debug logging.

Global options: `--db <name>` and `--dir <path>` (default `./xansql`).

When `replicas.sync` is `true`, writes replay to replicas in commit order and retry up to `syncRetries` times. Replicas that still fail are quarantined (so subsequent reads never see stale rows and fall back to other healthy replicas or primary) and trigger `hooks.onReplicaSyncError`; running `db.syncReplicas()` or `npx xansql replica:sync` resynchronizes them and restores health (`db.getReplicaStatus()`).

---

## License

MIT
