# Full-Stack Examples & Production Recipes

End-to-end examples showing how Xansql features fit together in real applications.

---

## 1. Next.js App Router + PostgreSQL + Encrypted Bridge + File Uploads + Realtime SSE

Share one schema and config file across server Route Handlers and React Client Components.

### `src/db/schemas.ts` (Shared Schemas)

```ts
import { Model, XQL } from "xansql";

export class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name().transform((v) => v.trim()),
    email: XQL.email().unique(),
    password: XQL.password(true).transform(() => undefined), // never exposed to clients
    avatar: XQL.photo(5 * 1024 * 1024)
      .nullable()
      .transform((key) => (key ? `https://cdn.example.com/${key}` : null)),
    posts: XQL.many(PostSchema, "author"),
    createdAt: XQL.createdAt().transform((d) => d.toISOString()),
  };
}

export class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    body: XQL.string().max(10_000),
    published: XQL.boolean().default(false),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}
```

### `src/db/index.ts` (Shared Client + Server Instance)

```ts
import Xansql from "xansql";
import PostgresDialect from "xansql/dialect/Postgres";
import FileCacheAdapter from "xansql/cache/File";
import { PostSchema, UserSchema } from "./schemas";

const db = new Xansql({
  ...(typeof window === "undefined"
    ? {
        dialect: PostgresDialect({ connectionString: process.env.DATABASE_URL! }),
        file: "./uploads",
        idleTimeout: 15 * 60_000,
        cache: {
          ttl: 60_000,
          adapter: FileCacheAdapter({ dir: "./.xansql-cache" }),
        },
        hooks: {
          onError: async (err, sql) => {
            console.error("[SQL Error]", err, sql);
          },
        },
      }
    : {}),
  realtime: true, // Default SSE over GET /api/xansql/realtime
  bridge: {
    basepath: "/api/xansql",
    engine: "postgres",
    authorized: async (ctx, meta) => {
      // Allow reading published posts without login; protect writes & admin subscriptions
      if (meta?.action === "create" || meta?.action === "update" || meta?.action === "delete") {
        return Boolean(ctx.headers.get("authorization"));
      }
      return true;
    },
  },
});

export const UserModel = db.model(UserSchema);
export const PostModel = db.model(PostSchema);
export default db;
```

### `src/app/api/xansql/[...route]/route.ts` (Server Endpoint)

```ts
import db from "@/db";

export async function GET(req: Request) {
  return db.serve(req); // Handles GET /api/xansql/realtime SSE stream
}

export async function POST(req: Request) {
  return db.serve(req); // Handles encrypted RPC calls & chunked uploads
}

export async function DELETE(req: Request) {
  return db.serve(req); // Handles file cleanup
}
```

### `src/components/Feed.tsx` (React Live Component)

```tsx
"use client";

import { useEffect, useState } from "react";
import { XansqlError } from "xansql";
import { PostModel } from "@/db";

