import { listDatabases } from "../discovery";
import { chalk, pc } from "../utils/ui";

export async function runList(rootDir: string): Promise<void> {
  const dbs = listDatabases(rootDir);
  if (dbs.length === 0) {
    console.log(
      pc.yellow(`No databases found in ${rootDir}. Run "xansql init" first.`),
    );
    return;
  }
  console.log(chalk.bold(`Databases in ${pc.dim(rootDir)}:`));
  for (const name of dbs) {
    console.log(`  ${pc.cyan("•")} ${chalk.bold(name)}`);
  }
}
