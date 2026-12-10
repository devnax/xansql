import type Model from "../../model/Model.js";
import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { seedModelWithFaker } from "../seed/generator.js";
import { promptSelect, promptText } from "../utils/prompt.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

export type RunSeedOptions = {
  model?: string;
  count?: number;
  seed?: number;
  reset?: boolean;
  shard?: string;
};

function findTargetModel(
  models: ReadonlyMap<string, Model>,
  targetName: string,
): Model | null {
  const exact = models.get(targetName);
  if (exact) return exact;

  const normalized = targetName.trim().toLowerCase();
  for (const model of models.values()) {
    const className = model.constructor.name.toLowerCase();
    const shortName = className.replace(/schema$/, "");
    if (
      model.table.toLowerCase() === normalized ||
      className === normalized ||
      shortName === normalized
    ) {
      return model;
    }
  }
  return null;
}

export async function runSeed(
  rootDir: string,
  dbArg?: string,
  options: RunSeedOptions = {},
): Promise<void> {
  const targets = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "seed",
  });

  for (const name of targets) {
    const { db } = await loadDatabase(rootDir, name);
    try {
      await db.runWithShard(options.shard, async () => {
        if (db.models.size === 0) {
          console.log(
            `${formatDbTag(name)} ${pc.yellow("No models registered on db.")}`,
          );
          return;
        }

        let targetModel: Model | null = null;
        if (options.model) {
          targetModel = findTargetModel(db.models, options.model);
          if (!targetModel) {
            const available = [...db.models.values()]
              .map((m) => m.table)
              .join(", ");
            throw new Error(
              `Unknown model or table "${options.model}" in "${name}". Available tables: ${available}.`,
            );
          }
        } else {
          const tableChoice = await promptSelect(
            `Select table to seed in ${pc.cyan(name)}:`,
            [...db.models.values()].map((model) => ({
              label: model.table,
              value: model.table,
              hint: `${model.constructor.name} (${Object.keys(model.schema).length} fields)`,
            })),
          );
          targetModel = db.models.get(tableChoice) ?? null;
        }

        if (!targetModel) {
          throw new Error(`Could not resolve target table to seed in "${name}".`);
        }

        let count = options.count;
        if (count === undefined) {
          const rawCount = await promptText(
            `How many rows to seed into ${pc.cyan(targetModel.table)}?`,
            {
              defaultValue: "10",
              placeholder: "10",
              validate: (val) => {
                const trimmed = val.trim();
                const parsed = Number(trimmed);
                if (
                  trimmed.length === 0 ||
                  !Number.isInteger(parsed) ||
                  parsed <= 0
                ) {
                  return "Enter a positive whole number.";
                }
                return undefined;
              },
            },
          );
          count = Number(rawCount.trim());
        } else if (!Number.isInteger(count) || count <= 0) {
          throw new Error(
            `Invalid --count "${options.count}". Expected a positive integer.`,
          );
        }

        const result = await withSpinner(
          `Seeding ${count} row(s) into ${pc.bold(targetModel.table)}...`,
          () =>
            seedModelWithFaker(db, targetModel!, {
              count: count!,
              seed: options.seed,
              reset: options.reset,
            }),
          (res) => {
            const parentNotes = Object.entries(res.parentsSeeded)
              .map(([tbl, n]) => `${tbl}: ${n}`)
              .join(", ");
            const suffix = parentNotes
              ? ` ${pc.dim(`(auto-seeded parent rows: ${parentNotes})`)}`
              : "";
            return `${formatDbTag(name)} ${pc.green(`Seeded ${res.inserted} row(s)`)} into ${pc.bold(res.table)}${suffix}`;
          },
        );
        void result;
      });
    } finally {
      await db.close();
    }
  }
}
