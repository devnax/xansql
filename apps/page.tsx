import React, { useEffect, useMemo, useState } from "react";
import { PostModel, UserMetaModel, UserModel } from "../xansql/main/index";
import {
  CATEGORIES,
  FEATURE_TESTS,
  clearPlaygroundData,
  seedSampleDataset,
  type FeatureCategory,
  type FeatureTest,
  type PlaygroundContext,
} from "./playground/catalog";

type LogEntry = {
  id: string;
  testId: string;
  title: string;
  category: string;
  ok: boolean;
  ms: number;
  time: string;
  output: unknown;
};

type CardStatus = {
  ok: boolean;
  ms: number;
  note: string;
};

const page = () => {
  const [activeCategory, setActiveCategory] = useState<
    "All" | FeatureCategory
  >("All");
  const [filterText, setFilterText] = useState("");
  const [runningId, setRunningId] = useState<string | null>(null);
  const [busyGlobal, setBusyGlobal] = useState(false);

  const [users, setUsers] = useState<any[]>([]);
  const [counts, setCounts] = useState({
    users: 0,
    posts: 0,
    metas: 0,
    uploads: 0,
  });

  // Shared interactive playground parameters
  const [sampleUserId, setSampleUserId] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("50%");
  const [pageNumber, setPageNumber] = useState("1");
  const [perPage, setPerPage] = useState("2");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState("");
  const [sqlText, setSqlText] = useState(
    "SELECT id, name, email, role FROM users ORDER BY id ASC;",
  );

  const [cardStatuses, setCardStatuses] = useState<Record<string, CardStatus>>(
    {},
  );
  const [logs, setLogs] = useState<LogEntry[]>([]);

  async function refreshOverview() {
    try {
      const [uList, pCount, mCount, uploadsRes] = await Promise.all([
        UserModel.find({
          select: { id: true, name: true, role: true },
          order: { id: "asc" },
        }),
        PostModel.count(),
        UserMetaModel.count(),
        fetch("/api/server/uploads")
          .then((r) => r.json())
          .catch(() => ({ files: [] })),
      ]);

      setUsers(uList);
      if (!sampleUserId && uList[0]) {
        setSampleUserId(String(uList[0].id));
      } else if (
        sampleUserId &&
        !uList.some((u) => String(u.id) === sampleUserId)
      ) {
        setSampleUserId(uList[0] ? String(uList[0].id) : "");
      }

      setCounts({
        users: uList.length,
        posts: pCount,
        metas: mCount,
        uploads: Array.isArray(uploadsRes?.files) ? uploadsRes.files.length : 0,
      });
    } catch (err) {
      pushLog({
        testId: "refresh",
        title: "Refresh Overview",
        category: "Setup",
        ok: false,
        ms: 0,
        output: { error: err instanceof Error ? err.message : String(err) },
      });
    }
  }

  useEffect(() => {
    refreshOverview();
  }, []);

  function buildContext(): PlaygroundContext {
    return {
      sampleUserId: sampleUserId ? Number(sampleUserId) : null,
      samplePostId: null,
      searchTerm,
      pageNumber: Math.max(1, Number(pageNumber) || 1),
      perPage: Math.max(1, Number(perPage) || 2),
      selectedFile,
      uploadedFileId,
      sqlText,
      setUploadedFileId,
    };
  }

  function pushLog(entry: Omit<LogEntry, "id" | "time">) {
    setLogs((prev) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random()}`,
        time: new Date().toLocaleTimeString(),
      },
      ...prev.slice(0, 49),
    ]);
  }

  async function runSingleTest(test: FeatureTest) {
    setRunningId(test.id);
    const t0 = performance.now();
    try {
      const result = await test.run(buildContext());
      const ms = Math.round(performance.now() - t0);
      const ok = !test.expectsError;
      const note = test.expectsError
        ? "Unexpected success (expected error)"
        : "Passed";
      setCardStatuses((prev) => ({
        ...prev,
        [test.id]: { ok, ms, note },
      }));
      pushLog({
        testId: test.id,
        title: test.title,
        category: test.category,
        ok,
        ms,
        output: result,
      });
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      const message = err instanceof Error ? err.message : String(err);
      const ok = Boolean(test.expectsError);
      const note = test.expectsError
        ? "Caught expected error"
        : "Failed";
      setCardStatuses((prev) => ({
        ...prev,
        [test.id]: { ok, ms, note },
      }));
      pushLog({
        testId: test.id,
        title: test.title,
        category: test.category,
        ok,
        ms,
        output: test.expectsError
          ? { expectedError: message }
          : { error: message },
      });
    } finally {
      setRunningId(null);
      await refreshOverview();
    }
  }

  async function handleSeed() {
    setBusyGlobal(true);
    const t0 = performance.now();
    try {
      const res = await seedSampleDataset();
      const ms = Math.round(performance.now() - t0);
      pushLog({
        testId: "seed",
        title: "Seed Sample Dataset",
        category: "Setup",
        ok: true,
        ms,
        output: res,
      });
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      pushLog({
        testId: "seed",
        title: "Seed Sample Dataset",
        category: "Setup",
        ok: false,
        ms,
        output: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      setBusyGlobal(false);
      await refreshOverview();
    }
  }

  async function handleClear() {
    setBusyGlobal(true);
    const t0 = performance.now();
    try {
      const res = await clearPlaygroundData();
      const ms = Math.round(performance.now() - t0);
      setCardStatuses({});
      pushLog({
        testId: "clear",
        title: "Clear Playground Data",
        category: "Setup",
        ok: true,
        ms,
        output: res,
      });
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      pushLog({
        testId: "clear",
        title: "Clear Playground Data",
        category: "Setup",
        ok: false,
        ms,
        output: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      setBusyGlobal(false);
      await refreshOverview();
    }
  }

  const visibleTests = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return FEATURE_TESTS.filter((test) => {
      if (activeCategory !== "All" && test.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        test.title.toLowerCase().includes(q) ||
        test.description.toLowerCase().includes(q) ||
        test.code.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, filterText]);

  const statusSummary = useMemo(() => {
    const vals = Object.values(cardStatuses);
    return {
      passed: vals.filter((v) => v.ok).length,
      failed: vals.filter((v) => !v.ok).length,
    };
  }, [cardStatuses]);

  return (
    <div>
      <header className="header">
        <div className="title">
          <h1>Xansql Interactive Feature Playground</h1>
          <p>
            Test every ORM feature individually over the encrypted{" "}
            <code>httpseal</code> RPC bridge and Express server routes.
          </p>
        </div>

        <div className="mode-switch">
          <button
            className="btn btn-green"
            disabled={busyGlobal || Boolean(runningId)}
            onClick={handleSeed}
          >
            Seed Sample Data
          </button>
          <button
            className="btn btn-red"
            disabled={busyGlobal || Boolean(runningId)}
            onClick={handleClear}
          >
            Clear Data
          </button>
          <button
            className="btn"
            disabled={busyGlobal}
            onClick={refreshOverview}
          >
            Refresh Counts
          </button>
        </div>
      </header>

      <section className="stats">
        <div className="stat">
          <div className="stat-label">Users</div>
          <div className="stat-val">{counts.users}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Posts</div>
          <div className="stat-val">{counts.posts}</div>
        </div>
        <div className="stat">
          <div className="stat-label">User Metas</div>
          <div className="stat-val">{counts.metas}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Disk Uploads</div>
          <div className="stat-val">{counts.uploads}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Passed Checks</div>
          <div className="stat-val" style={{ color: "var(--green)" }}>
            {statusSummary.passed}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Failed Checks</div>
          <div className="stat-val" style={{ color: "var(--red)" }}>
            {statusSummary.failed}
          </div>
        </div>
      </section>

      <section className="toolbar">
        <div className="field">
          <label>Target User (findById / update)</label>
          <select
            value={sampleUserId}
            onChange={(e) => setSampleUserId(e.target.value)}
          >
            <option value="">Auto-pick / create</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                #{u.id} {u.name} ({u.role})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Where Search Term (contains)</label>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="50%"
          />
        </div>

        <div className="field">
          <label>Paginate (page / perpage)</label>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              type="number"
              min={1}
              value={pageNumber}
              onChange={(e) => setPageNumber(e.target.value)}
            />
            <input
              type="number"
              min={1}
              value={perPage}
              onChange={(e) => setPerPage(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label>
            Test File{" "}
            {uploadedFileId ? `(id: ${uploadedFileId.slice(0, 8)}...)` : ""}
          </label>
          <input
            type="file"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
        </div>

        <div className="field">
          <label>Server SQL Inspector Query</label>
          <input
            type="text"
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Filter Playground Cards</label>
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search features..."
          />
        </div>
      </section>

      <nav className="tabs">
        <button
          className={`tab ${activeCategory === "All" ? "tab-active" : ""}`}
          onClick={() => setActiveCategory("All")}
        >
          All ({FEATURE_TESTS.length})
        </button>
        {CATEGORIES.map((cat) => {
          const count = FEATURE_TESTS.filter((t) => t.category === cat).length;
          return (
            <button
              key={cat}
              className={`tab ${activeCategory === cat ? "tab-active" : ""}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat} ({count})
            </button>
          );
        })}
      </nav>

      <div className="playground-layout">
        <div className="feature-grid">
          {visibleTests.map((test) => {
            const st = cardStatuses[test.id];
            const isRunning = runningId === test.id;
            return (
              <article key={test.id} className="card feature-card">
                <div className="feature-head">
                  <div>
                    <span className="badge badge-cyan">{test.category}</span>
                    {test.expectsError && (
                      <span className="badge badge-amber">Expects Error</span>
                    )}
                  </div>
                  {st && (
                    <span
                      className={`badge ${st.ok ? "badge-green" : "badge-red"}`}
                    >
                      {st.ok ? "PASS" : "FAIL"} • {st.ms}ms
                    </span>
                  )}
                </div>

                <h3>{test.title}</h3>
                <p className="feature-desc">{test.description}</p>
                <pre className="code-box">{test.code}</pre>

                <div className="feature-footer">
                  <span className="muted">
                    {st ? st.note : "Ready to run"}
                  </span>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={busyGlobal || Boolean(runningId)}
                    onClick={() => runSingleTest(test)}
                  >
                    {isRunning ? "Running..." : "Run Feature"}
                  </button>
                </div>
              </article>
            );
          })}
          {visibleTests.length === 0 && (
            <div className="card muted">
              No feature tests match "{filterText}".
            </div>
          )}
        </div>

        <aside className="card inspector">
          <div className="feature-head">
            <h2 style={{ margin: 0, fontSize: 16 }}>Live Result Inspector</h2>
            <button
              className="btn btn-sm"
              disabled={logs.length === 0}
              onClick={() => setLogs([])}
            >
              Clear Logs
            </button>
          </div>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Click <strong>Run Feature</strong> on any card to inspect its live
            output and execution time.
          </p>

          <div className="log-list">
            {logs.map((entry) => (
              <div key={entry.id} className="log-item">
                <div className="log-head">
                  <div>
                    <span
                      className={`badge ${entry.ok ? "badge-green" : "badge-red"}`}
                    >
                      {entry.ok ? "OK" : "ERR"}
                    </span>
                    <strong>{entry.title}</strong>
                  </div>
                  <span className="muted">
                    {entry.ms}ms • {entry.time}
                  </span>
                </div>
                <pre>{JSON.stringify(entry.output, null, 2)}</pre>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="muted" style={{ paddingTop: 8 }}>
                No features executed yet. Try clicking{" "}
                <strong>Seed Sample Data</strong> first, then run any feature
                card.
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default page;
