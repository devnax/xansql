import path from "node:path";
import type { DialectEngine } from "../../dialect/types.js";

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
};

function defaultSqlitePath(dbDir: string, dbName: string): string {
  const sqliteFile = path
    .relative(process.cwd(), path.join(dbDir, `${dbName}.sqlite`))
    .replace(/\\/g, "/");
  return sqliteFile.startsWith(".") ? sqliteFile : `./${sqliteFile}`;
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

  const lines: string[] = [];
  if (options.bridgeBasepath) {
    lines.push(
      `  ...(typeof window === "undefined"\n    ? { dialect: ${dialectExpr} }\n    : {}),`,
    );
  } else {
    lines.push(`  dialect: ${dialectExpr},`);
  }

  if (options.tablePrefix) {
    lines.push(`  tablePrefix: ${JSON.stringify(options.tablePrefix)},`);
  }

  if (options.fileDir) {
    lines.push(`  file: ${JSON.stringify(options.fileDir)},`);
  }

  if (options.bridgeBasepath) {
    lines.push(
      `  bridge: {\n    basepath: ${JSON.stringify(options.bridgeBasepath)},\n    engine: ${JSON.stringify(engine)},\n  },`,
    );
  }

  return `${importLine}
import type { XansqlConfig } from "xansql";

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
