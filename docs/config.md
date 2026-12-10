# Configuration & Dialects

Configure Xansql by passing a `XansqlConfig` object to `new Xansql(config)`.

---

## Dialects (`"xansql/dialect/*"`)

Each dialect is exported from its own subpath so unused database drivers are never imported into your bundle:

| Dialect | Import Path | Peer Package | Accepts |
|---|---|---|---|
| `SqliteDialect` | `"xansql/dialect/Sqlite"` | `better-sqlite3` | `(filePath?: string, options?: Options)` — defaults to `":memory:"` |
| `MysqlDialect` | `"xansql/dialect/Mysql"` | `mysql2` | `(config: PoolOptions \| string)` |
| `PostgresDialect` | `"xansql/dialect/Postgres"` | `pg` | `(config: PoolConfig \| string)` |

```ts
import Xansql from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";
import MysqlDialect from "xansql/dialect/Mysql";
import PostgresDialect from "xansql/dialect/Postgres";

// SQLite (disk file or ":memory:")
const sqlite = SqliteDialect("./app.sqlite");

// MySQL (mysql2/promise pool options or connection URI)
const mysql = MysqlDialect({
  host: "localhost",
  port: 3306,
  user: "root",
  password: process.env.DB_PASSWORD,
  database: "app",
});

// PostgreSQL (pg PoolConfig or connectionString)
const postgres = PostgresDialect({
  connectionString: process.env.DATABASE_URL,
  max: 20,
});
```

---

## Full `XansqlConfig` Options

| Option | Type | Default | Description |
|---|---|---|---|
| `dialect` | `Dialect` | `undefined` | Primary / fallback dialect (required on server unless `shards` handles all routing) |
| `shards` | `XansqlShardsConfig` | `undefined` | Dynamic shard nodes / resolver ([sharding.md](./sharding.md)) |
| `replicas` | `XansqlReplicaConfig` | `undefined` | Read replicas + sync configuration ([replicas.md](./replicas.md)) |
| `cache` | `XansqlCacheConfig` | `undefined` (off) | Query caching TTL, LRU size, or adapter ([cache.md](./cache.md)) |
| `realtime` | `XansqlRealtimeConfig` | `undefined` (off) | `true` (SSE) or `{ transport, port, url, debounceMs, adapter }` ([realtime.md](./realtime.md)) |
| `idleTimeout` | `number` | `undefined` (off) | Per-dialect auto-close timeout in ms; reconnects transparently on next query |
| `file` | `string \| FileHooks` | `undefined` | Uploads directory path or `httpseal` `FileHooks` ([bridge-and-files.md](./bridge-and-files.md)) |
| `bridge` | `{ basepath, engine?, authorized? }` | `undefined` | Encrypted browser RPC bridge ([bridge-and-files.md](./bridge-and-files.md)) |
| `hooks` | `XansqlHooks` | `undefined` | Global SQL & model lifecycle hooks ([hooks.md](./hooks.md)) |
| `tablePrefix` | `string` | `undefined` | Prefix prepended to all registered model table names |
| `validate` | `boolean` | `true` | Enable/disable XQL schema validation on `create` / `update` |
| `debug` | `boolean \| ((log: XansqlQueryLog) => void)` | `false` | Log executed queries, timings (`durationMs`), engine, and role (`"primary" \| "replica"`) |
| `migrations` | `{ dir?: string; table?: string }` | `./migrations`, `_xansql_migrations` | CLI migration directory and applied-migrations table |

---

## Complete Example Configuration

```ts
import Xansql from "xansql";
import PostgresDialect from "xansql/dialect/Postgres";
import RedisCacheAdapter from "xansql/cache/Redis";

export const db = new Xansql({
  dialect: PostgresDialect({ connectionString: process.env.DATABASE_URL! }),
  tablePrefix: "app_",
  validate: true,
  idleTimeout: 15 * 60_000,
  cache: {
    ttl: 60_000,
    adapter: RedisCacheAdapter({ url: process.env.REDIS_URL! }),
  },
  realtime: true,
  file: "./uploads",
  debug: (log) => {
    if (log.durationMs > 100) {
      console.warn(`[slow:${log.engine}:${log.role}] ${log.durationMs.toFixed(1)}ms ${log.sql}`);
    }
  },
  migrations: {
    dir: "./db/migrations",
    table: "_xansql_migrations",
  },
});
```

---

## Automatic Idle Connection Close (`idleTimeout`)

Set `idleTimeout` (in milliseconds) to release unused Postgres/MySQL pools and SQLite file handles automatically after inactivity, and transparently reconnect when queried again:

- **Per-dialect tracking:** Primary, read replicas, and each shard have independent idle timers. An active `"us"` shard stays open while an inactive `"eu"` shard closes.
- **SQLite `:memory:` safety:** `SqliteDialect(":memory:")` is never auto-closed so in-memory data cannot be lost.
- **In-flight deferral:** Dialects will not close while a query or `db.transaction()` is running; closing is deferred until operations complete and then serialized before the next query reconnects.
- **Clean process exit:** Timers call `.unref()` so CLI commands and scripts exit normally.

---

## Shutdown (`db.close()`)

```ts
process.on("SIGTERM", async () => {
  await db.close();
  process.exit(0);
});
```

`db.close()` shuts down SSE/WebSocket realtime transports and pub/sub adapters, cancels idle timers, and closes the primary dialect, all replicas, and all shard dialects.
