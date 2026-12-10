import fs from "node:fs";
import path from "node:path";

export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getMigrationsDir(dbDir: string, customDir?: string): string {
  return customDir
    ? path.resolve(process.cwd(), customDir)
    : path.join(dbDir, "migrations");
}

export function getSeedsDir(dbDir: string): string {
  return path.join(dbDir, "seed");
}

export function formatDisplayPath(targetPath: string): string {
  const rel = path.relative(process.cwd(), targetPath).replace(/\\/g, "/");
  if (!rel) return ".";
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    return rel;
  }
  return targetPath;
}

export function toSnakePlural(name: string): string {
  const snake = name
    .replace(/Schema$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
  return snake.endsWith("s") ? snake : `${snake}s`;
}

export function formatTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}` +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}
