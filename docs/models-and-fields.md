# Models & `XQL` Fields

Define schemas by extending `Model` and registering them on a `Xansql` instance with `db.model(SchemaClass)`.

---

## Defining a Model

```ts
import Xansql, { Model, XQL } from "xansql";
import SqliteDialect from "xansql/dialect/Sqlite";

export class ProductSchema extends Model {
  table = "products";
  schema = {
    id: XQL.id(),
    sku: XQL.slug().unique(),
    title: XQL.title(),
    description: XQL.description().nullable(),
    price: XQL.amount(),
    stock: XQL.number().int().min(0).default(0),
    status: XQL.status(["draft", "active", "archived"] as const).default("draft"),
    cover: XQL.photo(5 * 1024 * 1024).nullable(),
    tags: XQL.array(XQL.string().max(32)).max(10).default([]),
    specs: XQL.object({
      weightGrams: XQL.number().positive(),
      dimensions: XQL.tuple([XQL.number(), XQL.number(), XQL.number()] as const),
    }).nullable(),
    metadata: XQL.metadata().default({}),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}

const db = new Xansql({ dialect: SqliteDialect("./shop.sqlite") });
export const ProductModel = db.model(ProductSchema);
```

- When `config.tablePrefix` is set (e.g. `"shop_"`), `ProductModel.table` resolves to `"shop_products"`.
- Full TypeScript types (`CreateDataInput`, `UpdateDataInput`, `WhereArgs`, `SelectArgs`, `FindResult`, `PaginateResult`, `AggregateResult`) are inferred directly from `schema`.

---

## Common Field Modifiers

Every `XQL` field builder supports:

| Modifier | Purpose |
|---|---|
| `.nullable()` | Allows `null` in DB, widens TypeScript type to `T \| null`, and makes the field optional in `create()` |
| `.default(value \| fn)` | Uses static value or generator function on `create()` when omitted; makes the field optional in `create()` |
| `.unique()` | Emits SQL `UNIQUE` constraint during migrations/push |
| `.index()` | Emits database `INDEX` on the column |
| `.transform((val, row) => next)` | Transforms read output values while keeping write input types raw ([transforms.md](./transforms.md)) |
| `.seed(source)` | Configures `@faker-js/faker` alias/path (`"name"`, `"location.city"`), array of choices, or generator `(faker, index) => value` for `xansql seed` |

---

## Core `XQL` Types

| Builder | TS Write Type | Validators / Options |
|---|---|---|
| `XQL.id()` | `number` (optional on create) | Auto-increment primary key (`SERIAL` / `AUTO_INCREMENT` / `INTEGER PRIMARY KEY AUTOINCREMENT`) |
| `XQL.string(maxLen?)` | `string` | `.min(n)`, `.max(n)`, `.length(n)`, `.regex(pattern, msgOrFn?)` |
| `XQL.number()` | `number` | `.int()`, `.float()`, `.decimal(precision, scale)`, `.min(v)`, `.max(v)`, `.positive()` |
| `XQL.boolean()` | `boolean` | Native boolean in Postgres/MySQL, integer `0`/`1` in SQLite |
| `XQL.date()` | `Date` | `.now()`, `.onUpdate()`, `.min(date)`, `.max(date)` |
| `XQL.enum(values)` | `T[number]` | Pass `as const` tuple (e.g. `XQL.enum(["a", "b"] as const)`) |
| `XQL.json<T>()` | `T` | Validates JSON serializability and parses JSON automatically on read |
| `XQL.binary()` | `Uint8Array` | `.maxSize(bytes)` — accepts `Uint8Array` or `Buffer` |
| `XQL.file(maxSizeBytes?)` | `File` | `.maxSize(bytes)`, `.mime(types[])` — uploads via `httpseal` and stores string key |

---

## Structured JSON Types

Structured JSON columns validate nested shapes on writes and apply nested `.transform()` callbacks recursively on reads:

```ts
schema = {
  id: XQL.id(),
  address: XQL.object({
    street: XQL.string().min(1),
    city: XQL.string().min(1),
    zip: XQL.string().length(5),
  }),
  scores: XQL.record(XQL.string(), XQL.number().min(0).max(100)),
  roles: XQL.array(XQL.enum(["read", "write", "admin"] as const)).min(1),
  point: XQL.tuple([XQL.number(), XQL.number()] as const),
  extra: XQL.union([XQL.string(), XQL.number(), XQL.boolean()] as const),
};
```

| Builder | TS Type | Description / Options |
|---|---|---|
| `XQL.object(shape)` | `{ ... }` | Fixed key/value schema with recursive validation & transforms |
| `XQL.record(key?, value)` | `Record<K, V>` | Typed key-value map (`XQL.record(valueSchema)` defaults key to string) |
| `XQL.array(item)` | `T[]` | Supports `.min(len)`, `.max(len)`, `.length(exactLen)` |
| `XQL.tuple(items)` | `[A, B, ...]` | Fixed-length heterogeneous tuple |
| `XQL.union(types)` | `A \| B \| ...` | Matches the first valid member schema |

---

## Built-in Semantic Presets

| Preset | Definition / Built-in Rules |
|---|---|
| `XQL.uuid()` | Validated UUID string |
| `XQL.email()` | Validated email string |
| `XQL.url()` | Validated HTTP/HTTPS URL string |
| `XQL.slug()` | Lowercase URL slug format |
| `XQL.name()` | Name string with format validation |
| `XQL.username()` | Username string format validation |
| `XQL.password(strong?)` | `XQL.string().min(8).max(128)`; pass `true` (or call `.strong()`) to require uppercase, lowercase, digit, and symbol |
| `XQL.phone()` | Phone number format validation |
| `XQL.ip()` | IPv4 / IPv6 format validation |
| `XQL.photo(maxBytes = 2MB)` | `XQL.file(maxBytes).mime(["image/jpeg", "image/png", "image/webp", "image/gif"])` |
| `XQL.title()` | `XQL.string().min(1).max(200)` |
| `XQL.description()` | `XQL.string().max(1000)` |
| `XQL.token(length = 64)` | `XQL.string().length(length).unique().index()` |
| `XQL.amount()` | `XQL.number().decimal(12, 2).positive()` |
| `XQL.gender()` | `XQL.enum(["male", "female", "other"] as const).index()` |
| `XQL.status(values)` | `XQL.enum(values).index()` |
| `XQL.role(values)` | `XQL.enum(values).index()` |
| `XQL.metadata()` | `XQL.record(XQL.string(), XQL.union([XQL.string(), XQL.number(), XQL.boolean(), XQL.date()]))` |
| `XQL.key()` | `XQL.string().max(100).index()` |
| `XQL.value()` | `XQL.string().max(1000)` |
| `XQL.createdAt()` | `XQL.date().now()` |
| `XQL.updatedAt()` | `XQL.date().now().onUpdate()` (automatically updated on `Model.update()`) |
