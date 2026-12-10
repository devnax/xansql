import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { chalk, pc, withSpinner } from "../utils/ui.js";

export async function runStatus(
  rootDir: string,
  dbArg?: string,
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "status",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    const engine = db.config.dialect.engine;
    const tables = [...db.models.keys()];
    try {
      await withSpinner(`Checking ${name} (${engine})...`, async () => {
        await db.query("SELECT 1");
      });
      console.log(
        `${chalk.green("[OK]")} ${chalk.bold(name)} ${pc.dim(`(${engine})`)} — models: ${tables.length ? pc.cyan(tables.join(", ")) : pc.dim("(none)")}`,
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(
        `${chalk.red("[FAIL]")} ${chalk.bold(name)} ${pc.dim(`(${engine})`)} — ${chalk.red(msg)}`,
      );
    } finally {
      await db.close();
    }
  }
}
