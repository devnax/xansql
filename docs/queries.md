# Querying, Mutations & Aggregations

Every `Model` exposes fully typed CRUD, pagination, aggregation, and helper methods. All values are SQL-parameterized automatically (`?` for SQLite/MySQL, `$1, $2, ...` for PostgreSQL).

---

## Reading (`find`, `findOne`, `findById`, `paginate`)

```ts
// 1. Multiple rows
const posts = await PostModel.find({
  where: { status: "published" },
  select: { id: true, title: true, views: true, author: { id: true, name: true } },
  order: { views: "desc", id: "asc" },
  limit: { take: 20, skip: 0 },
});

// 2. Distinct rows or distinct by specific columns
const uniqueAuthors = await PostModel.find({
  distinct: ["author"],
  order: { createdAt: "desc" },
});

// 3. First matching row (returns Row | null)
const alice = await UserModel.findOne({
  where: { email: "alice@example.com" },
});

// 4. Lookup by primary key (returns Row | null)
const user = await UserModel.findById(1, {
  select: { id: true, name: true },
  primary: true, // force read from primary instead of replica
});

// 5. Offset pagination
const page = await PostModel.paginate({
  where: { status: "published" },
  page: 1,
  perpage: 20,
  order: { id: "desc" },
});
// page = { total: 142, page: 1, perpage: 20, pages: 8, results: [...] }

// 6. Export query results (returns Web Response; auto-downloads in browser by default)
// In Next.js / Hono / Fetch route:
export async function GET() {
  return await PostModel.export({
    format: "csv", // "csv" | "tsv" | "json" | "ndjson" | "sql"
    where: { status: "published" },
    select: { id: true, title: true, author: { name: true } },
    headers: { "author.name": "Author", title: "Post Title" },
    batchSize: 500,
    bom: true,
    order: { id: "asc" },
  });
}

// Disable auto-download / inspect payload JSON via res.json()
const res = await PostModel.export({
  format: "csv",
  where: { status: "published" },
  trigger: false,
});
const exported = await res.json();
// exported = { data, format, mimeType, filename, count }
```

### Read Options Reference

| Option | Type | Description |
|---|---|---|
| `where` | `WhereArgs<Schema>` | Scalar & relation filter conditions |
| `select` | `SelectArgs<Schema>` | Choose specific scalar & nested relation fields |
| `distinct` | `boolean \| ScalarKeys[]` | `SELECT DISTINCT` or per-column deduplication (`ROW_NUMBER()`) |
| `order` | `OrderArgs<Schema>` | `"asc" \| "desc"` ordering on scalar, relation, and collection fields |
| `limit` | `{ take?: number; skip?: number }` | Pagination & nested relation slicing |
| `group` | `ScalarKeys[]` | `GROUP BY` columns |
| `primary` | `boolean` | Bypass read replicas and query primary directly |
| `cache` | `XansqlCacheOption` | Enable/configure query cache ([cache.md](./cache.md)) |
| `shard` | `string \| number` | Route query to a shard ([sharding.md](./sharding.md)) |
| `transform` | `boolean` | Pass `false` to skip `.transform()` callbacks and return raw DB values |
| `realtime` | `XansqlRealtimeQueryOption` | Subscribe query bucket for live pushes ([realtime.md](./realtime.md)) |
| `debug` | `boolean` | Print SQL & timing log for this query |

---

## `where` Operators & Logical Combinators

```ts
await UserModel.find({
  where: {
    // Equality & null
    active: true,
    deletedAt: null,

    // Numeric / Date comparisons
    age: { gte: 18, lte: 65 },
    views: { gt: 100 },
    score: { lt: 50 },
    rating: { between: [4, 5] },

    // Membership & null inequality
    role: { in: ["admin", "editor"] },
    status: { notIn: ["suspended"] },
    bio: { not: null },
    code: { is: "VIP" },

    // String pattern matching (safely escapes % and _ wildcards)
    name: { contains: "ali", mode: "insensitive" },
    email: { endsWith: "@acme.com" },
    slug: { startsWith: "guide-" },

    // Boolean logic
    AND: [{ active: true }],
    OR: [{ role: "admin" }, { views: { gte: 1000 } }],
    NOT: { email: { contains: "test" } },

    // Relation EXISTS filter
    posts: { status: "published" },
  },
});
```

---

## Mutations (`create`, `update`, `delete`)

### `create` (Single, Batch & Nested)

```ts
// Single record (returns created rows)
const [created] = await UserModel.create({
  data: { name: "Alice", email: "alice@example.com" },
});

// Bulk create + custom select + transaction control
const batch = await UserModel.create({
  data: [
    { name: "Bob", email: "bob@example.com" },
    { name: "Carol", email: "carol@example.com" },
  ],
  select: { id: true, name: true },
  transaction: true, // default true
});
```

### `update`

Updates matching rows, automatically refreshes `XQL.updatedAt()` fields, replaces/cleans up uploaded files, and returns updated records:

```ts
const updated = await UserModel.update({
  where: { id: 1 },
  data: { name: "Alice Updated" },
  select: { id: true, name: true, updatedAt: true },
});
```

> Bulk updates and deletes chunk automatically in batches of 500 IDs so SQLite/MySQL/Postgres parameter limits are never exceeded.

### `delete`

Deletes matching rows, executes `onDelete` (`CASCADE` / `SET NULL`) referential actions, removes orphaned uploaded files, and returns the deleted rows:

```ts
const deleted = await UserModel.delete({
  where: { id: 1 },
});
```

All three mutation methods also support `shard`, `transform` (`false` to return untransformed rows), `transaction`, and `debug`.

---

## Aggregations & Shorthand Helpers

```ts
const grouped = await PostModel.aggregate({
  where: { published: true },
  group: ["author"],
  select: {
    views: { count: true, sum: true, avg: true, min: true, max: true },
  },
  order: { author: "asc" },
  limit: { take: 10 },
  cache: 30_000,
});
// Each row contains { author, count_views, sum_views, avg_views, min_views, max_views }

const count = await PostModel.count({ published: true }); // number (0 if none)
const exists = await PostModel.exists({ slug: "intro" });  // boolean
const min = await PostModel.min("views");                // number | null
const max = await PostModel.max("views");                // number | null
const sum = await PostModel.sum("views");                // number | null
const avg = await PostModel.avg("views");                // number | null
```

`exists`, `count`, `min`, `max`, `sum`, and `avg` accept `options` as their last argument (`boolean | XansqlQueryOptions`: `{ cache, primary, shard, debug }`).

---

## Raw Parameterized SQL (`db.query`)

```ts
const res = await db.query<{ id: number; total: number }>(
  "SELECT id, total FROM orders WHERE customer_id = ? AND status = ?",
  [customerId, "paid"],
  {
    primary: true,
    shard: "us",
    cache: { ttl: 15_000, tags: ["orders"] },
    debug: true,
  },
);
// res = { results: [...], insertId: number | null, affectedRows: number }
```
