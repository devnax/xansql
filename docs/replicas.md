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

Whenever `replicas` are configured:
1. Reads route across healthy replicas using `strategy` (`"round-robin"` or `"random"`) and automatically fall back to primary if a replica query fails.
2. Committed primary writes (`create`, `update`, `delete`, and write SQL) automatically replay to all healthy replicas in commit order.
3. Transient replica write errors automatically retry before Xansql quarantines the failing replica (`healthy: false`), triggers `hooks.onReplicaSyncError`, and routes future reads away from it so clients never read stale or deleted rows.
4. Recover quarantined replicas or bootstrap new ones via `db.syncReplicas()` (or CLI `npx xansql replica:sync`):

```ts
// Check health status
const status = db.getReplicaStatus();
// [{ index: 0, engine: "postgres", healthy: true }, ...]

// Bootstrap or recover replicas (fast online backup for disk SQLite, batch copy otherwise)
const summary = await db.syncReplicas({ force: true });
// { synced, skipped, tables, rows }
```
