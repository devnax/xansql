# Xansql CLI

The `xansql` CLI (also available via the `xql` shorthand binary once installed, e.g. `xql seed`) manages multi-database setups under `./xansql` (customizable via `--dir`), schema scaffolding, diff-based migrations with rollback, Faker seeding, read replica sync, and cache purging.

---

## Global Options

| Flag | Description |
|---|---|
| `--db <name>` | Target a specific database under `--dir` |
| `--dir <path>` | Custom xansql root directory (default: `./xansql`) |

---

## Commands

### `xansql init [db]`

Initialize `./xansql/<db>` with `config.ts`, `index.ts`, optional starter model, and `migrations/`.

In interactive TTY mode, `init` prompts for:
1. Database name and dialect (`sqlite` | `mysql` | `postgres`) + connection details
2. Optional `tablePrefix`
3. Multi-select feature menu:
   - **Browser Bridge & File Uploads** (`bridge.basepath`, `file` uploads directory)
   - **Query Caching** (`built-in`, `MemoryCacheAdapter`, `FileCacheAdapter`, or `RedisCacheAdapter`)
   - **Realtime Updates** (`SSE` or `WebSocket` + optional port)
   - **Auto Idle Close** (`idleTimeout` in ms)
   - **Dynamic Sharding** (shard keys + `exact` or `hash` strategy)
   - **Read Replicas** (replica count + `round-robin` / `random`)
   - **Lifecycle Hooks** (`beforeQuery`, `afterQuery`, `beforeFind`, `afterFind`, `onError`)
   - **Debug Query Logging** (`debug: true`)
4. Optional starter schema model

Non-interactive flags:
```bash
npx xansql init app \
  --dialect postgres \
  --prefix app_ \
  --cache file \
  --realtime sse \
  --idle-timeout 900000 \
  --shards us,eu \
  --shard-strategy exact \
  --replicas 1 \
  --hooks \
  --debug \
  --bridge /xansql \
  --uploads ./uploads \
  --model User \
  --yes
```

Flags: `--dialect <sqlite|mysql|postgres>`, `--prefix <prefix>`, `--bridge [basepath]`, `--uploads <dir>`, `--cache [built-in|memory|file|redis]`, `--realtime [sse|ws]`, `--ws-port <port>`, `--idle-timeout <ms>`, `--shards [keys]`, `--shard-strategy <exact|hash>`, `--replicas [count]`, `--hooks`, `--debug`, `--model <name>`, `--overwrite`, `-y, --yes`.

---

### `xansql list`

List all initialized databases found under `--dir`.

```bash
npx xansql list
```

---

### `xansql status [db]`

Verify database connectivity (`SELECT 1`), list registered models, and summarize active features (`replicas`, `shards`, `cache`, `realtime`, `idleTimeout`, `bridge`).

```bash
npx xansql status main
npx xansql status main --shard us
```

---

### `xansql make:model <name> [db]`

Scaffold a new `Model` class in `./xansql/<db>/schemas/<Name>Schema.ts`.

```bash
npx xansql make:model Post main
```

---

### `xansql push [db]`

Inspect live database tables/columns and apply non-destructive schema sync directly without generating migration files.

```bash
npx xansql push main
npx xansql push main --shard eu
```

---

### `xansql migrate [db]`

Diff registered models against `migrations/_snapshot.json` (generating `-- up` and `-- down` sections), apply pending `.sql` migrations inside transactions, and update `_snapshot.json` only after success.

```bash
npx xansql migrate main --name create_posts
npx xansql migrate main --status         # show applied/pending migrations
npx xansql migrate main --rollback       # rollback latest migration & generate down file
npx xansql migrate main --force          # drop tables & re-run all migrations
npx xansql migrate main --shard eu       # run against shard "eu"
```

---

### `xansql seed [db]`

Interactively prompt for a registered table and row count, then seed realistic rows via `@faker-js/faker` (respecting `XQL.*.seed(...)` hints, field constraints/presets, and `XQL.one(...)` parent relations).

```bash
# Interactive prompt (select table -> enter row count)
npx xansql seed main

# Direct non-interactive flags
npx xansql seed main --model users --count 50
npx xansql seed main -m posts -c 25 --seed 42 --reset --shard us
```

Flags: `-m, --model <name>`, `-c, --count <number>`, `--seed <number>`, `--reset`, `--shard <key>`.

---

### `xansql query "<sql>" [db]`

Execute raw SQL directly against a database or shard.

```bash
npx xansql query "SELECT * FROM users LIMIT 10" main
npx xansql query "SELECT count(*) AS cnt FROM users" main --shard us
```

---

### `xansql replica:sync [db]`

Resynchronize primary schema and data onto configured read replicas (using online SQLite backup for disk SQLite or batched copy for MySQL/PostgreSQL).

```bash
npx xansql replica:sync main
npx xansql replica:sync main --force --replica 0
```

---

### `xansql cache:purge [db]`

Manually purge query cache entries on a database.

```bash
npx xansql cache:purge main --all
npx xansql cache:purge main --expired-only
npx xansql cache:purge main --table users --shard eu
npx xansql cache:purge main --key "user:1"
npx xansql cache:purge main --tag profile
```

Flags: `-a, --all`, `-k, --key <key>`, `--tag <tag>`, `-t, --table <table>`, `--shard <key>`, `-e, --expired-only`.

---

### `xansql studio [db]` (`xql studio [db]`)

Launch the local web Studio UI ([studio.md](./studio.md)) on `127.0.0.1` to browse/edit data, inspect schema relations, run Faker seeds, export CSV/JSON/SQL, execute raw SQL, sync replicas, and purge cache.

```bash
npx xql studio main
npx xql studio main --port 5555 --shard eu --no-open
```

Flags: `-p, --port <number>` (default `4567`), `--shard <key>`, `--no-open`.
