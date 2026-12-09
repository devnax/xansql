#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const ALL_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs"];

function resolveCandidateFile(basePath: string): string | null {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return basePath;
  }

  for (const ext of ALL_EXTENSIONS) {
    const withExt = `${basePath}${ext}`;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return withExt;
    }
  }

  return null;
}

async function bootstrap(): Promise<void> {
  const runnerPath = resolveCandidateFile(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "runner"),
  );
  if (!runnerPath) {
    throw new Error("Unable to locate CLI runner.");
  }

  const jiti = createJiti(import.meta.url, { interopDefault: false });
  const runnerMod = (await jiti.import(runnerPath)) as {
    runCli: (argv: string[]) => Promise<void>;
  };

  await runnerMod.runCli(process.argv.slice(2));
}

bootstrap().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\x1b[31m✖\x1b[0m ${message}`);
  process.exit(1);
});
