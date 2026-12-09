import express from "express";
import fs from "node:fs";
import path from "node:path";
import { serve } from "xanix/server";
import { toRequest, toResponse } from "xanout/http";
import db, { PostModel, UserMetaModel, UserModel } from "./xansql/main/index";

const app = express();
const port = 3000;

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

// 1. Xansql Bridge endpoint (must run before express.json() so raw stream is intact)
app.use("/xansql", async (req, res, next) => {
  const response = await db.serve(toRequest(req));
  if (response instanceof Response) {
    return toResponse(res, response);
  }
  next();
});

// 2. Server-side execution test routes
const serverApi = express.Router();
serverApi.use(express.json());

serverApi.get("/overview", async (_req, res) => {
  try {
    const [users, posts, metas, userCount, postCount, metaCount, postAgg] =
      await Promise.all([
        UserModel.find({
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
            age: true,
            avatar: true,
            createdAt: true,
            creator: { id: true, name: true },
            creators: { id: true, name: true },
            metas: { id: true, key: true, value: true },
            posts: { id: true, title: true, status: true, views: true },
          },
          order: { id: "asc", posts: { id: "desc" } },
        }),
        PostModel.find({
          select: {
            id: true,
            title: true,
            body: true,
            status: true,
            views: true,
            rating: true,
            tags: true,
            cover: true,
            createdAt: true,
            author: { id: true, name: true, email: true, role: true },
          },
          order: { id: "desc" },
        }),
        UserMetaModel.find({
          select: {
            id: true,
            key: true,
            value: true,
            user: { id: true, name: true },
          },
          order: { id: "asc" },
        }),
        UserModel.count(),
        PostModel.count(),
        UserMetaModel.count(),
        PostModel.aggregate({
          select: {
            views: { count: true, sum: true, avg: true, min: true, max: true },
            rating: { avg: true },
          },
        }),
      ]);

    res.json({
      ok: true,
      mode: "server",
      engine: db.config.dialect.engine,
      models: [...db.models.keys()],
      counts: { users: userCount, posts: postCount, metas: metaCount },
      aggregates: postAgg[0] ?? null,
      users,
      posts,
      metas,
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.post("/users", async (req, res) => {
  try {
    const body = req.body ?? {};
    const created = await UserModel.create({
      data: {
        name: body.name,
        email: body.email,
        role: body.role ?? "viewer",
        active: body.active ?? true,
        age: body.age ?? null,
        creator: body.creator ?? null,
        metas: Array.isArray(body.metas) ? body.metas : undefined,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        age: true,
        creator: { id: true, name: true },
        metas: { id: true, key: true, value: true },
      },
    });
    res.status(201).json({ ok: true, mode: "server", created });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.patch("/users/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await UserModel.update({
      where: { id },
      data: req.body ?? {},
    });
    res.json({ ok: true, mode: "server", updated });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.delete("/users/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await UserModel.delete({ where: { id } });
    res.json({ ok: true, mode: "server", deleted });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.post("/posts", async (req, res) => {
  try {
    const body = req.body ?? {};
    const created = await PostModel.create({
      data: {
        title: body.title,
        body: body.body ?? null,
        status: body.status ?? "draft",
        views: Number(body.views ?? 0),
        rating: body.rating !== undefined && body.rating !== "" ? Number(body.rating) : null,
        tags: Array.isArray(body.tags) ? body.tags : [],
        author: Number(body.author),
      },
      select: {
        id: true,
        title: true,
        status: true,
        views: true,
        rating: true,
        tags: true,
        author: { id: true, name: true },
      },
    });
    res.status(201).json({ ok: true, mode: "server", created });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.patch("/posts/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await PostModel.update({
      where: { id },
      data: req.body ?? {},
    });
    res.json({ ok: true, mode: "server", updated });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.delete("/posts/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await PostModel.delete({ where: { id } });
    res.json({ ok: true, mode: "server", deleted });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.post("/tx-test", async (req, res) => {
  const mode = req.body?.mode === "commit" ? "commit" : "rollback";
  const countBefore = await UserModel.count();
  const stamp = Date.now();

  if (mode === "rollback") {
    try {
      await db.transaction(async () => {
        await UserModel.create({
          data: {
            name: "Tx Rolled Back User",
            email: `rollback-${stamp}@xansql.dev`,
            role: "viewer",
          },
          transaction: false,
        });
        throw new Error("Simulated failure inside db.transaction()");
      });
    } catch (err) {
      const countAfter = await UserModel.count();
      return res.json({
        ok: true,
        mode: "server",
        txMode: "rollback",
        countBefore,
        countAfter,
        rolledBack: countBefore === countAfter,
        error: errorMessage(err),
      });
    }
  }

  try {
    const result = await db.transaction(async () => {
      const [user] = await UserModel.create({
        data: {
          name: `Tx Committed ${stamp}`,
          email: `commit-${stamp}@xansql.dev`,
          role: "editor",
        },
        transaction: false,
      });
      const [meta] = await UserMetaModel.create({
        data: { key: "tx", value: "committed", user: user.id },
        transaction: false,
      });
      return { user, meta };
    });
    const countAfter = await UserModel.count();
    res.json({
      ok: true,
      mode: "server",
      txMode: "commit",
      countBefore,
      countAfter,
      result,
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.post("/query", async (req, res) => {
  try {
    const sql = String(req.body?.sql ?? "").trim();
    if (!/^(SELECT|PRAGMA)\b/i.test(sql)) {
      return res.status(400).json({
        ok: false,
        error: "Only read-only SELECT or PRAGMA statements are allowed on this inspector route.",
      });
    }
    const result = await db.query(sql);
    res.json({ ok: true, mode: "server", sql, result });
  } catch (err) {
    res.status(400).json({ ok: false, error: errorMessage(err) });
  }
});

serverApi.get("/uploads", (_req, res) => {
  const dir = path.resolve("./uploads");
  if (!fs.existsSync(dir)) {
    return res.json({ ok: true, files: [] });
  }
  const files = fs.readdirSync(dir).map((name) => {
    const stat = fs.statSync(path.join(dir, name));
    return { name, size: stat.size, mtime: stat.mtime.toISOString() };
  });
  res.json({ ok: true, files });
});

app.use("/api/server", serverApi);

// 3. Xanix SSR + client app
app.use(serve);

app.use((_req, res) => {
  res.status(404).send("Not Found");
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
