# Error Handling (`XansqlError`)

Every `Model` method throws a structured `XansqlError` (extending `Error`) so standard `try / catch` works identically on both the server and the encrypted browser bridge.

---

## Catching `XansqlError`

```ts
import { XansqlError } from "xansql";

try {
  await UserModel.create({
    data: { name: "User 123", email: "alice@example.com" },
  });
} catch (err) {
  if (err instanceof XansqlError) {
    console.error({
      message: err.message, // 'Field "name" has an invalid name format.'
      code: err.code,       // "INVALID_FORMAT"
      model: err.model,     // "UserSchema"
      table: err.table,     // "users"
      field: err.field,     // "name"
      action: err.action,   // "create"
      dbCode: err.dbCode,   // SQLite / MySQL / Postgres error code if thrown by DB
      cause: err.cause,     // Underlying driver error
    });
  }
}
```

---

## `XansqlError` Properties

| Property | Type | Description |
|---|---|---|
| `message` | `string` | Human-readable validation or database error message |
| `code` | `XansqlErrorCode \| string` | Structured Xansql error code |
| `model` | `string \| undefined` | Model class name (e.g. `"UserSchema"`) |
| `table` | `string \| undefined` | Database table name (e.g. `"users"`) |
| `field` | `string \| undefined` | Offending schema field / path (e.g. `"email"`, `"profile.url"`) |
| `action` | `string \| undefined` | Operation (`"find"`, `"create"`, `"update"`, `"delete"`, `"subscribe"`, etc.) |
| `value` | `unknown` | Optional failing value |
| `dbCode` | `string \| number \| undefined` | Native SQL driver code (e.g. `SQLITE_CONSTRAINT_UNIQUE`, `ER_DUP_ENTRY`, `23505`) |

---

## Error Codes (`XansqlErrorCode`)

- `REQUIRED_FIELD` — Non-nullable field without default omitted on `create`
- `NULL_NOT_ALLOWED` — `null` supplied to a non-nullable field
- `INVALID_TYPE` — Wrong runtime type (`string`, `number`, `Date`, `boolean`, `File`, `Uint8Array`, etc.)
- `INVALID_FORMAT` — Regex or preset format check failed (`email`, `url`, `slug`, `name`, `uuid`, `ip`, `phone`, `password`, etc.)
- `INVALID_RANGE` — Numeric/string/array/file size bounds exceeded (`min`, `max`, `length`, `maxSize`)
- `INVALID_VALUE` — Enum mismatch or MIME type mismatch
- `VALIDATION_ERROR` — General validation error
- `UNKNOWN_COLUMN` — Unknown column or invalid path referenced in `select`/`where`/`order`/`data`
- `INVALID_RELATION` — Malformed or unknown relation target
- `INVALID_ARGS` — Missing or invalid query arguments
- `QUERY_ERROR` — SQL execution failure from database driver
- `BRIDGE_ERROR` — Bridge client/server communication failure
- `CONFIG_ERROR` — Invalid or missing `XansqlConfig` setting (e.g. realtime or dialect missing)
- `REPLICA_ERROR` — Read replica sync / strictSync / engine mismatch error
- `SHARD_ERROR` — Invalid shard operation (such as switching shards inside an active transaction)
- `SHARD_NOT_FOUND` — Shard key does not match any node or resolver
- `XANSQL_ERROR` — Fallback internal error code

---

## Server & Browser Parity

1. On the client bridge, `create()` and `update()` run XQL schema validation locally before uploading files or sending `/rpc`.
2. Any server-side validation, hook, unique-constraint, or database error thrown during `/rpc` is serialized via `serializeBridgeError` and reconstructed into a matching `XansqlError` instance in the browser.
