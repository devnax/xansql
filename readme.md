# xansql

Type-safe, multi-dialect SQL ORM for Node.js and TypeScript with schema-driven migrations, composable relations, parameterized queries, `AsyncLocalStorage` transactions, encrypted browser RPC bridge, and built-in CLI.

---

## Features

- **Multi-dialect:** SQLite (`better-sqlite3`), MySQL (`mysql2/promise`), and PostgreSQL (`pg`) via `xansql/dialect/*`.
- **Type-safe schemas & inference:** Define models by extending `Model` with `XQL` field builders and validators.
- **Parameterized SQL:** All query values in `WhereBuilder`, `CreateExecutor`, `UpdateExecutor`, `DeleteExecutor`, `FindExecutor`, and `AggregateExecutor` use bound parameters (`?` / `$N`) with `LIKE` wildcard escaping.
- **Relations:** Declarative `XQL.one(...)` and `XQL.many(...)` with nested `select`, `where` (`EXISTS` subqueries), `order`, `limit`, and referential actions (`CASCADE`, `SET NULL`, `RESTRICT`, `NO ACTION`).
- **Connection-pinned transactions:** `db.transaction()` isolates concurrent async flows via `AsyncLocalStorage`, pins a dedicated pool connection on MySQL/PostgreSQL (or serializes on SQLite), and supports nested `SAVEPOINT`s.
- **Encrypted browser bridge:** Optional `httpseal` RPC bridge (`db.serve()`) executing allowlisted `Model` actions on the server (no raw SQL accepted from browsers) plus chunked file uploads (`XQL.file`, `XQL.photo`).
- **CLI & Migrations:** `xansql init`, `status`, `push`, `migrate` (with diffing, `--name`, `--status`, `--rollback`, `--force`), `seed`, `make:model`, `list`, and `query`.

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
  migrations: {
    dir: "./migrations",       // custom migration directory
    table: "_xansql_migrations",
  },
  hooks: {
    beforeQuery: async (sql, params) => {},
    afterQuery: async (sql, result, params) => result,
    onError: async (error, sql, params) => {},
    onReplicaSyncError: async ({ error, sql, params, replicaIndex }) => {},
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

Every `XQL` field supports `.nullable()`, `.default(val | fn)`, `.unique()`, and `.index()`.

- **Core types:** `XQL.id()`, `XQL.string(maxLen?)`, `XQL.number()` (`.int()`, `.float()`, `.decimal(p, s)`, `.min()`, `.max()`, `.positive()`), `XQL.boolean()`, `XQL.date()` (`.now()`, `.onUpdate()`, `.min()`, `.max()`), `XQL.enum(values)`, `XQL.json<T>()`, `XQL.binary()` (`.maxSize(bytes)`), `XQL.file(maxBytes?)` (`.maxSize(bytes)`, `.mime(types)`).
- **Structured JSON types:** `XQL.object(shape)`, `XQL.record(key?, value)`, `XQL.union(types)`, `XQL.tuple(items)`, `XQL.array(item)` (`.min()`, `.max()`, `.length()`).
- **Presets:** `XQL.uuid()`, `XQL.email()`, `XQL.url()`, `XQL.slug()`, `XQL.name()`, `XQL.username()`, `XQL.password(strong?)`, `XQL.phone()`, `XQL.ip()`, `XQL.photo(maxBytes?)`, `XQL.title()`, `XQL.description()`, `XQL.token(length?)`, `XQL.amount()`, `XQL.gender()`, `XQL.status(values)`, `XQL.role(values)`, `XQL.metadata()`, `XQL.key()`, `XQL.value()`, `XQL.createdAt()`, `XQL.updatedAt()`.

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

## CLI

```bash
npx xansql init [db] [--dialect sqlite|mysql|postgres] [-y|--yes]
npx xansql list
npx xansql status [db]
npx xansql make:model <Name> [db]
npx xansql push [db]
npx xansql migrate [db] [-n <name>] [-s|--status] [-r|--rollback] [-f|--force]
npx xansql seed [db]
npx xansql query "<sql>" [db]
npx xansql replica:sync [db] [-f|--force] [-r|--replica <index>]
```

Global options: `--db <name>` and `--dir <path>` (default `./xansql`).

When `replicas.sync` is `true`, writes replay to replicas in commit order and retry up to `syncRetries` times. Replicas that still fail are quarantined (so subsequent reads never see stale rows and fall back to other healthy replicas or primary) and trigger `hooks.onReplicaSyncError`; running `db.syncReplicas()` or `npx xansql replica:sync` resynchronizes them and restores health (`db.getReplicaStatus()`).

---

## License

MIT
