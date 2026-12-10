# Dynamic Sharding

Xansql lets you keep models completely normal (`XQL.id()`, relations, nested writes, transactions, caching, realtime) while dynamically routing operations across multiple database shards.

---

## Configuration

When a query specifies a `shard` or runs inside `db.withShard()`, Xansql routes to that shard. When no shard is specified and no `withShard()` scope is active, Xansql falls back to your main `dialect`:

```ts
import Xansql from "xansql";
import PostgresDialect from "xansql/dialect/Postgres";

const db = new Xansql({
  dialect: PostgresDialect(process.env.MAIN_DB_URL!), // fallback when no shard is active
  shards: {
    nodes: {
      us: PostgresDialect(process.env.US_DB_URL!),
      eu: PostgresDialect(process.env.EU_DB_URL!),
    },
    strategy: "exact", // "exact" (default) | "hash"
  },
});
```

### Routing Strategies

1. **Keyed map (`Record<string, Dialect>`):**
   - `strategy: "exact"` (default): Matches `"us"` -> `nodes.us`.
   - `strategy: "hash"`: Consistently hashes any shard key (e.g. `userId`) onto one of the configured nodes.
2. **Array of dialects (`Dialect[]`):**
   - `strategy: "exact"`: Uses numeric index (`shard: 0`, `shard: 1`).
   - `strategy: "hash"`: Hashes string or number keys evenly across the array.
3. **Dynamic async resolver (`resolve(key)`):**
   Great for tenant-per-database architectures (you can omit `dialect` completely when `shards` handles every request, or supply `engine` for validation):
   ```ts
   import SqliteDialect from "xansql/dialect/Sqlite";

   const db = new Xansql({
     shards: {
       engine: "sqlite",
       resolve: async (tenantId) => SqliteDialect(`./tenants/${tenantId}.sqlite`),
     },
   });
   ```

---

## Per-Query & Transaction Routing (`{ shard }`)

```ts
await UserModel.create({
  shard: "eu",
  data: { name: "Alice", email: "alice@eu.example" },
});

const euUsers = await UserModel.find({
  shard: "eu",
  where: { active: true },
  cache: true, // isolated under shard="eu"
});

await db.transaction(
  async () => {
    await UserModel.create({ data: { name: "Bob", email: "bob@eu.example" } });
  },
  { shard: "eu" },
);

await db.query('SELECT * FROM "users"', [], { shard: "us" });
```

---

## Request-Scoped Routing (`db.withShard`)

`db.withShard(key, fn)` binds a shard to the current async execution flow via `AsyncLocalStorage`, isolating concurrent requests:

```ts
app.use((req, res, next) => {
  const tenantId = req.headers["x-tenant-id"] as string;
  db.withShard(tenantId, () => next());
});

app.get("/users", async (req, res) => {
  // Automatically runs on this request's shard (and isolated cache/realtime buckets)
  const users = await UserModel.find({ cache: true });
  res.json(users);
});
```

Pass `null` or `undefined` to `db.withShard(null, fn)` to explicitly drop back to the main fallback `dialect` inside a sharded scope. Use `db.getShard()` to inspect the active shard key.
