# Relations

Xansql models relationships declaratively with `XQL.one(...)` (foreign key / belongs-to) and `XQL.many(...)` (has-many reverse collection).

---

## Defining `one` & `many` Relations

```ts
import { Model, XQL } from "xansql";

export class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    posts: XQL.many(PostSchema, "author"), // "author" matches column on PostSchema
  };
}

export class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
  };
}
```

Self-referential relations work the same way:

```ts
export class EmployeeSchema extends Model {
  table = "employees";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    manager: XQL.one(EmployeeSchema).nullable(),
    reports: XQL.many(EmployeeSchema, "manager"),
  };
}
```

---

## Referential Actions (`onDelete`, `onUpdate`)

`XQL.one(...)` accepts SQL referential actions enforced both in generated DDL and during `Model.delete()`:

- `"CASCADE"` — Deletes child rows referencing deleted parent rows.
- `"SET NULL"` — Sets child foreign keys to `NULL` (default for `.nullable()` relations).
- `"RESTRICT"` — Prevents deleting referenced parent rows.
- `"NO ACTION"` — Leaves child rows untouched by ORM cascade.

```ts
author: XQL.one(UserSchema).onDelete("CASCADE").onUpdate("CASCADE"),
reviewer: XQL.one(UserSchema).nullable().onDelete("SET NULL"),
```

---

## Querying Relations

### Nested `select`

Select nested relation columns to any depth; TypeScript narrows the return object automatically:

```ts
const users = await UserModel.find({
  select: {
    id: true,
    name: true,
    posts: {
      id: true,
      title: true,
    },
  },
});
```

Passing `true` for a relation (`posts: true` or `author: true`) selects all scalar columns of the target model.

### Relational `where` (`EXISTS` Filtering)

Filter parent rows by properties on related records:

```ts
const activeAuthors = await UserModel.find({
  where: {
    posts: {
      title: { contains: "TypeScript", mode: "insensitive" },
    },
  },
});

const publishedByAdmins = await PostModel.find({
  where: {
    author: { role: { in: ["admin", "editor"] } },
  },
});
```

### Nested `order` and `limit`

Order or paginate nested `many` collections independently from parent rows:

```ts
const users = await UserModel.find({
  select: {
    id: true,
    posts: { id: true, title: true },
  },
  order: {
    id: "asc",
    posts: { id: "desc" },
  },
  limit: {
    take: 10,
    posts: { take: 5, skip: 0 },
  },
});
```

---

## Nested Writes

### Nested `create`

Create a parent row alongside child `many` records in one call (foreign keys are linked automatically):

```ts
const [user] = await UserModel.create({
  data: {
    name: "Alice",
    posts: [
      { title: "First Post" },
      { title: "Second Post" },
    ],
  },
});
```

### Nested `update`

Update child records scoped to the matched parent rows:

```ts
await UserModel.update({
  where: { id: 1 },
  data: {
    name: "Alice Updated",
    posts: {
      where: { title: { contains: "Draft" } },
      data: { title: "Published Post" },
    },
  },
});
```
