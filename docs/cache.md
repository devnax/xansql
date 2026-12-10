# Query Caching

Query caching is **disabled by default** when `config.cache` is omitted. Passing `cache: { ... }` (even `{}`) in `new Xansql({ ... })` enables caching with a built-in LRU/TTL memory store or any configured adapter.

---

## Configuration

```ts
import Xansql from "xansql";

const db = new Xansql({
  dialect,
  cache: {
    ttl: 60_000,    // default TTL in ms (default: 60000)
    maxEntries: 500, // in-memory LRU capacity (default: 500)
    // adapter?: XansqlCacheAdapter
  },
});
```

---

## Built-in Cache Adapters (`"xansql/cache/*"`)

Xansql exports standalone cache adapters separately so unused adapters are not bundled:

```ts
import Xansql from "xansql";
import MemoryCacheAdapter from "xansql/cache/Memory";
import FileCacheAdapter from "xansql/cache/File";
import RedisCacheAdapter from "xansql/cache/Redis";

// 1. In-memory LRU + TTL
const memoryDb = new Xansql({
  dialect,
  cache: {
    adapter: MemoryCacheAdapter({ maxEntries: 1000, ttl: 60_000 }),
  },
});

// 2. Disk-backed file cache (preserves Date & Uint8Array, safe SHA-256 filenames)
const diskDb = new Xansql({
  dialect,
  cache: {
    adapter: FileCacheAdapter({ dir: "./.xansql-cache", ttl: 60_000, prefix: "xan_" }),
  },
});

// 3. Redis cache (accepts an existing ioredis/node-redis client or connection options)
const redisDb = new Xansql({
  dialect,
  cache: {
    adapter: RedisCacheAdapter({
      url: process.env.REDIS_URL, // or client: redisClient
      prefix: "xansql:cache:",
      ttl: 60_000,
    }),
  },
});
```

You can also implement a custom `XansqlCacheAdapter`:

```ts
type XansqlCacheAdapter = {
  get: (key: string) => Promise<unknown> | unknown;
  set: (key: string, value: unknown, ttlMs?: number) => Promise<void> | void;
  delete?: (key: string) => Promise<void> | void;
  clear?: () => Promise<void> | void;
};
```

---

## Per-Query `cache` Option

Supported on `find`, `findOne`, `findById`, `paginate`, `aggregate`, `exists`, `count`, `min`, `max`, `sum`, `avg`, and `db.query()`:

```ts
// Boolean (uses config.cache.ttl)
const admins = await UserModel.find({
  where: { role: "admin" },
  cache: true,
});

// Number (custom TTL in ms)
const total = await PostModel.count({ published: true }, { cache: 30_000 });

// Object (custom TTL, key, extra invalidation tags, or explicit disable)
const user = await UserModel.findById(1, {
  cache: {
    enabled: true,
    ttl: 15_000,
    key: "user:profile:1",
    tags: ["profile"],
  },
});

// Explicitly bypass cache
const fresh = await UserModel.find({ cache: false });
```

---

## Auto-Invalidation & Manual Purge

- **Relation-aware tags:** Cached reads track the model's table plus every related table referenced in `select`, `where`, and `order`. Any `create()`, `update()`, or `delete()` on an affected table invalidates matching cache entries automatically.
- **Shard & transaction isolation:** Cache keys and invalidations are scoped by `shardId`. Inside `db.transaction()`, reads bypass cache and write invalidations wait until `COMMIT`.
- **Manual purge:** Use `db.purgeCache(options?)` (returns removed count) or `db.clearCache(tagOrKey?)` / `Model.clearCache()`:

```ts
await db.purgeCache();                      // purge all entries
await db.purgeCache({ all: true });         // purge all entries
await db.purgeCache({ expiredOnly: true }); // remove expired entries only
await db.purgeCache({ key: "user:1" });     // by key (or keys: [...])
await db.purgeCache({ tag: "profile" });    // by tag (or tags: [...])
await db.purgeCache({ table: "users" });    // by table (or tables: [...])
await db.purgeCache({ model: UserModel });  // by Model or Schema class (or models: [...])
await db.purgeCache({ shard: "eu" });       // scoped to a specific shard
```
