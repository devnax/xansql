# Exporting Data (`Model.export()`)

`Model.export()` exports filtered, sorted, relation-joined, and schema-transformed table data into `csv`, `tsv`, `json`, `ndjson`, or `sql`, always returning a standard Web `Response`.

- **Default (`trigger: true`):**
  - On the **server**, returns a downloadable `Response` with `Content-Type` and `Content-Disposition: attachment; filename="..."` — ideal for returning directly from Next.js App Router, Hono, Remix, or Fetch route handlers.
  - On the **client** (`httpseal` bridge), automatically triggers a browser file download via `Blob` + `<a download>` and resolves to the same Web `Response`.
- **Inspect / Custom Handling (`trigger: false`):**
  - Skips automatic browser download and returns a JSON `Response` on both server and client so you can read `{ data, format, mimeType, filename, count }` via `await res.json()`.

---

## Quick Examples

### 1. Server Route Handler (Next.js App Router / Fetch)

```ts
// app/api/users/export/route.ts
import { UserModel } from "@/xansql/main";

export async function GET() {
  return await UserModel.export({
    format: "csv",
    where: { active: true },
    select: {
      id: true,
      name: true,
      email: true,
      company: { name: true },
    },
    headers: {
      "company.name": "Company",
      email: "Email Address",
    },
    order: { id: "asc" },
    bom: true,
  });
}
```

### 2. Browser Client Auto-Download (`httpseal` Bridge)

```ts
// Calling on the client automatically downloads "users.csv" (trigger: true by default)
const res = await UserModel.export({
  format: "csv",
  where: { role: "admin" },
  select: { id: true, name: true, email: true },
});

console.log("Exported rows:", res.headers.get("X-Export-Count"));
```

### 3. Read Payload via `res.json()` (`trigger: false`)

```ts
const res = await UserModel.export({
  format: "csv",
  filename: "admins-report.csv",
  where: { role: "admin" },
  select: { id: true, name: true },
  bom: true,
  trigger: false,
});

const payload = await res.json();
// payload => {
//   data: "\uFEFFid,name\n1,Alice",
//   format: "csv",
//   mimeType: "text/csv; charset=utf-8",
//   filename: "admins-report.csv",
//   count: 1
// }
```

---

## Supported Formats

| Format | MIME Type | Extension | Notes |
|---|---|---|---|
| `"csv"` *(default)* | `text/csv; charset=utf-8` | `.csv` | RFC 4180 quoting; flattens nested relation/object fields (`company.name`); supports `headers`, `delimiter`, `bom` |
| `"tsv"` | `text/tab-separated-values; charset=utf-8` | `.tsv` | Tab-delimited tabular output (`"\t"` default delimiter); supports `headers` & `bom` |
| `"json"` | `application/json; charset=utf-8` | `.json` | JSON array retaining nested objects/relations; set `pretty: true` for indented formatting |
| `"ndjson"` | `application/x-ndjson; charset=utf-8` | `.ndjson` | Newline-delimited JSON objects (one row per line) |
| `"sql"` | `application/sql; charset=utf-8` | `.sql` | Dialect-specific `INSERT INTO ... VALUES (...);` statements with safe literal escaping |

---

## Options Reference (`ExportArgs`)

`Model.export()` accepts all [`FindArgs`](./queries.md#read-options-reference) options (except `realtime`) plus export-specific options:

| Option | Type | Default | Description |
|---|---|---|---|
| `format` | `"csv" \| "tsv" \| "json" \| "ndjson" \| "sql"` | `"csv"` | Output serialization format |
| `trigger` | `boolean` | `true` | `true`: return downloadable file `Response` and auto-download in browser; `false`: skip download & return JSON `ExportPayload` `Response` |
| `headers` | `Record<string, string>` | `undefined` | Custom CSV/TSV header labels mapped by column or dot path (e.g. `{ "company.name": "Company" }`) |
| `batchSize` | `number` | `500` | Number of rows fetched per internal SQL batch query |
| `bom` | `boolean` | `false` | Prepend UTF-8 BOM (`\uFEFF`) for `"csv"` / `"tsv"` so Excel opens UTF-8 characters cleanly |
| `delimiter` | `string` | `","` (`csv`) / `"\t"` (`tsv`) | Custom column delimiter string |
| `pretty` | `boolean` | `false` | Format `"json"` output with 2-space indentation |
| `filename` | `string` | `` `${table}.${ext}` `` | Filename used in `Content-Disposition`, `X-Export-Filename`, browser download, and `ExportPayload` |
| `where`, `select`, `order`, `limit`, `distinct`, `group` | — | — | Standard `FindArgs` query clauses |
| `shard`, `primary`, `transform`, `debug` | — | — | Standard execution options (reads use replicas by default unless `primary: true`) |

---

## Response Headers & `ExportPayload`

### Response Headers when `trigger: true` (default)
- `Content-Type`: Format MIME type (e.g. `text/csv; charset=utf-8`)
- `Content-Disposition`: `attachment; filename="<sanitized-filename>"`
- `X-Export-Format`: Format name (`csv`, `tsv`, `json`, `ndjson`, `sql`)
- `X-Export-Filename`: Sanitized export filename
- `X-Export-Count`: Number of exported rows as a string

### JSON Body (`ExportPayload`) when `trigger: false`
- `Content-Type`: `application/json; charset=utf-8` (no `Content-Disposition` attachment header)
- Body parsed by `await res.json()`:

```ts
export type ExportPayload = {
  data: string;
  format: "csv" | "tsv" | "json" | "ndjson" | "sql";
  mimeType: string;
  filename: string;
  count: number;
};
```

---

## Relations, Transforms, Hooks & Bridge Security

- **Nested Relations (`csv` / `tsv` vs `json` / `sql`):**
  - Tabular formats (`csv`, `tsv`) flatten nested `XQL.one(...)` relations and `XQL.object(...)` columns using dot paths (`company.name`), while arrays and JSON values are serialized cleanly.
  - Even if `0` rows match, `csv` and `tsv` still emit a header line derived from `headers`, `select`, or scalar schema columns.
  - `sql` exports scalar columns and extracts the referenced foreign-key ID when a nested `XQL.one(...)` object is selected.
- **Schema Transforms & Sensitive Fields:** Fields with `.transform(() => undefined)` (such as `XQL.password().transform(() => undefined)`) are automatically excluded from exports unless `{ transform: false }` is passed.
- **Lifecycle Hooks:** Runs `beforeFind` and `afterFind` with `ctx.action === "export"` so tenant scoping or redaction hooks apply automatically.
- **Bridge Authorization (`bridge.authorized`):** Over the `httpseal` bridge, export executes server-side via RPC action `"export"`, passing `meta = { model, action: "export", args }` to `bridge.authorized` before running queries.
- **Shards & Read Replicas:** Honors `{ shard }`, `db.withShard()`, and routes reads to healthy replicas automatically unless `{ primary: true }` is passed.
