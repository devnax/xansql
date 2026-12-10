import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { chalk, formatDbTag, pc, withSpinner } from "../utils/ui.js";

export async function runReplicaSync(
  rootDir: string,
  dbArg?: string,
  options: { force?: boolean; replica?: number } = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "replica:sync",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    try {
      if (db.replicaCount === 0) {
        console.log(
          `${formatDbTag(name)} ${pc.yellow("No replicas configured on db.")}`,
        );
        continue;
      }

      const summary = await withSpinner(
        `Syncing ${db.replicaCount} replica(s) for ${chalk.bold(name)}...`,
        () =>
          db.syncReplicas({
            force: options.force,
            index: options.replica,
          }),
        (res) =>
          `${formatDbTag(name)} ${chalk.green(`Synced ${res.synced} replica(s)`)}` +
          (res.skipped > 0 ? ` ${pc.dim(`(skipped ${res.skipped})`)}` : "") +
          (res.rows > 0
            ? ` ${pc.dim(`(${res.tables} table(s), ${res.rows} row(s))`)}`
            : ""),
      );
      void summary;
    } finally {
      await db.close();
    }
  }
}
