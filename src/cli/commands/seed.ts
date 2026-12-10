import fs from "node:fs";
import path from "node:path";
import { resolveDatabases } from "../discovery.js";
import { importModule, loadDatabase } from "../loader.js";
import { getSeedsDir } from "../utils/fs.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

export type RunSeedOptions = {
  shard?: string;
};

export async function runSeed(
  rootDir: string,
  dbArg?: string,
  options: RunSeedOptions = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "seed",
  });

  for (const name of targets) {
    const { dir, db } = await loadDatabase(rootDir, name);
    try {
      await db.runWithShard(options.shard, async () => {
        const seedsDir = getSeedsDir(dir);
        if (!fs.existsSync(seedsDir)) {
          console.log(`${formatDbTag(name)} ${pc.yellow("No seed directory found.")}`);
          return;
        }

        const seedFiles = fs
          .readdirSync(seedsDir)
          .filter((f) => f.endsWith(".ts") || f.endsWith(".js") || f.endsWith(".mjs"))
          .sort();

        if (seedFiles.length === 0) {
          console.log(`${formatDbTag(name)} ${pc.yellow("No seed files found.")}`);
          return;
        }

        for (const file of seedFiles) {
          await withSpinner(
            `Seeding ${file}...`,
            async () => {
              const mod = await importModule(path.join(seedsDir, file));
              if (typeof mod.default === "function") {
                await mod.default(db);
              }
            },
            `${formatDbTag(name)} ${pc.green("Seeded")} ${pc.dim(file)}`,
          );
        }
      });
    } finally {
      await db.close();
    }
  }
}
