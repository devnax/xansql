import { Command, Option } from "commander";
import type { DialectEngine } from "../dialect/types.js";
import {
  runCachePurge,
  runInit,
  runList,
  runMakeModel,
  runMigrate,
  runPush,
  runQuery,
  runReplicaSync,
  runSeed,
  runStatus,
  runStudio,
} from "./commands/index.js";
import { getXansqlRoot } from "./discovery.js";
import type { InitCacheAdapter } from "./utils/templates.js";
import { pc } from "./utils/ui.js";

type GlobalOptions = {
  dir?: string;
  db?: string;
};

type InitCliFlags = {
  dialect?: DialectEngine;
  prefix?: string;
  bridge?: boolean | string;
  uploads?: string;
  cache?: boolean | string;
  realtime?: boolean | string;
  wsPort?: string;
  idleTimeout?: string;
  shards?: boolean | string;
  shardStrategy?: "exact" | "hash";
  replicas?: boolean | string;
  hooks?: boolean;
  debug?: boolean;
  model?: string;
  overwrite?: boolean;
  yes?: boolean;
};

export async function runCli(argv: string[]): Promise<void> {
  const program = new Command();

  program
    .name("xansql")
    .description(pc.cyan("Xansql CLI (also available as `xql`)"))
    .showHelpAfterError(pc.dim('(Run "xansql --help" or "xql --help" for usage)'))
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
    .option("--prefix <prefix>", "Optional table prefix")
    .option("--bridge [basepath]", "Enable httpseal bridge (default: /xansql)")
    .option("--uploads <dir>", "File uploads directory (with --bridge)")
    .option(
      "--cache [adapter]",
      "Enable query caching (built-in | memory | file | redis)",
    )
    .option("--realtime [transport]", "Enable realtime updates (sse | ws)")
    .option("--ws-port <port>", "WebSocket server port when using realtime ws")
    .option("--idle-timeout <ms>", "Auto-close idle connections after <ms>")
    .option(
      "--shards [keys]",
      "Scaffold shard nodes (comma-separated keys, e.g. us,eu)",
    )
    .addOption(
      new Option("--shard-strategy <strategy>", "Shard strategy").choices([
        "exact",
        "hash",
      ]),
    )
    .option("--replicas [count]", "Scaffold read replicas (default count: 1)")
    .option("--hooks", "Scaffold global lifecycle hooks")
    .option("--debug", "Enable debug query logging")
    .option("--model <name>", "Starter schema model name")
    .option("--overwrite", "Overwrite existing init files")
    .option("-y, --yes", "Skip interactive prompts and use defaults/flags")
    .action(async (db: string | undefined, options: InitCliFlags) => {
      let cacheOpt:
        | boolean
        | { adapter?: InitCacheAdapter }
        | undefined;
      if (options.cache === true) {
        cacheOpt = true;
      } else if (typeof options.cache === "string") {
        const val = options.cache.toLowerCase();
        if (
          val !== "built-in" &&
          val !== "memory" &&
          val !== "file" &&
          val !== "redis"
        ) {
          throw new Error(
            `Invalid --cache adapter "${options.cache}". Choose built-in, memory, file, or redis.`,
          );
        }
        cacheOpt = { adapter: val };
      }

      let realtimeOpt:
        | boolean
        | { transport?: "sse" | "ws"; port?: number }
        | undefined;
      if (options.realtime === true) {
        realtimeOpt = true;
      } else if (typeof options.realtime === "string") {
        const val = options.realtime.toLowerCase();
        if (val !== "sse" && val !== "ws") {
          throw new Error(
            `Invalid --realtime transport "${options.realtime}". Choose sse or ws.`,
          );
        }
        const wsPort =
          options.wsPort !== undefined ? Number(options.wsPort) : undefined;
        if (wsPort !== undefined && (!Number.isInteger(wsPort) || wsPort <= 0)) {
          throw new Error(`Invalid --ws-port "${options.wsPort}".`);
        }
        realtimeOpt =
          val === "ws" ? { transport: "ws", port: wsPort } : { transport: "sse" };
      }

      const idleTimeout =
        options.idleTimeout !== undefined
          ? Number(options.idleTimeout)
          : undefined;
      if (
        idleTimeout !== undefined &&
        (!Number.isFinite(idleTimeout) || idleTimeout <= 0)
      ) {
        throw new Error(`Invalid --idle-timeout "${options.idleTimeout}".`);
      }

      let shardsOpt:
        | boolean
        | { keys?: string[]; strategy?: "exact" | "hash" }
        | undefined;
      if (options.shards === true) {
        shardsOpt = options.shardStrategy
          ? { strategy: options.shardStrategy }
          : true;
      } else if (typeof options.shards === "string") {
        const keys = options.shards
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean);
        shardsOpt = {
          keys: keys.length > 0 ? keys : ["us", "eu"],
          strategy: options.shardStrategy ?? "exact",
        };
      }

      let replicasOpt: boolean | { count?: number } | undefined;
      if (options.replicas === true) {
        replicasOpt = true;
      } else if (typeof options.replicas === "string") {
        const count = Number(options.replicas);
        if (!Number.isInteger(count) || count <= 0) {
          throw new Error(`Invalid --replicas count "${options.replicas}".`);
        }
        replicasOpt = { count };
      }

      const bridgeBasepath =
        options.bridge === true
          ? "/xansql"
          : typeof options.bridge === "string"
            ? options.bridge
            : undefined;

      await runInit(getRoot(), resolveDbArg(db), {
        dialect: options.dialect,
        tablePrefix: options.prefix,
        bridgeBasepath,
        fileDir: options.uploads ?? (bridgeBasepath ? "./uploads" : undefined),
        cache: cacheOpt,
        realtime: realtimeOpt,
        idleTimeout,
        shards: shardsOpt,
        replicas: replicasOpt,
        hooks: options.hooks,
        debug: options.debug,
        starterModel: options.model,
        overwrite: options.overwrite,
        yes: options.yes,
      });
    });

  program
    .command("list")
    .description("List all databases under /xansql")
    .action(async () => {
      await runList(getRoot());
    });

  program
    .command("status")
    .description("Check DB connection, registered models, and active features")
    .argument("[db]", "Database name")
    .option("--shard <key>", "Target a specific shard key")
    .action(async (db: string | undefined, options: { shard?: string }) => {
      await runStatus(getRoot(), resolveDbArg(db), options);
    });

  program
    .command("push")
    .description("Sync model schemas directly to the database")
    .argument("[db]", "Database name")
    .option("--shard <key>", "Target a specific shard key")
    .action(async (db: string | undefined, options: { shard?: string }) => {
      await runPush(getRoot(), resolveDbArg(db), options);
    });

  program
    .command("migrate")
    .description("Generate schema diff migration and apply pending")
    .argument("[db]", "Database name")
    .option("-n, --name <name>", "Custom name for generated migration", "migration")
    .option("-f, --force", "Drop tables and re-run migrations")
    .option("-r, --rollback", "Rollback the latest applied migration")
    .option("-s, --status", "Show applied and pending migrations")
    .option("--shard <key>", "Target a specific shard key")
    .action(
      async (
        db: string | undefined,
        options: {
          name?: string;
          force?: boolean;
          rollback?: boolean;
          status?: boolean;
          shard?: string;
        },
      ) => {
        await runMigrate(getRoot(), resolveDbArg(db), options);
      },
    );

  program
    .command("seed")
    .description("Seed fake rows into a table using Faker and XQL schema rules")
    .argument("[db]", "Database name")
    .option("-m, --model <name>", "Model class or table name to seed")
    .option("-c, --count <number>", "Number of rows to generate")
    .option("--seed <number>", "Deterministic Faker seed number")
    .option("--reset", "Clear existing rows in target table before seeding")
    .option("--shard <key>", "Target a specific shard key")
    .action(
      async (
        db: string | undefined,
        options: {
          model?: string;
          count?: string;
          seed?: string;
          reset?: boolean;
          shard?: string;
        },
      ) => {
        const count =
          options.count !== undefined ? Number(options.count) : undefined;
        const seedNum =
          options.seed !== undefined ? Number(options.seed) : undefined;
        if (seedNum !== undefined && !Number.isFinite(seedNum)) {
          throw new Error(`Invalid --seed "${options.seed}".`);
        }
        await runSeed(getRoot(), resolveDbArg(db), {
          model: options.model,
          count,
          seed: seedNum,
          reset: options.reset,
          shard: options.shard,
        });
      },
    );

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
    .option("--shard <key>", "Target a specific shard key")
    .action(
      async (
        sql: string,
        db: string | undefined,
        options: { shard?: string },
      ) => {
        await runQuery(getRoot(), sql, resolveDbArg(db), options);
      },
    );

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

  program
    .command("cache:purge")
    .description("Purge query cache entries for a database")
    .argument("[db]", "Database name")
    .option("-a, --all", "Purge all cache entries (default if no filter flag is set)")
    .option("-k, --key <key>", "Purge a specific cache key")
    .option("--tag <tag>", "Purge entries matching a cache tag")
    .option("-t, --table <table>", "Purge entries associated with a table")
    .option("--shard <key>", "Scope purge to a shard key")
    .option("-e, --expired-only", "Remove only expired entries")
    .action(
      async (
        db: string | undefined,
        options: {
          all?: boolean;
          key?: string;
          tag?: string;
          table?: string;
          shard?: string;
          expiredOnly?: boolean;
        },
      ) => {
        await runCachePurge(getRoot(), resolveDbArg(db), options);
      },
    );

  program
    .command("studio")
    .description("Launch local Xansql Studio web UI to inspect, seed, export, and query your DB")
    .argument("[db]", "Database name")
    .option("-p, --port <number>", "Local port for Studio server", "4567")
    .option("--shard <key>", "Default active shard key")
    .option("--no-open", "Do not open the browser automatically")
    .action(
      async (
        db: string | undefined,
        options: { port?: string; shard?: string; open?: boolean },
      ) => {
        const port =
          options.port !== undefined ? Number(options.port) : undefined;
        await runStudio(getRoot(), resolveDbArg(db), {
          port,
          shard: options.shard,
          open: options.open,
        });
      },
    );

  if (argv.length === 0) {
    program.outputHelp();
    return;
  }

  await program.parseAsync(["node", "xansql", ...argv]);
}
