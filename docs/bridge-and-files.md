# Encrypted Browser Bridge & File Storage

Xansql integrates `httpseal` so client/browser applications can use the exact same `Model` API while executing all SQL safely on the server over encrypted RPC calls — with **no raw SQL ever accepted from browsers**.

---

## Shared Client & Server Configuration

Guard server-only `dialect` and secrets with `typeof window === "undefined"`:

```ts
import Xansql, { Model, XQL } from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

export class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    cover: XQL.photo(5 * 1024 * 1024), // max 5 MB image
  };
}

export const db = new Xansql({
  ...(typeof window === "undefined"
    ? {
        dialect: SqliteDialect("./app.sqlite"),
        file: "./uploads",
      }
    : {}),
  bridge: {
    basepath: "/xansql",
    engine: "sqlite",
    authorized: async (ctx, meta) => {
      // Optional server auth check receiving request Context and RPC metadata
      return true;
    },
  },
});

export const PostModel = db.model(PostSchema);
```

---

## Mounting `db.serve(request)` on the Server

Mount `db.serve(request)` on your server framework (Next.js App Router, Express, Bun, Hono, etc.) **before** JSON body parsers consume the encrypted payload:

```ts
// Next.js App Router: app/xansql/[...route]/route.ts
export async function GET(req: Request) {
  return db.serve(req);
}

export async function POST(req: Request) {
  return db.serve(req);
}

export async function DELETE(req: Request) {
  return db.serve(req);
}
```

### Authorization Metadata (`bridge.authorized`)

When `authorized` is provided:
- `meta` contains `{ model, action, args }` for `/rpc` calls (`find`, `findOne`, `findById`, `aggregate`, `paginate`, `export`, `exists`, `count`, `min`, `max`, `sum`, `avg`, `create`, `update`, `delete`, `subscribe`, `unsubscribe`).
- Return `false` to reject with HTTP `403 Forbidden`.

---

## Chunked File Uploads (`XQL.file`, `XQL.photo`)

Configure `file` as a directory path (using `httpseal` disk storage) or custom `FileHooks`:

```ts
// Browser or server: pass a standard `File` object on create/update
await PostModel.create({
  data: {
    title: "Launch",
    cover: selectedFileFromInput,
  },
});
```

- On the client bridge, `Model.create()` and `Model.update()` validate fields client-side first, chunk-upload `File` values via `httpseal`, and persist the returned file key.
- If a write fails or rolls back after file upload, uploaded files are automatically cleaned up.
- When updating a file column with a new `File` or deleting a record, old file references are automatically deleted from storage (using raw untransformed keys even when `.transform()` formats file URLs on read).