export function LiveFeed({ authorId }: { authorId: number }) {
  const [posts, setPosts] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    PostModel.find({
      where: { published: true },
      select: {
        id: true,
        title: true,
        author: { id: true, name: true, avatar: true },
      },
      order: { id: "desc" },
      limit: { take: 20 },
      realtime: {
        bucket: "published-feed",
        signal: controller.signal,
        onUpdate: (nextPosts) => {
          setPosts(nextPosts);
        },
      },
    }).then((initial) => {
      if (!controller.signal.aborted) setPosts(initial);
    });

    return () => controller.abort();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await PostModel.create({
        data: { title, body: "...", published: true, author: authorId },
      });
      setTitle("");
    } catch (err) {
      if (err instanceof XansqlError) {
        setError(`${err.field ?? err.code}: ${err.message}`);
      }
    }
  }

  return (
    <div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleCreate}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit">Publish</button>
      </form>
      <ul>
        {posts.map((post) => (
          <li key={post.id}>
            <strong>{post.title}</strong> by {post.author?.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

---

## 2. Express + WebSocket Realtime + Redis Cache & Pub/Sub

Recommended when deploying multiple Node.js instances behind a load balancer.

```ts
import http from "node:http";
import express from "express";
import Redis from "ioredis";
import Xansql, { Model, XQL } from "xansql";
import PostgresDialect from "xansql/dialect/Postgres";
import RedisCacheAdapter from "xansql/cache/Redis";

const redis = new Redis(process.env.REDIS_URL!);
const redisPub = redis.duplicate();
const redisSub = redis.duplicate();

class MessageSchema extends Model {
  table = "messages";
  schema = {
    id: XQL.id(),
    room: XQL.string().index(),
    body: XQL.string().min(1).max(2000),
    createdAt: XQL.createdAt(),
  };
}

const app = express();
const server = http.createServer(app);

const db = new Xansql({
  dialect: PostgresDialect(process.env.DATABASE_URL!),
  cache: {
    ttl: 30_000,
    adapter: RedisCacheAdapter({ client: redis, prefix: "chat:cache:" }),
  },
  realtime: {
    transport: "ws",
    debounceMs: 10,
    adapter: {
      publish: (channel, payload) => redisPub.publish(channel, payload).then(() => {}),
      subscribe: async (channel, handler) => {
        await redisSub.subscribe(channel);
        const onMsg = (ch: string, msg: string) => {
          if (ch === channel) handler(msg);
        };
        redisSub.on("message", onMsg);
        return () => {
          redisSub.off("message", onMsg);
          return redisSub.unsubscribe(channel).then(() => {});
        };
      },
    },
  },
  bridge: { basepath: "/xansql", engine: "postgres" },
});

export const MessageModel = db.model(MessageSchema);

// Attach WebSocket upgrade handler onto Express's HTTP server
await db.attachWebSocket(server, { path: "/xansql/realtime" });

// Forward /xansql requests to db.serve() before express.json()
app.use("/xansql", async (req, res, next) => {
  const url = `http://${req.headers.host}${req.originalUrl}`;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.from(c));
  const webReq = new Request(url, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body:
      req.method === "GET" || req.method === "HEAD"
        ? undefined
        : Buffer.concat(chunks),
  });
  const webRes = await db.serve(webReq);
  if (!webRes) return next();
  res.status(webRes.status);
  webRes.headers.forEach((v, k) => res.setHeader(k, v));
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.send(buf);
});

server.listen(3000);
```

---

## 3. Multi-Tenant SaaS with Dynamic Sharding + Auto Idle Close

Give each customer an isolated SQLite (or Postgres) database that closes automatically after 10 minutes of inactivity and reconnects cleanly on the next request:

```ts
import express from "express";
import Xansql, { Model, XQL } from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

class InvoiceSchema extends Model {
  table = "invoices";
  schema = {
    id: XQL.id(),
    number: XQL.string().unique(),
    total: XQL.amount(),
    paid: XQL.boolean().default(false),
    createdAt: XQL.createdAt(),
  };
}

const db = new Xansql({
  dialect: SqliteDialect("./data/control-plane.sqlite"),
  idleTimeout: 10 * 60_000, // auto-close inactive tenant DBs after 10 min
  cache: { ttl: 60_000 },
  shards: {
    engine: "sqlite",
    resolve: (tenantId) => SqliteDialect(`./data/tenants/${tenantId}.sqlite`),
  },
});

const InvoiceModel = db.model(InvoiceSchema);

const app = express();
app.use(express.json());

// Bind tenant shard for the full async request lifecycle
app.use((req, res, next) => {
  const tenantId = req.headers["x-tenant-id"] as string;
  if (!tenantId) return res.status(400).json({ error: "Missing x-tenant-id" });
  db.withShard(tenantId, () => next());
});

app.get("/invoices", async (_req, res) => {
  // Automatically executes against the request's tenant shard and shard cache!
  const invoices = await InvoiceModel.find({
    order: { id: "desc" },
    cache: true,
  });
  res.json(invoices);
});

app.post("/invoices", async (req, res) => {
  const [created] = await db.transaction(async () => {
    return InvoiceModel.create({
      data: {
        number: req.body.number,
        total: req.body.total,
      },
    });
  });
  res.status(201).json(created);
});
```

---

## 4. High-Traffic Service with Read Replicas + Sync + Recovery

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
    strategy: "round-robin",
    fallbackToPrimary: true,
    sync: true,
    syncRetries: 2,
  },
  hooks: {
    onReplicaSyncError: async ({ error, replicaIndex }) => {
      console.error(`Replica #${replicaIndex} quarantined:`, error);
    },
  },
});

// Reads hit replica_1 / replica_2 round-robin
const users = await UserModel.find();

// Strongly consistent read after write hits primary
const fresh = await UserModel.findById(1, { primary: true });

// Periodic health check & re-sync if a replica fell out of sync
const statuses = db.getReplicaStatus();
if (statuses.some((s) => !s.healthy)) {
  await db.syncReplicas();
}
```
