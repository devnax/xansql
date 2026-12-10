import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { pc, withSpinner } from "../utils/ui.js";

export type RunStatusOptions = {
  shard?: string;
};

function summarizeFeatures(db: Awaited<ReturnType<typeof loadDatabase>>["db"]): string[] {
  const cfg = db.config;
  const flags: string[] = [];
  if (db.replicaCount > 0) flags.push(`replicas:${db.replicaCount}`);
  if (cfg.shards) flags.push("shards");
  if (cfg.cache) flags.push("cache");
  if (db.hasRealtime) {
    const mode =
      typeof cfg.realtime === "object" && cfg.realtime?.transport === "ws"
        ? "ws"
        : "sse";
    flags.push(`realtime:${mode}`);
  }
  if (cfg.idleTimeout) flags.push(`idleTimeout:${cfg.idleTimeout}ms`);
  if (cfg.bridge?.basepath) flags.push(`bridge:${cfg.bridge.basepath}`);
  return flags;
}

export async function runStatus(
  rootDir: string,
  dbArg?: string,
  options: RunStatusOptions = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "status",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    const tables = [...db.models.keys()];
    const shardSuffix = options.shard ? `:${options.shard}` : "";
    let engine = "unknown";

    try {
      await db.runWithShard(options.shard, async () => {
        engine = db.config.dialect.engine;
        await withSpinner(`Checking ${name}${shardSuffix} (${engine})...`, async () => {
          await db.query("SELECT 1");
        });
      });
      const features = summarizeFeatures(db);
      const featureText = features.length
        ? ` — features: ${pc.dim(features.join(", "))}`
        : "";
      console.log(
        `${pc.green("[OK]")} ${pc.bold(`${name}${shardSuffix}`)} ${pc.dim(`(${engine})`)} — models: ${tables.length ? pc.cyan(tables.join(", ")) : pc.dim("(none)")}${featureText}`,
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(
        `${pc.red("[FAIL]")} ${pc.bold(`${name}${shardSuffix}`)} ${pc.dim(`(${engine})`)} — ${pc.red(msg)}`,
      );
    } finally {
      await db.close();
    }
  }
}
