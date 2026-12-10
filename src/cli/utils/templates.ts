import path from "node:path";
import type { DialectEngine } from "../../dialect/types.js";

export type InitCacheAdapter = "built-in" | "memory" | "file" | "redis";

export type InitCacheOptions = {
  adapter?: InitCacheAdapter;
  ttl?: number;
  maxEntries?: number;
  fileDir?: string;
  redisUrl?: string;
};

export type InitRealtimeOptions = {
  transport?: "sse" | "ws";
  port?: number;
};

export type InitShardsOptions = {
  keys?: string[];
  strategy?: "exact" | "hash";
};

export type InitReplicasOptions = {
  count?: number;
  strategy?: "round-robin" | "random";
  sync?: boolean;
};

export type InitTemplateOptions = {
  sqlitePath?: string;
  mysql?: {
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
  };
  postgres?: {
    connectionString?: string;
  };
  tablePrefix?: string;
  bridgeBasepath?: string;
  fileDir?: string;
  cache?: boolean | InitCacheOptions;
  realtime?: boolean | InitRealtimeOptions;
  idleTimeout?: number;
  shards?: boolean | InitShardsOptions;
  replicas?: boolean | InitReplicasOptions;
  hooks?: boolean;
  debug?: boolean;
  validate?: boolean;
};

function defaultSqlitePath(dbDir: string, dbName: string): string {
  const sqliteFile = path
    .relative(process.cwd(), path.join(dbDir, `${dbName}.sqlite`))
    .replace(/\\/g, "/");
  return sqliteFile.startsWith(".") ? sqliteFile : `./${sqliteFile}`;
}

function buildLabeledDialectCall(
  dbDir: string,
  label: string,
  engine: DialectEngine,
  options: InitTemplateOptions,
): string {
  if (engine === "mysql") {
    const host = options.mysql?.host ?? "localhost";
    const port = options.mysql?.port ?? 3306;
    const user = options.mysql?.user ?? "root";
    const password = options.mysql?.password ?? "";
    const database = `${options.mysql?.database ?? "app"}_${label}`;
    const envKey = `DB_${label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_NAME`;
    const portLine = port !== 3306 ? `\n        port: ${port},` : "";
    return `MysqlDialect({
        host: process.env.DB_HOST ?? ${JSON.stringify(host)},${portLine}
        user: process.env.DB_USER ?? ${JSON.stringify(user)},
        password: process.env.DB_PASSWORD ?? ${JSON.stringify(password)},
        database: process.env.${envKey} ?? ${JSON.stringify(database)},
      })`;
  }

  if (engine === "postgres") {
    const envKey = `DATABASE_URL_${label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
    const conn = `postgres://postgres:postgres@localhost:5432/${label}`;
    return `PostgresDialect({
        connectionString:
          process.env.${envKey} ??
          ${JSON.stringify(conn)},
      })`;
  }

  const sqliteFile = path
    .relative(process.cwd(), path.join(dbDir, `${label}.sqlite`))
    .replace(/\\/g, "/");
  const normalized = sqliteFile.startsWith(".") ? sqliteFile : `./${sqliteFile}`;
  return `SqliteDialect(${JSON.stringify(normalized)})`;
}

function buildDialectCall(
  dbDir: string,
  dbName: string,
  engine: DialectEngine,
  options: InitTemplateOptions,
): { importLine: string; dialectExpr: string } {
  if (engine === "mysql") {
    const host = options.mysql?.host ?? "localhost";
    const port = options.mysql?.port ?? 3306;
    const user = options.mysql?.user ?? "root";
    const password = options.mysql?.password ?? "";
    const database = options.mysql?.database ?? dbName;
    const portLine = port !== 3306 ? `\n    port: ${port},` : "";

    return {
      importLine: `import MysqlDialect from "xansql/dialect/Mysql";`,
      dialectExpr: `MysqlDialect({
    host: process.env.DB_HOST ?? ${JSON.stringify(host)},${portLine}
    user: process.env.DB_USER ?? ${JSON.stringify(user)},
    password: process.env.DB_PASSWORD ?? ${JSON.stringify(password)},
    database: process.env.DB_NAME ?? ${JSON.stringify(database)},
  })`,
    };
  }

  if (engine === "postgres") {
    const conn =
      options.postgres?.connectionString ??
      `postgres://postgres:postgres@localhost:5432/${dbName}`;
    return {
      importLine: `import PostgresDialect from "xansql/dialect/Postgres";`,
      dialectExpr: `PostgresDialect({
    connectionString:
      process.env.DATABASE_URL ??
      ${JSON.stringify(conn)},
  })`,
    };
  }

  const sqlitePath = options.sqlitePath || defaultSqlitePath(dbDir, dbName);
  return {
    importLine: `import SqliteDialect from "xansql/dialect/Sqlite";`,
    dialectExpr: `SqliteDialect(${JSON.stringify(sqlitePath)})`,
  };
}

