import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti, type Jiti } from "jiti";
import type Xansql from "../Xansql.js";
import { XANSQL_INSTANCE } from "../Xansql.js";
import { formatDisplayPath } from "./utils/fs.js";

const TS_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"];
const JS_EXTENSIONS = [".js", ".mjs", ".cjs"];
const ALL_EXTENSIONS = [...TS_EXTENSIONS, ...JS_EXTENSIONS];

let cachedJiti: Jiti | null = null;

function getLocalXansqlEntry(): string | null {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(currentDir, "..", "index.ts");
  if (fs.existsSync(candidate)) return candidate;
  const distCandidate = path.resolve(currentDir, "..", "index.js");
  if (fs.existsSync(distCandidate)) return distCandidate;
  return null;
}

function getLocalSubmoduleFile(folder: string, subpath: string): string | null {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(currentDir, "..", folder, `${subpath}.ts`);
  if (fs.existsSync(candidate)) return candidate;
  const distCandidate = path.resolve(
    currentDir,
    "..",
    folder,
    `${subpath}.js`,
  );
  if (fs.existsSync(distCandidate)) return distCandidate;
  return null;
}

function getJiti(): Jiti {
  if (cachedJiti) return cachedJiti;

  const localEntry = getLocalXansqlEntry();
  const nodeModulesTarget = path.resolve(
    process.cwd(),
    "node_modules",
    "xansql",
  );
  const alias: Record<string, string> = {};
  if (localEntry && !fs.existsSync(nodeModulesTarget)) {
    alias.xansql = localEntry;
    for (const dialect of ["Mysql", "Postgres", "Sqlite"]) {
      const dialectFile = getLocalSubmoduleFile("dialect", `${dialect}/index`);
      if (dialectFile) {
        alias[`xansql/dialect/${dialect}`] = dialectFile;
      }
    }
    for (const cacheMod of ["Memory", "File", "Redis"]) {
      const cacheFile = getLocalSubmoduleFile("cache", `${cacheMod}/index`);
      if (cacheFile) {
        alias[`xansql/cache/${cacheMod}`] = cacheFile;
      }
    }
  }

  cachedJiti = createJiti(import.meta.url, {
    alias,
    interopDefault: false,
  });
  return cachedJiti;
}

export async function importModule(
  filePath: string,
): Promise<Record<string, any>> {
  const resolved = path.resolve(filePath);
  return (await getJiti().import(resolved)) as Record<string, any>;
}

export function findEntryFile(dir: string, baseName: string): string | null {
  for (const ext of ALL_EXTENSIONS) {
    const full = path.join(dir, `${baseName}${ext}`);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return full;
    }
  }
  return null;
}

export function isXansqlInstance(value: unknown): value is Xansql {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<PropertyKey, unknown>;
  if (candidate[XANSQL_INSTANCE] === true) return true;
  return (
    typeof candidate.query === "function" &&
    candidate.models instanceof Map &&
    typeof candidate.config === "object"
  );
}

export type LoadedDatabase = {
  name: string;
  dir: string;
  entryFile: string;
  db: Xansql;
};

export async function loadDatabase(
  rootDir: string,
  dbName: string,
): Promise<LoadedDatabase> {
  const dir = path.join(rootDir, dbName);
  const entryFile = findEntryFile(dir, "index");
  if (!entryFile) {
    throw new Error(
      `Missing index.ts (or index.js) in "${formatDisplayPath(dir)}". Export default your Xansql instance there.`,
    );
  }

  const mod = await importModule(entryFile);
  const db = mod.default;

  if (!isXansqlInstance(db)) {
    throw new Error(
      `"${formatDisplayPath(entryFile)}" must \`export default\` a Xansql instance.`,
    );
  }

  return { name: dbName, dir, entryFile, db };
}
