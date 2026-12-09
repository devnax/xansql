import fs from "node:fs";
import path from "node:path";
import type { DialectEngine } from "../../dialect/types";
import { ensureDir, getMigrationsDir, getSeedsDir } from "../utils/fs";
import {
  buildConfigTemplate,
  buildIndexTemplate,
  buildSeedTemplate,
} from "../utils/templates";
import { chalk, pc, withSpinner } from "../utils/ui";

export async function runInit(
  rootDir: string,
  dbName = "main",
  engine: DialectEngine = "sqlite",
): Promise<void> {
  const dbDir = path.join(rootDir, dbName);
  const configPath = path.join(dbDir, "config.ts");
  const indexPath = path.join(dbDir, "index.ts");
  const migrationsDir = getMigrationsDir(dbDir);
  const seedsDir = getSeedsDir(dbDir);
  const sampleSeedPath = path.join(seedsDir, "01_init.ts");

  await withSpinner(
    `Initializing ${chalk.cyan(dbName)} (${engine})...`,
    async () => {
      ensureDir(dbDir);
      ensureDir(migrationsDir);
      ensureDir(seedsDir);

      if (!fs.existsSync(configPath)) {
        fs.writeFileSync(
          configPath,
          buildConfigTemplate(dbDir, dbName, engine),
          "utf8",
        );
      }
      if (!fs.existsSync(indexPath)) {
        fs.writeFileSync(indexPath, buildIndexTemplate(), "utf8");
      }
      if (!fs.existsSync(sampleSeedPath)) {
        fs.writeFileSync(sampleSeedPath, buildSeedTemplate(), "utf8");
      }
    },
    `Initialized database ${chalk.bold(dbName)} at ${pc.dim(dbDir)} ${pc.cyan(`(${engine})`)}`,
  );
}
