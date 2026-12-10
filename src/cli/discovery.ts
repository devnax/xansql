import fs from "node:fs";
import path from "node:path";
import { findEntryFile } from "./loader.js";
import { formatDisplayPath } from "./utils/fs.js";
import { promptSelect } from "./utils/prompt.js";

export function getXansqlRoot(cwd: string, customDir?: string): string {
  return path.resolve(cwd, customDir ?? "xansql");
}

export function listDatabases(rootDir: string): string[] {
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return [];
  }

  return fs
    .readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => {
      const dbDir = path.join(rootDir, name);
      return Boolean(findEntryFile(dbDir, "index"));
    })
    .sort();
}

export async function resolveDatabases(
  rootDir: string,
  dbArg?: string,
  options: { actionLabel?: string } = {},
): Promise<string[]> {
  const available = listDatabases(rootDir);
  const displayRoot = formatDisplayPath(rootDir);

  if (available.length === 0) {
    throw new Error(
      `No databases found in "${displayRoot}". Run "xansql init" to create one.`,
    );
  }

  if (dbArg) {
    if (!available.includes(dbArg)) {
      throw new Error(
        `Database "${dbArg}" not found in "${displayRoot}". Available: ${available.join(", ")}`,
      );
    }
    return [dbArg];
  }

  if (available.length === 1) {
    return [available[0]];
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      `No database specified. Available databases: ${available.join(", ")}. Pass a name (e.g. "xansql ${options.actionLabel ?? "migrate"} ${available[0]}").`,
    );
  }

  const selectOptions = available.map((name) => ({ label: name, value: name }));
  const choice = await promptSelect(
    `Select database${options.actionLabel ? ` for ${options.actionLabel}` : ""}:`,
    selectOptions,
  );

  return [choice];
}
