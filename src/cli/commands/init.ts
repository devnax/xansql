import fs from "node:fs";
import path from "node:path";
import type { DialectEngine } from "../../dialect/types.js";
import {
  ensureDir,
  formatDisplayPath,
  getMigrationsDir,
  getSeedsDir,
  toSnakePlural,
} from "../utils/fs.js";
import {
  promptConfirm,
  promptIntro,
  promptMultiselect,
  promptPassword,
  promptSelect,
  promptText,
} from "../utils/prompt.js";
import {
  buildConfigTemplate,
  buildIndexTemplate,
  buildModelTemplate,
  buildSeedTemplate,
  type InitCacheAdapter,
  type InitTemplateOptions,
} from "../utils/templates.js";
import { pc, withSpinner } from "../utils/ui.js";

export type RunInitOptions = InitTemplateOptions & {
  dialect?: DialectEngine;
  starterModel?: string;
  yes?: boolean;
  overwrite?: boolean;
};

type FeatureChoice =
  | "bridge"
  | "cache"
  | "realtime"
  | "idleTimeout"
  | "shards"
  | "replicas"
  | "hooks"
  | "debug";

function validateDbName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return "Database name is required.";
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return "Use only letters, numbers, underscores, and hyphens.";
  }
  return undefined;
}

function validateModelName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return "Model name is required.";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(trimmed)) {
    return "Model name must start with a letter and use only alphanumeric/underscore characters.";
  }
  return undefined;
}

function validatePositiveInt(value: string, label: string): string | undefined {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    return `${label} must be a positive integer.`;
  }
  return undefined;
}

function defaultSqliteRelativePath(dbDir: string, dbName: string): string {
  const sqliteFile = path
    .relative(process.cwd(), path.join(dbDir, `${dbName}.sqlite`))
    .replace(/\\/g, "/");
  return sqliteFile.startsWith(".") ? sqliteFile : `./${sqliteFile}`;
}

