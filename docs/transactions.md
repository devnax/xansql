# Transactions

Xansql manages transactions via `db.transaction(fn, options?)` using `AsyncLocalStorage` on Node/server runtimes so concurrent async requests stay isolated without colliding.

---

## Basic & Nested Transactions (`SAVEPOINT`)

```ts
const createdPost = await db.transaction(async () => {
  const [user] = await UserModel.create({
    data: { name: "Alice", email: "alice@example.com" },
  });

  // Nested db.transaction() creates a SQL SAVEPOINT (`_xan_sp_2`, etc.)
  const [post] = await db.transaction(async () => {
    return PostModel.create({
      data: { title: "First Post", author: user.id },
    });
  });

  return post;
});
```

- If an error is thrown inside a nested `db.transaction()`, it rolls back only to that `SAVEPOINT` and releases it if caught; if uncaught, the outer transaction executes `ROLLBACK`.
- On PostgreSQL (`pg`) and MySQL (`mysql2`), `withConnection` pins a single dedicated pool client for the duration of the outer transaction so all queries inside the async scope share the same connection.
- On SQLite (`better-sqlite3`), transactions are serialized across a queue so concurrent calls wait cleanly instead of colliding on `SQLITE_BUSY` / nested `BEGIN`.

---

## Interaction with Replicas, Cache, Shards, Hooks & Realtime

- **Replicas:** Queries inside `db.transaction()` always run against the primary dialect (never read replicas). Any writes queued during the transaction are replayed to replicas via `replicas.sync` **only after `COMMIT`** (discarded on `ROLLBACK`).
- **Cache:** Reads inside a transaction bypass cache (`cache: false` behavior), and table cache invalidations triggered by writes inside the transaction are buffered and applied **only after `COMMIT`**.
- **Realtime:** Write notifications for realtime query buckets are buffered in the transaction context and emitted **only after `COMMIT`** (discarded on `ROLLBACK`).
- **Write Hooks:** `Model.create()`, `Model.update()`, and `Model.delete()` execute inside a transaction by default (unless `transaction: false`), so throwing in `afterCreate` / `afterUpdate` / `afterDelete` rolls back the SQL write automatically.
- **Sharding:** Pin a transaction to a specific shard with `{ shard }`:
  ```ts
  await db.transaction(
    async () => {
      await UserModel.create({ data: { name: "Bob", email: "bob@eu.dev" } });
    },
    { shard: "eu" },
  );
  ```
  Attempting to target a different shard inside an active transaction throws `XansqlError` with `code: "SHARD_ERROR"`.
