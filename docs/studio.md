# Xansql Studio (`xql studio`)

Xansql Studio is a local browser-based visual database console built right into the CLI — with **zero extra runtime dependencies**.

```bash
npx xql studio [db]
# or:
npx xansql studio [db]
```

---

## Launching Studio

```bash
# Launch for single database (or interactive database picker) and open browser
npx xql studio main

# Custom port, pre-selected shard, or skip auto-opening browser
npx xql studio main --port 5555 --shard eu --no-open
```

| Flag | Default | Description |
|---|---|---|
| `-p, --port <number>` | `4567` | Local port to bind on `127.0.0.1` |
| `--shard <key>` | default dialect | Pre-selected shard key in Studio UI |
| `--no-open` | `false` | Print URL in terminal without launching the browser |

---

## Features Inside Studio

1. **Sidebar Navigation (`Models`, `ER Diagram`, `Migrations`, `Caches`, `Logs`, `Configs`):**
   - **Models:** Lists registered Xansql Models (`User`, `Post`, etc.) with live row counts and quick shortcuts to **DATA** and **Schema**.
   - **ER Diagram:** Full interactive visual canvas with draggable model cards, SVG Bezier relationship curves (`N:1`, `onDelete` actions), edge highlighting, pan/zoom, **Auto Layout**, **Fit View**, and **Export SVG**.
   - **Migrations:** Two-pane master-detail view — select any `.sql` migration file or **Live Schema Push Diff** on the left to inspect its syntax-highlighted SQL on the right and run **Push Schema**.
   - **Caches:** Inspect cache configuration (adapter, TTL, max entries) and run granular `db.purgeCache()` operations (**Purge All**, **Purge Expired Only**, **Purge by Model/Table**, **Purge by Tag**, **Purge by Key**).
   - **Logs:** Browse executed SQL & Xansql queries (`find`, custom `sql`, mutations, cache purge) and click **Execute SQL** on any logged SQL query to inspect results in Table or JSON view.
   - **Configs (pinned at bottom):** View full diagnostics for `dialect`, `tablePrefix`, `idleTimeout`, `shards`, `file`, `realtime`, `bridge`, **Read Replicas** health (**Sync Replicas**), and per-model registered **Hooks** & `transform()` indicators.
2. **Data Browser, Live SQL Editor & Xansql Code Drawer:**
   - **Live SQL Code Editor:** Full-bleed syntax-highlighted SQL editor directly above the table with line numbers, `Tab` indentation, `Reset` button, and `Ctrl+Enter` execution. Dynamically reflects active filters, search, multi-column sorting, and pagination, or runs custom SQL directly in the grid.
   - **Table / JSON View Switch & Xansql Code Drawer (`Code`):** Toggle query/table results between the visual grid (`Table`) and syntax-highlighted `JSON` view, and click the `</> Code` icon in the toolbar to open the right-side **Xansql Code Drawer** showing the copyable Xansql ORM code for the active query (including translated custom SQL).
   - Paginated row grid with live search (preserving focus while typing), multi-column sorting (`↑1`, `↓2`), column visibility picker (`Columns`), and **Column Filter Popover** (click any column funnel icon for `=`, `!=`, `contains`, `startsWith`, `>`, `>=`, `<`, `<=`, `is NULL`, `is NOT NULL` filters).
   - Colored value pills for booleans, enums, JSON/objects/arrays, and muted `(NULL)` values, plus Light/Dark theme switcher and **Command Palette (`Ctrl+K` / `Cmd+K`)**.
   - **Double-click any cell** for instant inline editing (`Enter` saves, `Esc` cancels), click the `>` chevron to inspect a row & `XQL.many` children with copyable `findById(...)` code, or click **Edit** / **+ New Row** in the right-side drawer with a live-updating `create(...)` / `update(...)` Xansql code snippet (including **file upload / replace / clear** inputs for `XQL.file()` columns).
   - **+ New Row**, **Edit**, bulk **Delete**, **Mock / Seed**, **Import (CSV / JSON)** (with table-aware placeholders), and **Export (`CSV`, `TSV`, `JSON`, `NDJSON`, `SQL`)**.

---

## Security

- Binds strictly to `127.0.0.1` (localhost only).
- Protects all Studio endpoints with a per-session random `24`-byte token (`?token=...` -> `HttpOnly; SameSite=Strict` cookie + `x-studio-token` header).
- Press `Ctrl+C` in the terminal to shut down the Studio HTTP server and cleanly `db.close()` all dialect connections.