function buildCacheConfig(options: InitTemplateOptions): {
  imports: string[];
  block: string | null;
} {
  if (!options.cache) {
    return { imports: [], block: null };
  }

  const cfg: InitCacheOptions =
    options.cache === true ? { adapter: "built-in" } : options.cache;
  const ttl = cfg.ttl ?? 60_000;
  const maxEntries = cfg.maxEntries ?? 500;
  const adapter = cfg.adapter ?? "built-in";

  if (adapter === "memory") {
    return {
      imports: [`import MemoryCacheAdapter from "xansql/cache/Memory";`],
      block: `cache: {\n    ttl: ${ttl},\n    adapter: MemoryCacheAdapter({ ttl: ${ttl}, maxEntries: ${maxEntries} }),\n  },`,
    };
  }

  if (adapter === "file") {
    const dir = cfg.fileDir ?? "./.xansql-cache";
    return {
      imports: [`import FileCacheAdapter from "xansql/cache/File";`],
      block: `cache: {\n    ttl: ${ttl},\n    adapter: FileCacheAdapter({ dir: ${JSON.stringify(dir)}, ttl: ${ttl} }),\n  },`,
    };
  }

  if (adapter === "redis") {
    const url = cfg.redisUrl ?? "redis://127.0.0.1:6379";
    return {
      imports: [`import { RedisCacheAdapter } from "xansql/cache/Redis";`],
      block: `cache: {\n    ttl: ${ttl},\n    adapter: RedisCacheAdapter({ url: process.env.REDIS_URL ?? ${JSON.stringify(url)}, ttl: ${ttl} }),\n  },`,
    };
  }

  return {
    imports: [],
    block: `cache: {\n    ttl: ${ttl},\n    maxEntries: ${maxEntries},\n  },`,
  };
}

function buildRealtimeLine(options: InitTemplateOptions): string | null {
  if (!options.realtime) return null;
  if (options.realtime === true || options.realtime.transport === "sse") {
    return `realtime: true,`;
  }
  const portPart =
    options.realtime.port !== undefined
      ? `, port: ${options.realtime.port}`
      : "";
  return `realtime: { transport: "ws"${portPart} },`;
}

function buildShardsBlock(
  dbDir: string,
  engine: DialectEngine,
  options: InitTemplateOptions,
): string | null {
  if (!options.shards) return null;
  const cfg: InitShardsOptions =
    options.shards === true ? {} : options.shards;
  const keys =
    cfg.keys && cfg.keys.length > 0 ? cfg.keys : ["us", "eu"];
  const strategy = cfg.strategy ?? "exact";

  const nodeLines = keys
    .map(
      (k) =>
        `      ${JSON.stringify(k)}: ${buildLabeledDialectCall(dbDir, `shard_${k}`, engine, options)},`,
    )
    .join("\n");

  return `shards: {\n    nodes: {\n${nodeLines}\n    },\n    strategy: ${JSON.stringify(strategy)},\n  },`;
}

function buildReplicasBlock(
  dbDir: string,
  engine: DialectEngine,
  options: InitTemplateOptions,
): string | null {
  if (!options.replicas) return null;
  const cfg: InitReplicasOptions =
    options.replicas === true ? {} : options.replicas;
  const count = Math.max(1, cfg.count ?? 1);
  const strategy = cfg.strategy ?? "round-robin";
  const sync = cfg.sync ?? true;

  const nodes = Array.from({ length: count }, (_, idx) =>
    `      ${buildLabeledDialectCall(dbDir, `replica_${idx + 1}`, engine, options)},`,
  ).join("\n");

  return `replicas: {\n    read: [\n${nodes}\n    ],\n    strategy: ${JSON.stringify(strategy)},\n    fallbackToPrimary: true,\n    sync: ${sync},\n  },`;
}

function buildHooksBlock(): string {
  return `hooks: {
    beforeQuery: async (_sql, _params) => {},
    afterQuery: async (_sql, result) => result,
    beforeFind: (args) => args,
    afterFind: (results) => results,
    onError: async (_error, _sql) => {},
  },`;
}

