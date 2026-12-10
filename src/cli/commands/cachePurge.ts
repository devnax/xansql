import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

export type RunCachePurgeOptions = {
  all?: boolean;
  key?: string;
  tag?: string;
  table?: string;
  shard?: string;
  expiredOnly?: boolean;
};

export async function runCachePurge(
  rootDir: string,
  dbArg?: string,
  options: RunCachePurgeOptions = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "cache:purge",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    try {
      const hasFilter = Boolean(
        options.all ||
          options.key ||
          options.tag ||
          options.table ||
          options.shard ||
          options.expiredOnly,
      );
      const purgeOpts = hasFilter ? { ...options } : { all: true };

      const removed = await withSpinner(
        `Purging cache for ${pc.bold(name)}...`,
        () => db.purgeCache(purgeOpts),
        (count) =>
          `${formatDbTag(name)} ${pc.green("Purged cache")} ${pc.dim(`(${count} entry/entries removed)`)}`,
      );
      void removed;
    } finally {
      await db.close();
    }
  }
}
