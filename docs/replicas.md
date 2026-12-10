# Read Replicas & Synchronization

Configure read replicas in `XansqlConfig.replicas` to offload read-only queries (`SELECT` without `FOR UPDATE`, `LOCK IN SHARE MODE`, or CTE mutations) while keeping all writes and transactions on the primary dialect.

---

## Configuration

```ts
import Xansql from "xansql";
import PostgresDialect from "xansql/dialect/Postgres";

const db = new Xansql({
  dialect: PostgresDialect(process.env.PRIMARY_URL!),
  replicas: {
    read: [
      PostgresDialect(process.env.REPLICA_1_URL!),
      PostgresDialect(process.env.REPLICA_2_URL!),
    ],
    strategy: "round-robin", // "round-robin" (default) | "random"
    fallbackToPrimary: true, // fallback to primary if replica query fails (default: true)
    sync: false,             // replay committed writes to replicas in order (default: false)
    syncRetries: 2,          // retries per replica write before quarantine (default: 2)
    strictSync: false,       // throw if a replica fails sync after retries (default: false)
  },
});
```

You can also pass a plain array as shorthand: `replicas: [replica1, replica2]`. All replicas must use the same `engine` as the primary `dialect`.

---

## Bypassing Replicas (`primary: true`)

Force strongly consistent reads directly against the primary database:

```ts
const latest = await UserModel.findById(1, { primary: true });
const count = await UserModel.count({ active: true }, { primary: true });
const raw = await db.query("SELECT * FROM users WHERE id = ?", [1], { primary: true });
```

Reads inside `db.transaction()` and post-write fetches inside `CreateExecutor` / `UpdateExecutor` / `DeleteExecutor` always run on primary automatically.

---

## Write Sync, Quarantine & Resynchronization

When `replicas.sync: true`:
1. Writes (`create`, `update`, `delete`, and write SQL outside `SELECT`) replay to healthy replicas in serialized order. For transactions, writes buffer and replay only after `COMMIT`.
2. Transient failures retry up to `syncRetries` times.
3. If a replica still fails all retries, Xansql quarantines it (marking `healthy: false`), triggers `hooks.onReplicaSyncError`, and routes future reads to remaining healthy replicas or primary so clients do not read stale deleted rows. If `strictSync: true`, the error is also thrown.
4. Recover quarantined replicas or bootstrap new ones via `db.syncReplicas()` (or CLI `npx xansql replica:sync`):

```ts
// Check health status
const status = db.getReplicaStatus();
// [{ index: 0, engine: "postgres", healthy: true }, ...]

// Bootstrap or recover replicas (fast online backup for disk SQLite, batch copy otherwise)
const summary = await db.syncReplicas({ force: true });
// { synced, skipped, tables, rows }
```
