import path from "node:path";
import type { DialectEngine } from "../../dialect/types";

export function buildConfigTemplate(
  dbDir: string,
  dbName: string,
  engine: DialectEngine,
): string {
  if (engine === "mysql") {
    return `import MysqlDialect from "xansql/dialect/Mysql";
import type { XansqlConfig } from "xansql";

const config: XansqlConfig = {
  dialect: MysqlDialect({
    host: process.env.DB_HOST ?? "localhost",
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "${dbName}",
  }),
};

export default config;
`;
  }

  if (engine === "postgres") {
    return `import PostgresDialect from "xansql/dialect/Postgres";
import type { XansqlConfig } from "xansql";

const config: XansqlConfig = {
  dialect: PostgresDialect({
    connectionString:
      process.env.DATABASE_URL ??
      "postgres://postgres:postgres@localhost:5432/${dbName}",
  }),
};

export default config;
`;
  }

  const sqliteFile = path
    .relative(process.cwd(), path.join(dbDir, `${dbName}.sqlite`))
    .replace(/\\/g, "/");
  const sqlitePath = sqliteFile.startsWith(".") ? sqliteFile : `./${sqliteFile}`;

  return `import SqliteDialect from "xansql/dialect/Sqlite";
import type { XansqlConfig } from "xansql";

const config: XansqlConfig = {
  dialect: SqliteDialect("${sqlitePath}"),
};

export default config;
`;
}

export function buildIndexTemplate(): string {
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