function indentBlock(block: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return block
    .split("\n")
    .map((line) => `${pad}${line}`)
    .join("\n");
}

export function buildConfigTemplate(
  dbDir: string,
  dbName: string,
  engine: DialectEngine,
  options: InitTemplateOptions = {},
): string {
  const { importLine, dialectExpr } = buildDialectCall(
    dbDir,
    dbName,
    engine,
    options,
  );
  const cacheCfg = buildCacheConfig(options);
  const shardsBlock = buildShardsBlock(dbDir, engine, options);
  const replicasBlock = buildReplicasBlock(dbDir, engine, options);
  const realtimeLine = buildRealtimeLine(options);

  const imports = [importLine, ...cacheCfg.imports, `import type { XansqlConfig } from "xansql";`];

  const serverOnlyBlocks: string[] = [];
  const sharedLines: string[] = [];

  if (options.bridgeBasepath) {
    serverOnlyBlocks.push(`dialect: ${dialectExpr},`);
    if (shardsBlock) serverOnlyBlocks.push(shardsBlock);
    if (replicasBlock) serverOnlyBlocks.push(replicasBlock);
    if (options.fileDir) serverOnlyBlocks.push(`file: ${JSON.stringify(options.fileDir)},`);
    if (options.idleTimeout && options.idleTimeout > 0) {
      serverOnlyBlocks.push(`idleTimeout: ${Math.floor(options.idleTimeout)},`);
    }
    if (cacheCfg.block) serverOnlyBlocks.push(cacheCfg.block);
    if (options.hooks) serverOnlyBlocks.push(buildHooksBlock());
  } else {
    sharedLines.push(`  dialect: ${dialectExpr},`);
    if (shardsBlock) sharedLines.push(indentBlock(shardsBlock, 2));
    if (replicasBlock) sharedLines.push(indentBlock(replicasBlock, 2));
    if (options.fileDir) sharedLines.push(`  file: ${JSON.stringify(options.fileDir)},`);
    if (options.idleTimeout && options.idleTimeout > 0) {
      sharedLines.push(`  idleTimeout: ${Math.floor(options.idleTimeout)},`);
    }
    if (cacheCfg.block) sharedLines.push(indentBlock(cacheCfg.block, 2));
    if (options.hooks) sharedLines.push(indentBlock(buildHooksBlock(), 2));
  }

  if (options.tablePrefix) {
    sharedLines.push(`  tablePrefix: ${JSON.stringify(options.tablePrefix)},`);
  }
  if (options.debug) {
    sharedLines.push(`  debug: true,`);
  }
  if (options.validate === false) {
    sharedLines.push(`  validate: false,`);
  }
  if (realtimeLine) {
    sharedLines.push(`  ${realtimeLine}`);
  }
  if (options.bridgeBasepath) {
    sharedLines.push(
      `  bridge: {\n    basepath: ${JSON.stringify(options.bridgeBasepath)},\n    engine: ${JSON.stringify(engine)},\n  },`,
    );
  }

  const lines: string[] = [];
  if (options.bridgeBasepath) {
    const inner = serverOnlyBlocks
      .map((b) => indentBlock(b, 6))
      .join("\n");
    lines.push(
      `  ...(typeof window === "undefined"\n    ? {\n${inner}\n      }\n    : {}),`,
    );
  }
  lines.push(...sharedLines);

  return `${imports.join("\n")}

const config: XansqlConfig = {
${lines.join("\n")}
};

export default config;
`;
}

export function buildIndexTemplate(starterClassName?: string): string {
  if (starterClassName) {
    const modelExport = starterClassName.replace(/Schema$/, "") + "Model";
    return `import Xansql from "xansql";
import config from "./config";
import ${starterClassName} from "./schemas/${starterClassName}";

const db = new Xansql(config);

export const ${modelExport} = db.model(${starterClassName});

export default db;
`;
  }

  return `import Xansql from "xansql";
import config from "./config";

const db = new Xansql(config);

// Register models here, e.g.:
// import UserSchema from "./schemas/UserSchema";
// export const UserModel = db.model(UserSchema);

export default db;
`;
}

export function buildSeedTemplate(): string {
  return `import type Xansql from "xansql";

export default async function seed(db: Xansql) {
  console.log(\`Seeding database (\${db.config.dialect.engine})...\`);
}
`;
}

export function buildModelTemplate(className: string, tableName: string): string {
  return `import { Model, XQL } from "xansql";

class ${className} extends Model {
  table = "${tableName}";
  schema = {
    id: XQL.id(),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}

export default ${className};
`;
}
