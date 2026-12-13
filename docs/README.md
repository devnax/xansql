# Xansql Documentation

**xansql** is a type-safe, multi-dialect SQL ORM for Node.js and TypeScript with schema-driven migrations, composable relations, `AsyncLocalStorage` transactions, built-in query caching, dynamic sharding, read replicas, lifecycle hooks, schema-level `.transform()`, automatic `idleTimeout`, encrypted browser RPC bridge (`httpseal`), chunked file uploads, and realtime query buckets (**SSE** & **WebSockets**).

---

## Why Xansql?

| Capability | Included in Xansql |
|---|---|
| **Multi-Dialect** | SQLite (`better-sqlite3`), MySQL (`mysql2`), PostgreSQL (`pg`) via `xansql/dialect/*` |
| **Type-Safe Models & Relations** | Declarative `XQL` schemas, nested `select`, `where` (`EXISTS`), `order`, `limit`, `onDelete` / `onUpdate` |
| **Zero-Leak Validation & Errors** | Unified `XansqlError` metadata (`code`, `model`, `table`, `field`, `action`, `dbCode`) across server and browser |
| **Result Transforms** | Schema-level `.transform()` with key omission (`undefined`), relation support, and `{ transform: false }` opt-out |
| **Caching** | Disabled until configured; `MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter` (`xansql/cache/*`), relation-aware invalidation, `db.purgeCache()` |
| **Sharding** | Per-query `{ shard }`, hashed/keyed arrays, dynamic async `resolve()`, and `AsyncLocalStorage` `db.withShard()` |
| **Read Replicas** | Round-robin / random load balancing, `primary: true` overrides, serialized write sync, auto-quarantine, and `db.syncReplicas()` |
| **Realtime Query Buckets** | Built-in **SSE** (`realtime: true`) via `db.serve()` + optional **WebSocket** (`ws`), `AbortSignal` cleanup, transaction buffering, multi-server pub/sub |
| **Browser Bridge & Files** | Encrypted `httpseal` `/rpc` calls (no raw SQL from clients) + chunked uploads (`XQL.file`, `XQL.photo`) |
| **Idle Connection Management** | Optional `idleTimeout` auto-closes idle pools/shards and transparently reconnects on next query |
| **CLI & Migrations** | Interactive `xansql init`, diff migrations with rollback, schema `push`, `seed`, `query`, `replica:sync`, and `cache:purge` |

---

## Installation

```bash
npm install xansql
```

Install the peer driver(s) and optional packages you need:

```bash
# Pick one database driver:
npm install better-sqlite3   # SQLite
npm install mysql2           # MySQL
npm install pg               # PostgreSQL

# Optional extras:
npm install ws               # Only needed if using realtime: { transport: "ws" }
npm install ioredis          # Or "redis" if using RedisCacheAdapter
```

> **TypeScript Setup:** Xansql targets ESM (`"type": "module"` / Node16 / Bundler module resolution) and TypeScript 5+.

---

## 60-Second Quick Start

```ts
import Xansql, { Model, XQL } from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().min(1).max(100),
    email: XQL.email().unique(),
    password: XQL.password(true).transform(() => undefined), // hidden in query outputs
    role: XQL.role(["admin", "editor", "viewer"] as const).default("viewer"),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}

const db = new Xansql({
  dialect: SqliteDialect("./app.sqlite"),
  cache: { ttl: 60_000 },
});

export const UserModel = db.model(UserSchema);

// Create
const [user] = await UserModel.create({
  data: {
    name: "Alice",
    email: "alice@example.com",
    password: "Strong!Password1",
    role: "admin",
  },
});
// user.password is omitted automatically by .transform(() => undefined)

// Query with cache
const admins = await UserModel.find({
  where: { role: "admin" },
  select: { id: true, name: true, email: true },
  cache: true,
});

await db.close();
```

---

## Documentation Map

### Core
- **[Configuration & Dialects](./config.md)** — `XansqlConfig`, SQLite / MySQL / PostgreSQL dialects, `idleTimeout`, `tablePrefix`, `debug`, `db.close()`.
- **[Models & `XQL` Fields](./models-and-fields.md)** — `Model`, core types, structured JSON types (`object`, `array`, `record`, `tuple`, `union`), modifiers, and presets.
- **[Relations](./relations.md)** — `XQL.one()`, `XQL.many()`, `onDelete` / `onUpdate` cascades, nested `select`, `where` (`EXISTS`), `order`, `limit`, and nested writes.
- **[Queries, Mutations & Aggregations](./queries.md)** — `find`, `findOne`, `findById`, `paginate`, `where` operators, `create`, `update`, `delete`, `aggregate`, helpers, and `db.query()`.
- **[Exporting Data (`Model.export()`)](./export.md)** — Export queries to CSV, TSV, JSON, NDJSON, or SQL as a Web `Response` (`trigger: true` auto-download or `trigger: false` JSON payload).
- **[Schema Transforms (`.transform()`)](./transforms.md)** — Field output transforms, key removal (`undefined`), nested relations, composite fields, `transform: false`, and file-storage safety.
- **[Error Handling (`XansqlError`)](./errors.md)** — Error codes, metadata (`model`, `table`, `field`, `action`, `dbCode`), and server/client parity.

### Scaling, Performance & Lifecycle
- **[Transactions](./transactions.md)** — `db.transaction()`, `AsyncLocalStorage` isolation, connection pinning, nested `SAVEPOINT`s.
- **[Query Caching](./cache.md)** — `config.cache`, per-query `{ cache }`, `MemoryCacheAdapter`, `FileCacheAdapter`, `RedisCacheAdapter`, relation invalidation, `db.purgeCache()`.
- **[Dynamic Sharding](./sharding.md)** — Map, array (`exact` / `hash`), dynamic `resolve()`, fallback `dialect`, `{ shard }`, and `db.withShard()`.
- **[Read Replicas](./replicas.md)** — Read routing strategies, `{ primary: true }`, automatic write sync, quarantine, and `db.syncReplicas()`.
- **[Lifecycle Hooks](./hooks.md)** — Model hooks, global `config.hooks`, SQL hooks, execution order, and hook context.

### Full-Stack, Realtime & Tooling
- **[Realtime Updates (SSE & WebSocket)](./realtime.md)** — Query buckets, default SSE over `db.serve()`, optional WebSockets (`transport: "ws"`), `AbortSignal`, `db.emitRealtime()`, pub/sub `adapter`.
- **[Encrypted Browser Bridge & File Storage](./bridge-and-files.md)** — `httpseal` RPC bridge (`db.serve()`), `bridge.authorized`, Next.js / Express setup, and chunked file uploads (`XQL.file`, `XQL.photo`).
- **[CLI & Migrations](./cli.md)** — Interactive `xansql init`, `status`, `push`, `migrate`, `seed`, `make:model`, `query`, `replica:sync`, `cache:purge`, `studio` (and `xql` shorthand).
- **[Xansql Studio (`xql studio`)](./studio.md)** — Local web UI for browsing/editing rows, relation visualization, Faker seeding, CSV/JSON/SQL exports, SQL console, replica sync, and cache purging.
- **[Schema-Driven Seeding (`XQL.*.seed()` & `xansql seed`)](./seed.md)** — Fake data generation with `@faker-js/faker`, field `.seed()` aliases/paths/callbacks, constraint inference, and parent relation auto-seeding.
- **[Full-Stack Examples & Recipes](./examples.md)** — Copy-paste production examples (Next.js App Router + Realtime SSE + Auth + Uploads, Express + WebSockets + Redis, Multi-Tenant SaaS Sharding).
