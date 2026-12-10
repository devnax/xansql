import { listDatabases } from "../discovery.js";
import { formatDisplayPath } from "../utils/fs.js";
import { chalk, pc } from "../utils/ui.js";

export async function runList(rootDir: string): Promise<void> {
  const dbs = listDatabases(rootDir);
  const displayRoot = formatDisplayPath(rootDir);
  if (dbs.length === 0) {
    console.log(
      pc.yellow(`No databases found in ${displayRoot}. Run "xansql init" first.`),
    );
    return;
  }
  console.log(chalk.bold(`Databases in ${pc.dim(displayRoot)}:`));
  for (const name of dbs) {
    console.log(`  ${pc.cyan("•")} ${chalk.bold(name)}`);
  }
}