export async function runInit(
  rootDir: string,
  dbArg?: string,
  engineOrOptions?: DialectEngine | RunInitOptions,
): Promise<void> {
  const opts: RunInitOptions =
    typeof engineOrOptions === "string"
      ? { dialect: engineOrOptions, yes: true }
      : (engineOrOptions ?? {});

  const isTty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const interactive = !opts.yes && isTty;

  let dbName = dbArg?.trim() || "main";
  let engine: DialectEngine = opts.dialect ?? "sqlite";
  let templateOpts: InitTemplateOptions = {
    sqlitePath: opts.sqlitePath,
    mysql: opts.mysql,
    postgres: opts.postgres,
    tablePrefix: opts.tablePrefix,
    bridgeBasepath: opts.bridgeBasepath,
    fileDir: opts.fileDir,
    cache: opts.cache,
    realtime: opts.realtime,
    idleTimeout: opts.idleTimeout,
    shards: opts.shards,
    replicas: opts.replicas,
    hooks: opts.hooks,
    debug: opts.debug,
    validate: opts.validate,
  };
  let starterModel = opts.starterModel;
  let overwrite = Boolean(opts.overwrite);

  if (interactive) {
    promptIntro(pc.cyan("Xansql Init"));

    if (!dbArg) {
      dbName = (
        await promptText("Database name", {
          defaultValue: "main",
          placeholder: "main",
          validate: validateDbName,
        })
      ).trim();
    } else {
      const err = validateDbName(dbName);
      if (err) throw new Error(err);
    }

    if (!opts.dialect) {
      engine = await promptSelect<DialectEngine>(
        "Select database dialect",
        [
          { label: "SQLite", value: "sqlite", hint: "Local file or :memory:" },
          { label: "MySQL", value: "mysql", hint: "mysql2/promise" },
          { label: "PostgreSQL", value: "postgres", hint: "pg" },
        ],
        "sqlite",
      );
    }

    const previewDbDir = path.join(rootDir, dbName);

    if (engine === "sqlite" && !templateOpts.sqlitePath) {
      const defSqlite = defaultSqliteRelativePath(previewDbDir, dbName);
      templateOpts.sqlitePath = (
        await promptText("SQLite file path", {
          defaultValue: defSqlite,
          placeholder: defSqlite,
        })
      ).trim();
    } else if (engine === "mysql" && !templateOpts.mysql) {
      const host = (
        await promptText("MySQL host", {
          defaultValue: "localhost",
          placeholder: "localhost",
        })
      ).trim();
      const portRaw = await promptText("MySQL port", {
        defaultValue: "3306",
        placeholder: "3306",
        validate: (v) => {
          const n = Number(v);
          return Number.isInteger(n) && n > 0 && n <= 65535
            ? undefined
            : "Enter a valid TCP port (1-65535).";
        },
      });
      const user = (
        await promptText("MySQL user", {
          defaultValue: "root",
          placeholder: "root",
        })
      ).trim();
      const password = await promptPassword(
        "MySQL password (leave blank for none)",
      );
      const database = (
        await promptText("MySQL database name", {
          defaultValue: dbName,
          placeholder: dbName,
        })
      ).trim();

      templateOpts.mysql = {
        host,
        port: Number(portRaw) || 3306,
        user,
        password,
        database,
      };
    } else if (engine === "postgres" && !templateOpts.postgres) {
      const defaultUrl = `postgres://postgres:postgres@localhost:5432/${dbName}`;
      const connectionString = (
        await promptText("PostgreSQL connection URL", {
          defaultValue: defaultUrl,
          placeholder: defaultUrl,
        })
      ).trim();
      templateOpts.postgres = { connectionString };
    }

    if (templateOpts.tablePrefix === undefined) {
      const prefix = (
        await promptText("Table prefix (optional)", {
          defaultValue: "",
          placeholder: "none",
        })
      ).trim();
      if (prefix) {
        templateOpts.tablePrefix = prefix;
      }
    }

    // Collect unconfigured optional features via a single multiselect prompt
    const availableFeatures: {
      label: string;
      value: FeatureChoice;
      hint?: string;
    }[] = [];
    if (templateOpts.bridgeBasepath === undefined) {
      availableFeatures.push({
        label: "Browser Bridge & File Uploads",
        value: "bridge",
        hint: "Encrypted httpseal RPC + uploads",
      });
    }
    if (templateOpts.cache === undefined) {
      availableFeatures.push({
        label: "Query Caching",
        value: "cache",
        hint: "LRU memory, file, or Redis adapter",
      });
    }
    if (templateOpts.realtime === undefined) {
      availableFeatures.push({
        label: "Realtime Updates",
        value: "realtime",
        hint: "SSE (default) or WebSocket buckets",
      });
    }
    if (templateOpts.idleTimeout === undefined) {
      availableFeatures.push({
        label: "Auto Idle Close",
        value: "idleTimeout",
        hint: "Close idle pools & reconnect on query",
      });
    }
    if (templateOpts.shards === undefined) {
      availableFeatures.push({
        label: "Dynamic Sharding",
        value: "shards",
        hint: "Horizontal shard routing + withShard()",
      });
    }
    if (templateOpts.replicas === undefined) {
      availableFeatures.push({
        label: "Read Replicas",
        value: "replicas",
        hint: "Read scaling + primary write sync",
      });
    }
    if (templateOpts.hooks === undefined) {
      availableFeatures.push({
        label: "Lifecycle Hooks",
        value: "hooks",
        hint: "beforeQuery, beforeFind, afterFind, onError",
      });
    }
    if (templateOpts.debug === undefined) {
      availableFeatures.push({
        label: "Debug Query Logging",
        value: "debug",
        hint: "Log SQL statements & timings",
      });
    }

    const picked = availableFeatures.length
      ? await promptMultiselect<FeatureChoice>(
          "Select optional Xansql features to configure",
          availableFeatures,
        )
      : [];
    const selected = new Set<FeatureChoice>(picked);

    if (selected.has("bridge")) {
      templateOpts.bridgeBasepath = (
        await promptText("Bridge basepath", {
          defaultValue: "/xansql",
          placeholder: "/xansql",
        })
      ).trim();
      templateOpts.fileDir = (
        await promptText("Uploads directory", {
          defaultValue: "./uploads",
          placeholder: "./uploads",
        })
      ).trim();
    }

    if (selected.has("cache")) {
      const adapter = await promptSelect<InitCacheAdapter>(
        "Select cache store",
        [
          {
            label: "Built-in Memory LRU",
            value: "built-in",
            hint: "Zero config (default)",
          },
          {
            label: "MemoryCacheAdapter",
            value: "memory",
            hint: "xansql/cache/Memory",
          },
          {
            label: "FileCacheAdapter",
            value: "file",
            hint: "xansql/cache/File",
          },
          {
            label: "RedisCacheAdapter",
            value: "redis",
            hint: "xansql/cache/Redis",
          },
        ],
        "built-in",
      );
      const ttlRaw = await promptText("Cache TTL (ms)", {
        defaultValue: "60000",
        placeholder: "60000",
        validate: (v) => validatePositiveInt(v, "Cache TTL"),
      });
      const ttl = Number(ttlRaw);

      if (adapter === "file") {
        const fileDir = (
          await promptText("Cache directory", {
            defaultValue: "./.xansql-cache",
            placeholder: "./.xansql-cache",
          })
        ).trim();
        templateOpts.cache = { adapter, ttl, fileDir };
      } else if (adapter === "redis") {
        const redisUrl = (
          await promptText("Redis URL", {
            defaultValue: "redis://127.0.0.1:6379",
            placeholder: "redis://127.0.0.1:6379",
          })
        ).trim();
        templateOpts.cache = { adapter, ttl, redisUrl };
      } else {
        const maxRaw = await promptText("Max cached entries", {
          defaultValue: "500",
          placeholder: "500",
          validate: (v) => validatePositiveInt(v, "Max entries"),
        });
        templateOpts.cache = { adapter, ttl, maxEntries: Number(maxRaw) };
      }
    }

    if (selected.has("realtime")) {
      const transport = await promptSelect<"sse" | "ws">(
        "Select realtime transport",
        [
          {
            label: "SSE (Server-Sent Events)",
            value: "sse",
            hint: "Default — works inside db.serve()",
          },
          {
            label: "WebSocket (ws)",
            value: "ws",
            hint: "Custom port or attachWebSocket(server)",
          },
        ],
        "sse",
      );
      if (transport === "ws") {
        const portRaw = (
          await promptText("WebSocket port (leave blank to use attachWebSocket)", {
            defaultValue: "4001",
            placeholder: "4001",
            validate: (v) => {
              if (!v.trim()) return undefined;
              const n = Number(v);
              return Number.isInteger(n) && n > 0 && n <= 65535
                ? undefined
                : "Enter a valid TCP port (1-65535).";
            },
          })
        ).trim();
        templateOpts.realtime = portRaw
          ? { transport: "ws", port: Number(portRaw) }
          : { transport: "ws" };
      } else {
        templateOpts.realtime = true;
      }
    }

    if (selected.has("idleTimeout")) {
      const idleRaw = await promptText("Idle connection close timeout (ms)", {
        defaultValue: "900000",
        placeholder: "900000 (15 min)",
        validate: (v) => validatePositiveInt(v, "Idle timeout"),
      });
      templateOpts.idleTimeout = Number(idleRaw);
    }

    if (selected.has("shards")) {
      const keysRaw = await promptText("Shard keys (comma-separated)", {
        defaultValue: "us, eu",
        placeholder: "us, eu",
      });
      const keys = keysRaw
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const strategy = await promptSelect<"exact" | "hash">(
        "Shard routing strategy",
        [
          { label: "exact", value: "exact", hint: "Match key directly" },
          { label: "hash", value: "hash", hint: "Consistent hash across nodes" },
        ],
        "exact",
      );
      templateOpts.shards = {
        keys: keys.length > 0 ? keys : ["us", "eu"],
        strategy,
      };
    }

    if (selected.has("replicas")) {
      const countRaw = await promptText("Number of read replicas", {
        defaultValue: "1",
        placeholder: "1",
        validate: (v) => validatePositiveInt(v, "Replica count"),
      });
      const strategy = await promptSelect<"round-robin" | "random">(
        "Replica load-balancing strategy",
        [
          { label: "round-robin", value: "round-robin" },
          { label: "random", value: "random" },
        ],
        "round-robin",
      );
      const sync = await promptConfirm(
        "Auto-sync writes to replicas on commit (sync: true)?",
        true,
      );
      templateOpts.replicas = {
        count: Number(countRaw),
        strategy,
        sync,
      };
    }

    if (selected.has("hooks")) {
      templateOpts.hooks = true;
    }

    if (selected.has("debug")) {
      templateOpts.debug = true;
    }

    if (starterModel === undefined) {
      const createStarter = await promptConfirm(
        "Create a starter schema model?",
        true,
      );
      if (createStarter) {
        starterModel = (
          await promptText("Starter model name", {
            defaultValue: "User",
            placeholder: "User",
            validate: validateModelName,
          })
        ).trim();
      }
    }

    const existingConfig = path.join(previewDbDir, "config.ts");
    if (!overwrite && fs.existsSync(existingConfig)) {
      overwrite = await promptConfirm(
        `"${dbName}/config.ts" already exists. Overwrite existing files?`,
        false,
      );
    }
  } else {
    const err = validateDbName(dbName);
    if (err) throw new Error(err);
    if (starterModel) {
      const mErr = validateModelName(starterModel);
      if (mErr) throw new Error(mErr);
    }
  }

  const dbDir = path.join(rootDir, dbName);
  const configPath = path.join(dbDir, "config.ts");
  const indexPath = path.join(dbDir, "index.ts");
  const migrationsDir = getMigrationsDir(dbDir);
  const seedsDir = getSeedsDir(dbDir);
  const sampleSeedPath = path.join(seedsDir, "01_init.ts");

  const starterClassName = starterModel
    ? starterModel.endsWith("Schema")
      ? starterModel
      : `${starterModel}Schema`
    : undefined;

  await withSpinner(
    `Initializing ${pc.cyan(dbName)} (${engine})...`,
    async () => {
      ensureDir(dbDir);
      ensureDir(migrationsDir);
      ensureDir(seedsDir);

      if (overwrite || !fs.existsSync(configPath)) {
        fs.writeFileSync(
          configPath,
          buildConfigTemplate(dbDir, dbName, engine, templateOpts),
          "utf8",
        );
      }

      if (starterClassName) {
        const schemasDir = path.join(dbDir, "schemas");
        ensureDir(schemasDir);
        const schemaPath = path.join(schemasDir, `${starterClassName}.ts`);
        if (overwrite || !fs.existsSync(schemaPath)) {
          fs.writeFileSync(
            schemaPath,
            buildModelTemplate(starterClassName, toSnakePlural(starterClassName)),
            "utf8",
          );
        }
      }

      if (overwrite || !fs.existsSync(indexPath)) {
        fs.writeFileSync(
          indexPath,
          buildIndexTemplate(starterClassName),
          "utf8",
        );
      }
      if (overwrite || !fs.existsSync(sampleSeedPath)) {
        fs.writeFileSync(sampleSeedPath, buildSeedTemplate(), "utf8");
      }
    },
    `Initialized database ${pc.bold(dbName)} at ${pc.dim(formatDisplayPath(dbDir))} ${pc.cyan(`(${engine})`)}`,
  );
}
