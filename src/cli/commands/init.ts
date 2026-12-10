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
  promptPassword,
  promptSelect,
  promptText,
} from "../utils/prompt.js";
import {
  buildConfigTemplate,
  buildIndexTemplate,
  buildModelTemplate,
  buildSeedTemplate,
  type InitTemplateOptions,
} from "../utils/templates.js";
import { chalk, pc, withSpinner } from "../utils/ui.js";

export type RunInitOptions = InitTemplateOptions & {
  dialect?: DialectEngine;
  starterModel?: string;
  yes?: boolean;
  overwrite?: boolean;
};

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
  };
  let starterModel = opts.starterModel;
  let overwrite = Boolean(opts.overwrite);

  if (interactive) {
    promptIntro(chalk.cyan("Xansql Init"));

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

    if (templateOpts.bridgeBasepath === undefined) {
      const useBridge = await promptConfirm(
        "Enable httpseal browser bridge & file uploads?",
        false,
      );
      if (useBridge) {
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
    `Initializing ${chalk.cyan(dbName)} (${engine})...`,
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
    `Initialized database ${chalk.bold(dbName)} at ${pc.dim(formatDisplayPath(dbDir))} ${pc.cyan(`(${engine})`)}`,
  );
}
