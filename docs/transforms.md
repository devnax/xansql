# Schema-Level Result Transforms (`.transform()`)

Attach `.transform((value, row) => nextValue)` directly to any `XQL` field to transform query outputs consistently across every read (`find`, `findOne`, `findById`, `paginate`, nested relations, and `create`/`update`/`delete` return payloads) while keeping input types (`create`, `update`, `where`, `order`) unchanged.

---

## Basic Usage

```ts
import { Model, XQL } from "xansql";

export class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().transform((v) => v.trim().toUpperCase()),
    email: XQL.email(),
    // Returning `undefined` removes the key completely from output objects
    password: XQL.password().transform(() => undefined),
    // Format file storage keys as CDN URLs
    avatar: XQL.photo().transform((key) => `https://cdn.example.com/${key}`),
    // Row context access via second argument
    label: XQL.string().transform((v, row) => `${v} (${row.email})`),
    // Convert Date -> ISO string in API responses
    createdAt: XQL.createdAt().transform((d) => d.toISOString()),
  };
}
```

---

## Key Behaviors

### 1. Chaining & `.nullable()`

- Multiple `.transform()` calls execute sequentially, with each callback receiving the previous transformer's return type:
  ```ts
  tagLength: XQL.string()
    .transform((s) => s.trim())
    .transform((s) => s.length), // inferred output type: number
  ```
- Combine with `.nullable()`:
  ```ts
  bio: XQL.string()
    .nullable()
    .transform((v) => (v ? v.trim() : "N/A")),
  ```

### 2. Deep Nested Relations

Transforms run **after** foreign-key and primary-key matching during relation hydration, so parent/child matching works reliably even if `id` or foreign keys have `.transform()` attached:

```ts
const posts = await PostModel.find({
  select: {
    id: true,
    title: true,
    author: {
      id: true,
      name: true,
      avatar: true,
      password: true, // omitted automatically because transformer returns undefined
    },
  },
});
```

### 3. Recursive Composite Fields

Composite schemas (`XQL.object`, `XQL.array`, `XQL.record`, `XQL.tuple`) transform nested field schemas first before invoking any outer `.transform()` attached to the composite field itself:

```ts
profile: XQL.object({
  handle: XQL.string().transform((s) => `@${s}`),
  avatar: XQL.photo().transform((k) => `https://cdn.example.com/${k}`),
}),
tags: XQL.array(XQL.string().transform((t) => t.toLowerCase())),
scores: XQL.record(
  XQL.string().transform((k) => k.toUpperCase()),
  XQL.number().transform((n) => n * 10),
),
coords: XQL.tuple([
  XQL.number().transform((n) => Number(n.toFixed(1))),
  XQL.string().transform((s) => s.trim()),
] as const),
```

### 4. Opting Out Per Query (`transform: false`)

Pass `transform: false` to receive the raw parsed DB values (`Date` instances, unmasked strings, raw file keys) recursively across top-level rows and relations:

```ts
const rawUser = await UserModel.findById(1, { transform: false });
const rawPosts = await PostModel.find({
  transform: false,
  select: { id: true, author: { password: true, avatar: true } },
});
```

### 5. File Cleanup & Hook Ordering

- Internal primary-key and file-cleanup queries inside `UpdateExecutor` and `DeleteExecutor` run with `transform: false`, so transforming `XQL.photo()` or `XQL.file()` into a CDN URL does not break deleting the raw file key from disk/storage.
- Field `.transform()` runs before `afterFind` hooks and before results are saved to `XansqlCache`.
- TypeScript separates write vs. read inference via `InferField` (write/where/order) and `InferOutputField` (`FindResult`).
