import { Command, Option } from "commander";
import type { DialectEngine } from "../dialect/types.js";
import {
  runInit,
  runList,
  runMakeModel,
  runMigrate,
  runPush,
  runQuery,
  runReplicaSync,
  runSeed,
  runStatus,
} from "./commands/index.js";
import { getXansqlRoot } from "./discovery.js";
import { chalk, pc } from "./utils/ui.js";

type GlobalOptions = {
  dir?: string;
  db?: string;
};

export async function runCli(argv: string[]): Promise<void> {
  const program = new Command();

  program
    .name("xansql")
    .description(chalk.cyan("Xansql CLI"))
    .showHelpAfterError(pc.dim('(Run "xansql --help" for usage)'))
    .option("--db <name>", "Target database name")
    .option("--dir <path>", "Custom xansql root folder (default: ./xansql)");

  const getRoot = () => {
    const opts = program.opts<GlobalOptions>();
    return getXansqlRoot(process.cwd(), opts.dir);
  };

  const resolveDbArg = (dbArg?: string) =>
    dbArg ?? program.opts<GlobalOptions>().db;

  program
    .command("init")
    .description("Create /xansql/<db> (interactive prompt in TTY)")
    .argument("[db]", "Database name (default: main)")
    .addOption(
      new Option("--dialect <engine>", "Database dialect").choices([
        "sqlite",
        "mysql",
        "postgres",
      ]),
    )
    .option("-y, --yes", "Skip interactive prompts and use defaults/flags")
    .action(
      async (
        db: string | undefined,
        options: { dialect?: DialectEngine; yes?: boolean },
      ) => {
        await runInit(getRoot(), resolveDbArg(db), {
          dialect: options.dialect,
          yes: options.yes,
        });
      },
    );

  program
    .command("list")
    .description("List all databases under /xansql")
    .action(async () => {
      await runList(getRoot());
    });

  program
    .command("status")
    .description("Check DB connection and registered models")
    .argument("[db]", "Database name")
    .action(async (db?: string) => {
      await runStatus(getRoot(), resolveDbArg(db));
    });

  program
    .command("push")
    .description("Sync model schemas directly to the database")
    .argument("[db]", "Database name")
    .action(async (db?: string) => {
      await runPush(getRoot(), resolveDbArg(db));
    });

  program
    .command("migrate")
    .description("Generate schema diff migration and apply pending")
    .argument("[db]", "Database name")
    .option("-n, --name <name>", "Custom name for generated migration", "migration")
    .option("-f, --force", "Drop tables and re-run migrations")
    .option("-r, --rollback", "Rollback the latest applied migration")
    .option("-s, --status", "Show applied and pending migrations")
    .action(
      async (
        db: string | undefined,
        options: {
          name?: string;
          force?: boolean;
          rollback?: boolean;
          status?: boolean;
        },
      ) => {
        await runMigrate(getRoot(), resolveDbArg(db), options);
      },
    );

  program
    .command("seed")
    .description("Run seed scripts in /xansql/<db>/seed")
    .argument("[db]", "Database name")
    .action(async (db?: string) => {
      await runSeed(getRoot(), resolveDbArg(db));
    });

  program
    .command("make:model")
    .description("Scaffold a new Schema class")
    .argument("<name>", "Model / schema name")
    .argument("[db]", "Database name")
    .action(async (name: string, db?: string) => {
      await runMakeModel(getRoot(), name, resolveDbArg(db));
    });

  program
    .command("query")
    .description("Execute raw SQL against a database")
    .argument("<sql>", "SQL statement to execute")
    .argument("[db]", "Database name")
    .action(async (sql: string, db?: string) => {
      await runQuery(getRoot(), sql, resolveDbArg(db));
    });

  program
    .command("replica:sync")
    .description("Sync primary schema and data to configured read replicas")
    .argument("[db]", "Database name")
    .option("-f, --force", "Drop and recreate replica tables before syncing")
    .option("-r, --replica <index>", "Sync only a specific replica (0-based index)")
    .action(
      async (
        db: string | undefined,
        options: { force?: boolean; replica?: string },
      ) => {
        const replicaIdx =
          options.replica !== undefined ? Number(options.replica) : undefined;
        await runReplicaSync(getRoot(), resolveDbArg(db), {
          force: options.force,
          replica: replicaIdx,
        });
      },
    );

  if (argv.length === 0) {
    program.outputHelp();
    return;
  }

  await program.parseAsync(["node", "xansql", ...argv]);
}
