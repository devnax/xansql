# Schema-Driven Seeding (`XQL.*.seed()` & `xansql seed`)

Xansql generates realistic fake rows directly from your `Model` schemas and `XQL` validation rules using `@faker-js/faker` — with **no standalone seed boilerplate files** required.

---

## Prerequisites

Install `@faker-js/faker` as a dev dependency (lazy-loaded only by the CLI seed command):

```bash
npm install -D @faker-js/faker
```

---

## 1. Annotate Fields with `.seed(...)` (Optional)

Every `XQL` field supports `.seed(source)`:

```ts
import { Model, XQL } from "xansql";

export class OrganizationSchema extends Model {
  table = "organizations";
  schema = {
    id: XQL.id(),
    name: XQL.string().min(2).max(80).seed("company").unique(),
    slug: XQL.slug().unique(),
  };
}

export class EmployeeSchema extends Model {
  table = "employees";
  schema = {
    id: XQL.id(),
    fullName: XQL.string().min(2).seed("name"),                    // short alias
    city: XQL.string().nullable().seed("location.city"),           // Faker dotted path
    tier: XQL.string().seed(["starter", "pro", "enterprise"] as const), // pick from array
    code: XQL.string().seed((_faker, i) => `EMP-${100 + i}`).unique(), // custom function
    price: XQL.number().positive().seed("commerce.price"),         // auto-coerced to number
    email: XQL.email(),                                            // auto-inferred preset
    phone: XQL.phone(),                                            // auto-inferred preset
    password: XQL.password(true),                                  // satisfies strong() rules
    org: XQL.one(OrganizationSchema),                              // auto-linked / auto-seeded FK
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}
```

### Supported `.seed(source)` Forms
1. **Friendly aliases** (strings): `"name"`, `"fullName"`, `"firstName"`, `"lastName"`, `"email"`, `"username"`, `"password"`, `"phone"`, `"url"`, `"avatar"`, `"image"`, `"slug"`, `"uuid"`, `"ip"`, `"city"`, `"country"`, `"address"`, `"zip"`, `"company"`, `"jobTitle"`, `"title"`, `"description"`, `"paragraph"`, `"sentence"`, `"word"`, `"price"`, `"amount"`, `"token"`, `"date"`, `"pastDate"`, `"futureDate"`, `"boolean"`.
2. **Any `@faker-js/faker` dotted method path:** e.g. `"person.fullName"`, `"location.city"`, `"commerce.productName"`, `"commerce.price"`, `"lorem.sentence"`, `"lorem.paragraph"`.
3. **Static choice array:** e.g. `["starter", "pro", "enterprise"] as const` — picks one random item per row.
4. **Custom generator callback:** `(faker, index) => value | Promise<value>` receiving the Faker instance and `0`-based row index.

---

## 2. Running the CLI (`xansql seed` / `xql seed`)

Both `xansql` and the `xql` shorthand binary are available:

### Interactive Mode
Prompts you to **select a registered table** from `db.models`, then prompts for **how many rows to seed** (default `10`):

```bash
npx xansql seed main
# or with shorthand binary:
npx xql seed main
```

### Non-Interactive Flags

```bash
# Seed 50 rows into the "users" table (or "UserSchema" / "User")
npx xansql seed main --model users --count 50

# Reproducible seed + reset existing rows + target shard "eu"
npx xansql seed main -m employees -c 25 --seed 42 --reset --shard eu
```

| Flag | Description |
|---|---|
| `-m, --model <name>` | Model class name (`UserSchema` / `User`) or table name (`users`) |
| `-c, --count <number>` | Positive integer row count to generate and insert |
| `--seed <number>` | Deterministic Faker seed number (`faker.seed(n)`) |
| `--reset` | Delete existing rows in the target table before seeding |
| `--shard <key>` | Route seeding queries and inserts to a specific shard |

---

## 3. Automatic Inference, Constraints & Relations

When `.seed(...)` is omitted, the generator infers valid values automatically:

- **Semantic presets:** `XQL.email()`, `XQL.uuid()`, `XQL.url()`, `XQL.slug()`, `XQL.name()`, `XQL.username()`, `XQL.password(strong?)`, `XQL.phone()`, `XQL.ip()`, `XQL.photo()`, `XQL.file()`, `XQL.binary()`, `XQL.enum()`, `XQL.boolean()`, `XQL.date()`, `XQL.number()`.
- **String column heuristics:** Matches column names (`email`, `firstName`, `lastName`, `name`, `city`, `country`, `address`, `phone`, `title`, `description`/`bio`, `company`, `url`/`link`) or falls back to random words.
- **Composite JSON fields:** Recursively populates `XQL.object()`, `XQL.record()`, `XQL.array()`, `XQL.tuple()`, `XQL.union()`, and `XQL.json()`.
- **Validation constraints:** Automatically respects `min`/`max`/`length` on strings and arrays, `min`/`max`/`int`/`decimal` on numbers, `minDate`/`maxDate` on dates, and strong-password regex rules on `XQL.password(true)`.
- **Uniqueness:** Columns marked `.unique()` track existing DB rows plus newly generated batch values and append unique suffixes/retry so inserts don't collide.
- **Relations (`XQL.one()`):**
  - Picks random existing primary keys from the parent table.
  - If a required (non-nullable) parent table is empty, automatically seeds parent rows first (up to 5 parent rows per missing parent table). Nullable `XQL.one()` fields fall back to `null` when the parent table is empty.
- **Batched `model.create()`:** Inserts rows in batches of 50 through `model.create()` so Xansql validation, defaults, hooks, cache invalidation, and replica sync all run normally.
