import React, { useEffect, useState } from "react";
import db, { PostModel, UserMetaModel, UserModel } from "../xansql/main/index";

type Mode = "bridge" | "server";

type LogEntry = {
  id: number;
  time: string;
  mode: "CLIENT BRIDGE" | "SERVER ROUTE";
  action: string;
  ok: boolean;
  ms: number;
  payload: unknown;
};

const ROLES = ["admin", "editor", "viewer"] as const;
const STATUSES = ["draft", "published", "archived"] as const;

const page = () => {
  const [mode, setMode] = useState<Mode>("bridge");
  const [loading, setLoading] = useState(false);

  const [users, setUsers] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [metas, setMetas] = useState<any[]>([]);
  const [uploads, setUploads] = useState<any[]>([]);
  const [aggregates, setAggregates] = useState<any>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // User form state
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uRole, setURole] = useState<(typeof ROLES)[number]>("viewer");
  const [uAge, setUAge] = useState("24");
  const [uActive, setUActive] = useState(true);
  const [uCreator, setUCreator] = useState("");
  const [uMetaKey, setUMetaKey] = useState("");
  const [uMetaVal, setUMetaVal] = useState("");
  const [uAvatar, setUAvatar] = useState<File | null>(null);

  // Post form state
  const [pTitle, setPTitle] = useState("");
  const [pBody, setPBody] = useState("");
  const [pStatus, setPStatus] =
    useState<(typeof STATUSES)[number]>("published");
  const [pViews, setPViews] = useState("10");
  const [pRating, setPRating] = useState("4.8");
  const [pTags, setPTags] = useState("xansql, demo");
  const [pAuthor, setPAuthor] = useState("");
  const [pCover, setPCover] = useState<File | null>(null);

  // Post filter state
  const [searchTitle, setSearchTitle] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Meta form state
  const [mUser, setMUser] = useState("");
  const [mKey, setMKey] = useState("theme");
  const [mVal, setMVal] = useState("dark");

  // Standalone file + SQL inspector state
  const [testFile, setTestFile] = useState<File | null>(null);
  const [lastFileId, setLastFileId] = useState("");
  const [sqlText, setSqlText] = useState(
    "SELECT id, name, email, role FROM users ORDER BY id ASC;",
  );

  const pushLog = (
    source: "CLIENT BRIDGE" | "SERVER ROUTE",
    action: string,
    ok: boolean,
    ms: number,
    payload: unknown,
  ) => {
    setLogs((prev) => [
      {
        id: Date.now() + Math.random(),
        time: new Date().toLocaleTimeString(),
        mode: source,
        action,
        ok,
        ms: Math.round(ms),
        payload,
      },
      ...prev.slice(0, 29),
    ]);
  };

  async function runAction<T>(
    action: string,
    fn: () => Promise<T>,
    overrideSource?: "CLIENT BRIDGE" | "SERVER ROUTE",
  ): Promise<T | null> {
    const source =
      overrideSource ?? (mode === "bridge" ? "CLIENT BRIDGE" : "SERVER ROUTE");
    const t0 = performance.now();
    setLoading(true);
    try {
      const result = await fn();
      pushLog(source, action, true, performance.now() - t0, result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      pushLog(source, action, false, performance.now() - t0, { error: msg });
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function fetchUploads() {
    try {
      const r = await fetch("/api/server/uploads");
      const j = await r.json();
      if (j.ok) setUploads(j.files ?? []);
    } catch {
      // ignore
    }
  }

  async function refreshAll(activeMode: Mode = mode) {
    const t0 = performance.now();
    setLoading(true);
    try {
      if (activeMode === "bridge") {
        const postWhere: any = {};
        if (searchTitle.trim()) {
          postWhere.title = { contains: searchTitle.trim() };
        }
        if (filterStatus) {
          postWhere.status = filterStatus;
        }

        const [uRows, pRows, mRows, pAgg] = await Promise.all([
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
              posts: { id: true, title: true, status: true },
            },
            order: { id: "asc", posts: { id: "desc" } },
          }),
          PostModel.find({
            where: Object.keys(postWhere).length ? postWhere : undefined,
            select: {
              id: true,
              title: true,
              body: true,
              status: true,
              views: true,
              rating: true,
              tags: true,
              cover: true,
              author: { id: true, name: true, role: true },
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
          PostModel.aggregate({
            select: {
              views: {
                count: true,
                sum: true,
                avg: true,
                min: true,
                max: true,
              },
              rating: { avg: true },
            },
          }),
        ]);

        setUsers(uRows);
        setPosts(pRows);
        setMetas(mRows);
        setAggregates(pAgg[0] ?? null);
        if (!pAuthor && uRows[0]) setPAuthor(String(uRows[0].id));
        if (!mUser && uRows[0]) setMUser(String(uRows[0].id));
        pushLog(
          "CLIENT BRIDGE",
          "refreshAll (find + aggregate)",
          true,
          performance.now() - t0,
          {
            users: uRows.length,
            posts: pRows.length,
            metas: mRows.length,
            aggregates: pAgg[0] ?? null,
          },
        );
      } else {
        const res = await fetch("/api/server/overview");
        const data = await res.json();
        if (!res.ok || !data.ok)
          throw new Error(data.error ?? "Server overview failed");
        setUsers(data.users ?? []);
        setPosts(data.posts ?? []);
        setMetas(data.metas ?? []);
        setAggregates(data.aggregates ?? null);
        if (!pAuthor && data.users?.[0]) setPAuthor(String(data.users[0].id));
        if (!mUser && data.users?.[0]) setMUser(String(data.users[0].id));
        pushLog(
          "SERVER ROUTE",
          "GET /api/server/overview",
          true,
          performance.now() - t0,
          {
            engine: data.engine,
            counts: data.counts,
            aggregates: data.aggregates,
          },
        );
      }
      await fetchUploads();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      pushLog(
        activeMode === "bridge" ? "CLIENT BRIDGE" : "SERVER ROUTE",
        "refreshAll",
        false,
        performance.now() - t0,
        { error: msg },
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll("bridge");
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await runAction("Create User", async () => {
      const payload: any = {
        name: uName,
        email: uEmail,
        role: uRole,
        active: uActive,
        age: uAge ? Number(uAge) : null,
        creator: uCreator ? Number(uCreator) : null,
      };
      if (uMetaKey.trim() && uMetaVal.trim()) {
        payload.metas = [{ key: uMetaKey.trim(), value: uMetaVal.trim() }];
      }
      if (mode === "bridge") {
        if (uAvatar) payload.avatar = uAvatar;
        return await UserModel.create({
          data: payload,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            avatar: true,
            creator: { id: true, name: true },
            metas: { id: true, key: true, value: true },
          },
        });
      }
      const r = await fetch("/api/server/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error ?? "Create user failed");
      return j;
    });
    if (res) {
      setUName("");
      setUEmail("");
      setUMetaKey("");
      setUMetaVal("");
      setUAvatar(null);
      await refreshAll();
    }
  }

  async function handleToggleActive(user: any) {
    await runAction(`Update User #${user.id} active`, async () => {
      if (mode === "bridge") {
        return await UserModel.update({
          where: { id: user.id },
          data: { active: !user.active },
        });
      }
      const r = await fetch(`/api/server/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !user.active }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    await refreshAll();
  }

  async function handleCycleRole(user: any) {
    const nextRole = ROLES[(ROLES.indexOf(user.role) + 1) % ROLES.length];
    await runAction(`Update User #${user.id} role -> ${nextRole}`, async () => {
      if (mode === "bridge") {
        return await UserModel.update({
          where: { id: user.id },
          data: { role: nextRole },
        });
      }
      const r = await fetch(`/api/server/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    await refreshAll();
  }

  async function handleDeleteUser(id: number) {
    await runAction(`Delete User #${id}`, async () => {
      if (mode === "bridge") {
        return await UserModel.delete({ where: { id } });
      }
      const r = await fetch(`/api/server/users/${id}`, { method: "DELETE" });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    await refreshAll();
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    const res = await runAction("Create Post", async () => {
      const tags = pTags
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const payload: any = {
        title: pTitle,
        body: pBody || null,
        status: pStatus,
        views: Number(pViews || 0),
        rating: pRating ? Number(pRating) : null,
        tags,
        author: Number(pAuthor),
      };
      if (mode === "bridge") {
        if (pCover) payload.cover = pCover;
        return await PostModel.create({
          data: payload,
          select: {
            id: true,
            title: true,
            status: true,
            views: true,
            rating: true,
            tags: true,
            cover: true,
            author: { id: true, name: true },
          },
        });
      }
      const r = await fetch("/api/server/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    if (res) {
      setPTitle("");
      setPBody("");
      setPCover(null);
      await refreshAll();
    }
  }

  async function handleAddViews(post: any) {
    await runAction(`Post #${post.id} views +10`, async () => {
      const views = Number(post.views ?? 0) + 10;
      if (mode === "bridge") {
        return await PostModel.update({
          where: { id: post.id },
          data: { views },
        });
      }
      const r = await fetch(`/api/server/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ views }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    await refreshAll();
  }

  async function handleDeletePost(id: number) {
    await runAction(`Delete Post #${id}`, async () => {
      if (mode === "bridge") {
        return await PostModel.delete({ where: { id } });
      }
      const r = await fetch(`/api/server/posts/${id}`, { method: "DELETE" });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error);
      return j;
    });
    await refreshAll();
  }

  async function handleCreateMeta(e: React.FormEvent) {
    e.preventDefault();
    const res = await runAction(
      "Create UserMeta (Bridge)",
      async () => {
        return await UserMetaModel.create({
          data: { key: mKey, value: mVal, user: Number(mUser) },
        });
      },
      "CLIENT BRIDGE",
    );
    if (res) {
      await refreshAll();
    }
  }

  async function handleDeleteMeta(id: number) {
    await runAction(
      `Delete Meta #${id} (Bridge)`,
      async () => {
        return await UserMetaModel.delete({ where: { id } });
      },
      "CLIENT BRIDGE",
    );
    await refreshAll();
  }

  async function handleUploadStandalone() {
    if (!testFile) return;
    const id = await runAction(
      `db.uploadFile("${testFile.name}")`,
      async () => await db.uploadFile(testFile),
      "CLIENT BRIDGE",
    );
    if (id) {
      setLastFileId(id);
      await fetchUploads();
    }
  }

  async function handleDeleteStandalone() {
    if (!lastFileId) return;
    await runAction(
      `db.deleteFile("${lastFileId}")`,
      async () => {
        await db.deleteFile(lastFileId);
        return { deleted: lastFileId };
      },
      "CLIENT BRIDGE",
    );
    setLastFileId("");
    await fetchUploads();
  }

  async function handleTxTest(txMode: "rollback" | "commit") {
    await runAction(
      `POST /api/server/tx-test (${txMode})`,
      async () => {
        const r = await fetch("/api/server/tx-test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: txMode }),
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error);
        return j;
      },
      "SERVER ROUTE",
    );
    await refreshAll();
  }

  async function handleRunSql() {
    await runAction(
      "POST /api/server/query",
      async () => {
        const r = await fetch("/api/server/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sql: sqlText }),
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error);
        return j.result;
      },
      "SERVER ROUTE",
    );
  }

  return (
    <div>
      <header className="header">
        <div className="title">
          <h1>Xansql Main DB Visual Tester</h1>
          <p>
            Active Execution Mode:{" "}
            <strong>
              {mode === "bridge"
                ? "Client Bridge -> /xansql (httpseal encrypted browser ORM)"
                : "Server API -> /api/server/* (Express server-side ORM)"}
            </strong>
          </p>
        </div>

        <div className="mode-switch">
          <button
            className={`btn ${mode === "bridge" ? "btn-primary" : ""}`}
            onClick={() => {
              setMode("bridge");
              refreshAll("bridge");
            }}
          >
            Client Bridge Mode
          </button>
          <button
            className={`btn ${mode === "server" ? "btn-primary" : ""}`}
            onClick={() => {
              setMode("server");
              refreshAll("server");
            }}
          >
            Server API Mode
          </button>
          <button
            className="btn"
            disabled={loading}
            onClick={() => refreshAll()}
          >
            {loading ? "Loading..." : "Refresh All"}
          </button>
        </div>
      </header>

      <section className="stats">
        <div className="stat">
          <div className="stat-label">Users</div>
          <div className="stat-val">{users.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Posts</div>
          <div className="stat-val">{posts.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">User Metas</div>
          <div className="stat-val">{metas.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Sum Views</div>
          <div className="stat-val">{aggregates?.sum_views ?? 0}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Avg Rating</div>
          <div className="stat-val">
            {aggregates?.avg_rating
              ? Number(aggregates.avg_rating).toFixed(2)
              : "-"}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Disk Uploads</div>
          <div className="stat-val">{uploads.length}</div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>
            <span>Users + Relations (Creator, Metas, Posts)</span>
            <span className="badge badge-cyan">
              {mode === "bridge" ? "Bridge" : "Server"}
            </span>
          </h2>

          <form onSubmit={handleCreateUser}>
            <div className="form-grid">
              <div className="field">
                <label>Name</label>
                <input
                  type="text"
                  required
                  placeholder="Nadia Khan"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Email (unique)</label>
                <input
                  type="email"
                  required
                  placeholder="nadia@xansql.dev"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Role</label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as any)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Age</label>
                <input
                  type="number"
                  value={uAge}
                  onChange={(e) => setUAge(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Creator (Self FK)</label>
                <select
                  value={uCreator}
                  onChange={(e) => setUCreator(e.target.value)}
                >
                  <option value="">None (null)</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      #{u.id} {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Nested Meta Key / Value</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    type="text"
                    placeholder="key"
                    value={uMetaKey}
                    onChange={(e) => setUMetaKey(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="value"
                    value={uMetaVal}
                    onChange={(e) => setUMetaVal(e.target.value)}
                  />
                </div>
              </div>
              {mode === "bridge" && (
                <div className="field">
                  <label>Avatar (XQL.photo)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setUAvatar(e.target.files?.[0] ?? null)}
                  />
                </div>
              )}
              <div className="field" style={{ justifyContent: "flex-end" }}>
                <label
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <input
                    type="checkbox"
                    checked={uActive}
                    onChange={(e) => setUActive(e.target.checked)}
                  />
                  Active
                </label>
              </div>
            </div>

            <div className="row-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                Create User
              </button>
              <button
                type="button"
                className="btn btn-amber btn-sm"
                onClick={() =>
                  runAction(
                    "Validation Test: Invalid Email",
                    () =>
                      UserModel.create({
                        data: { name: "Bad", email: "not-an-email" },
                      }),
                    "CLIENT BRIDGE",
                  )
                }
              >
                Test Invalid Email
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  runAction(
                    "Paginate Users (page 1, perpage 2)",
                    () =>
                      UserModel.paginate({
                        page: 1,
                        perpage: 2,
                        order: { id: "asc" },
                      }),
                    "CLIENT BRIDGE",
                  )
                }
              >
                Test Paginate
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  runAction(
                    "OR + Exists Check",
                    async () => ({
                      hasAdmin: await UserModel.exists({ role: "admin" }),
                      matched: await UserModel.find({
                        where: { OR: [{ role: "admin" }, { active: false }] },
                        select: {
                          id: true,
                          name: true,
                          role: true,
                          active: true,
                        },
                      }),
                    }),
                    "CLIENT BRIDGE",
                  )
                }
              >
                Test OR &amp; Exists
              </button>
            </div>
          </form>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role / Active</th>
                  <th>Relations</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>
                        #{u.id} {u.name}
                      </strong>
                      <div className="muted">{u.email}</div>
                      {u.age !== null && (
                        <span className="badge">age {u.age}</span>
                      )}
                      {u.avatar && (
                        <span className="badge badge-cyan">
                          avatar:{u.avatar.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="badge">{u.role}</span>
                      <span
                        className={`badge ${u.active ? "badge-green" : "badge-red"}`}
                      >
                        {u.active ? "active" : "inactive"}
                      </span>
                    </td>
                    <td>
                      {u.creator && (
                        <div className="muted">creator: {u.creator.name}</div>
                      )}
                      <div className="muted">
                        created: {u.creators?.length ?? 0} | posts:{" "}
                        {u.posts?.length ?? 0}
                      </div>
                      {(u.metas ?? []).map((m: any) => (
                        <span key={m.id} className="badge">
                          {m.key}={m.value}
                        </span>
                      ))}
                    </td>
                    <td>
                      <div
                        style={{ display: "flex", gap: 4, flexWrap: "wrap" }}
                      >
                        <button
                          className="btn btn-sm"
                          onClick={() => handleToggleActive(u)}
                        >
                          Toggle
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => handleCycleRole(u)}
                        >
                          Role
                        </button>
                        <button
                          className="btn btn-red btn-sm"
                          onClick={() => handleDeleteUser(u.id)}
                        >
                          Del
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>
            <span>Posts (Arrays, Float, Enums, File, Filters)</span>
            <span className="badge badge-cyan">
              {mode === "bridge" ? "Bridge" : "Server"}
            </span>
          </h2>

          <form onSubmit={handleCreatePost}>
            <div className="form-grid">
              <div className="field">
                <label>Title</label>
                <input
                  type="text"
                  required
                  placeholder="My Xansql Post"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Author (FK)</label>
                <select
                  required
                  value={pAuthor}
                  onChange={(e) => setPAuthor(e.target.value)}
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      #{u.id} {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Status</label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as any)}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Views</label>
                <input
                  type="number"
                  value={pViews}
                  onChange={(e) => setPViews(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Rating (float)</label>
                <input
                  type="text"
                  value={pRating}
                  onChange={(e) => setPRating(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Tags (comma separated)</label>
                <input
                  type="text"
                  value={pTags}
                  onChange={(e) => setPTags(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Body</label>
                <input
                  type="text"
                  placeholder="Optional post content..."
                  value={pBody}
                  onChange={(e) => setPBody(e.target.value)}
                />
              </div>
              {mode === "bridge" && (
                <div className="field">
                  <label>Cover (XQL.file)</label>
                  <input
                    type="file"
                    onChange={(e) => setPCover(e.target.files?.[0] ?? null)}
                  />
                </div>
              )}
            </div>

            <div className="row-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || users.length === 0}
              >
                Create Post
              </button>
              <input
                type="text"
                style={{ width: 170 }}
                placeholder="Filter title (contains)..."
                value={searchTitle}
                onChange={(e) => setSearchTitle(e.target.value)}
              />
              <select
                style={{ width: 130 }}
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => refreshAll("bridge")}
              >
                Apply Bridge Filter
              </button>
            </div>
          </form>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Metrics &amp; Tags</th>
                  <th>Author</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>
                        #{p.id} {p.title}
                      </strong>
                      {p.body && <div className="muted">{p.body}</div>}
                      {p.cover && (
                        <span className="badge badge-cyan">
                          cover:{p.cover.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="badge">{p.status}</span>
                      <span className="badge">{p.views} views</span>
                      {p.rating !== null && (
                        <span className="badge">★ {p.rating}</span>
                      )}
                      <div>
                        {(Array.isArray(p.tags) ? p.tags : []).map(
                          (t: string, idx: number) => (
                            <span key={idx} className="badge badge-cyan">
                              #{t}
                            </span>
                          ),
                        )}
                      </div>
                    </td>
                    <td>{p.author?.name ?? "-"}</td>
                    <td>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          className="btn btn-sm"
                          onClick={() => handleAddViews(p)}
                        >
                          +10
                        </button>
                        <button
                          className="btn btn-red btn-sm"
                          onClick={() => handleDeletePost(p.id)}
                        >
                          Del
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {posts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No posts match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>
            <span>
              Server Execution Routes, Transactions &amp; SQL Inspector
            </span>
            <span className="badge badge-green">Express Server</span>
          </h2>

          <div className="row-actions">
            <button
              className="btn btn-amber"
              onClick={() => handleTxTest("rollback")}
            >
              Run Server Tx Rollback Test
            </button>
            <button
              className="btn btn-green"
              onClick={() => handleTxTest("commit")}
            >
              Run Server Tx Commit Test
            </button>
            <button
              className="btn"
              onClick={() =>
                runAction(
                  "GET /api/server/overview",
                  async () => {
                    const r = await fetch("/api/server/overview");
                    return r.json();
                  },
                  "SERVER ROUTE",
                )
              }
            >
              Test /api/server/overview
            </button>
          </div>

          <div className="field" style={{ marginBottom: 8 }}>
            <label>Read-only SQL via /api/server/query</label>
            <textarea
              rows={2}
              value={sqlText}
              onChange={(e) => setSqlText(e.target.value)}
            />
          </div>

          <div className="row-actions">
            <button className="btn btn-primary btn-sm" onClick={handleRunSql}>
              Execute SQL
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setSqlText("SELECT * FROM _xansql_migrations;")}
            >
              Migrations
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setSqlText('PRAGMA table_info("posts");')}
            >
              Posts Schema
            </button>
          </div>

          <hr style={{ borderColor: "var(--border)", margin: "14px 0" }} />

          <h2 style={{ marginBottom: 8 }}>
            <span>Bridge File Upload &amp; User Metas</span>
            <span className="badge badge-cyan">httpseal</span>
          </h2>

          <div className="row-actions">
            <input
              type="file"
              onChange={(e) => setTestFile(e.target.files?.[0] ?? null)}
            />
            <button
              className="btn btn-sm btn-primary"
              disabled={!testFile}
              onClick={handleUploadStandalone}
            >
              db.uploadFile()
            </button>
            <button
              className="btn btn-sm btn-red"
              disabled={!lastFileId}
              onClick={handleDeleteStandalone}
            >
              db.deleteFile({lastFileId ? lastFileId.slice(0, 8) : ""})
            </button>
          </div>

          <form onSubmit={handleCreateMeta} className="row-actions">
            <select
              style={{ width: 150 }}
              value={mUser}
              onChange={(e) => setMUser(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  #{u.id} {u.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              style={{ width: 110 }}
              placeholder="key"
              value={mKey}
              onChange={(e) => setMKey(e.target.value)}
            />
            <input
              type="text"
              style={{ width: 130 }}
              placeholder="value"
              value={mVal}
              onChange={(e) => setMVal(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-sm"
              disabled={users.length === 0}
            >
              Add Meta
            </button>
          </form>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {metas.map((m) => (
              <span key={m.id} className="badge">
                {m.user?.name}: {m.key}={m.value}{" "}
                <button
                  type="button"
                  onClick={() => handleDeleteMeta(m.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#fca5a5",
                    cursor: "pointer",
                    padding: "0 2px",
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>
            <span>Live Execution Log</span>
            <button className="btn btn-sm" onClick={() => setLogs([])}>
              Clear Logs
            </button>
          </h2>
          <div className="log-list">
            {logs.map((entry) => (
              <div key={entry.id} className="log-item">
                <div className="log-head">
                  <div>
                    <span
                      className={`badge ${
                        entry.mode === "CLIENT BRIDGE"
                          ? "badge-cyan"
                          : "badge-green"
                      }`}
                    >
                      {entry.mode}
                    </span>
                    <strong>{entry.action}</strong>
                  </div>
                  <div>
                    <span
                      className={`badge ${entry.ok ? "badge-green" : "badge-red"}`}
                    >
                      {entry.ok ? "OK" : "ERR"}
                    </span>
                    <span className="muted">
                      {entry.ms}ms • {entry.time}
                    </span>
                  </div>
                </div>
                <pre>{JSON.stringify(entry.payload, null, 2)}</pre>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="muted">No actions recorded yet.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default page;
