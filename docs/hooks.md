# Lifecycle Hooks (`Model` & `config.hooks`)

Xansql supports lifecycle hooks both **per-model** (methods on your `Model` subclass) and **globally** (in `config.hooks`), plus low-level SQL hooks.

---

## Model Hooks

Available lifecycle pairs:
- `beforeFind` / `afterFind` — covers `find`, `findOne`, `findById`, `paginate`
- `beforeAggregate` / `afterAggregate` — covers `aggregate`, `count`, `exists`, `min`, `max`, `sum`, `avg`
- `beforeCreate` / `afterCreate`
- `beforeUpdate` / `afterUpdate`
- `beforeDelete` / `afterDelete`

Execution order for every operation:
1. `config.hooks.before*`
2. `model.before*`
3. Query / Mutation execution
4. `model.after*`
5. `config.hooks.after*`

```ts
import { Model, XQL } from "xansql";

export class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name(),
    slug: XQL.slug(),
    password: XQL.password(),
    deletedAt: XQL.date().nullable(),
  };

  beforeCreate(args: any) {
    const items = Array.isArray(args.data) ? args.data : [args.data];
    for (const item of items) {
      item.slug ??= item.name.toLowerCase().replace(/\s+/g, "-");
    }
  }

  beforeFind(args: any) {
    args.where = args.where
      ? { AND: [args.where, { deletedAt: null }] }
      : { deletedAt: null };
  }

  afterFind(results: any[]) {
    return results.map(({ password, ...rest }) => rest);
  }
}
```

### Hook Context (`ctx`)

Every model hook receives `(argsOrResults, ..., ctx)` where:
```ts
type XansqlModelHookContext = {
  db: Xansql;
  model: string; // e.g. "UserSchema"
  table: string; // e.g. "users"
  action:
    | "find" | "findOne" | "findById" | "paginate"
    | "aggregate" | "exists" | "count" | "min" | "max" | "sum" | "avg"
    | "create" | "update" | "delete";
  shard?: string | number;
};
```

- `beforeFind` / `beforeAggregate` run **before** cache key lookup.
- `afterFind` / `afterAggregate` run **after** field `.transform()` and **before** caching.
- Mutation hooks run inside the mutation transaction when `transaction !== false`, so throwing inside a hook rolls back cleanly.

---

## Global `config.hooks` & SQL Hooks

```ts
const db = new Xansql({
  dialect,
  hooks: {
    // Low-level SQL hooks
    beforeQuery: async (sql, params) => {
      // optionally return modified SQL string
    },
    afterQuery: async (sql, result, params) => {
      return result;
    },
    onError: async (error, sql, params) => {
      console.error("Query failed:", error);
    },
    onReplicaSyncError: async ({ error, sql, params, replicaIndex }) => {
      console.error(`Replica ${replicaIndex} sync failed:`, error);
    },

    // Global model hooks (run across all registered models)
    beforeFind: (args, ctx) => args,
    afterFind: (results, args, ctx) => results,
    beforeCreate: (args, ctx) => args,
    afterCreate: (results, args, ctx) => results,
  },
});
```
