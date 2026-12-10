import { XansqlError } from "../../XansqlError.js";
import {
  deserializeBridgePayload,
  serializeBridgePayload,
} from "../../bridge.js";
import type { XansqlCacheAdapter } from "../../types.js";

export type FileCacheOptions = {
  dir?: string;
  ttl?: number;
  prefix?: string;
};

type DiskCacheRecord = {
  expiresAt: number | null;
  payload: unknown;
};

type NodeMods = {
  fs: typeof import("node:fs/promises");
  path: typeof import("node:path");
  crypto: typeof import("node:crypto");
};

export const FileCacheAdapter = (
  dirOrOptions: string | FileCacheOptions = {},
): XansqlCacheAdapter => {
  const opts =
    typeof dirOrOptions === "string" ? { dir: dirOrOptions } : dirOrOptions;
  const cacheDir = opts.dir ?? "./.xansql-cache";
  const prefix = (opts.prefix ?? "xan_").replace(/[^a-zA-Z0-9_-]/g, "_");
  const defaultTtl =
    typeof opts.ttl === "number" && opts.ttl > 0 ? opts.ttl : undefined;

  let modsPromise: Promise<NodeMods> | null = null;
  let dirReadyPromise: Promise<void> | null = null;

  const getMods = async (): Promise<NodeMods> => {
    if (typeof window !== "undefined") {
      throw new XansqlError(
        "FileCacheAdapter can only execute in a server environment.",
        { code: "CONFIG_ERROR" },
      );
    }
    if (!modsPromise) {
      const fsPkg = "node:fs/promises";
      const pathPkg = "node:path";
      const cryptoPkg = "node:crypto";
      modsPromise = Promise.all([
        import(/* @vite-ignore */ fsPkg),
        import(/* @vite-ignore */ pathPkg),
        import(/* @vite-ignore */ cryptoPkg),
      ]).then(([fs, path, crypto]) => ({ fs, path, crypto }));
    }
    return modsPromise;
  };

  const ensureDir = async (): Promise<NodeMods> => {
    const mods = await getMods();
    if (!dirReadyPromise) {
      dirReadyPromise = mods.fs
        .mkdir(cacheDir, { recursive: true })
        .then(() => undefined)
        .catch((err) => {
          dirReadyPromise = null;
          throw err;
        });
    }
    await dirReadyPromise;
    return mods;
  };

  const getFilePath = (mods: NodeMods, key: string): string => {
    const hash = mods.crypto
      .createHash("sha256")
      .update(key)
      .digest("hex");
    return mods.path.join(cacheDir, `${prefix}${hash}.json`);
  };

  return {
    async get(key: string) {
      const mods = await getMods();
      const filePath = getFilePath(mods, key);
      let raw: string;
      try {
        raw = await mods.fs.readFile(filePath, "utf8");
      } catch (err: any) {
        if (err?.code === "ENOENT") return undefined;
        throw err;
      }

      let parsed: DiskCacheRecord;
      try {
        parsed = JSON.parse(raw) as DiskCacheRecord;
      } catch {
        return undefined;
      }

      if (
        parsed.expiresAt !== null &&
        typeof parsed.expiresAt === "number" &&
        Date.now() >= parsed.expiresAt
      ) {
        await mods.fs.unlink(filePath).catch(() => {});
        return undefined;
      }

      return deserializeBridgePayload(parsed.payload);
    },

    async set(key: string, value: unknown, ttlMs?: number) {
      const mods = await ensureDir();
      const filePath = getFilePath(mods, key);
      const ttl =
        typeof ttlMs === "number" && Number.isFinite(ttlMs) && ttlMs > 0
          ? ttlMs
          : defaultTtl;

      const record: DiskCacheRecord = {
        expiresAt: ttl !== undefined ? Date.now() + ttl : null,
        payload: serializeBridgePayload(value),
      };

      await mods.fs.writeFile(filePath, JSON.stringify(record), "utf8");
    },

    async delete(key: string) {
      const mods = await getMods();
      const filePath = getFilePath(mods, key);
      await mods.fs.unlink(filePath).catch((err: any) => {
        if (err?.code !== "ENOENT") throw err;
      });
    },

    async clear() {
      const mods = await getMods();
      let entries: string[];
      try {
        entries = await mods.fs.readdir(cacheDir);
      } catch (err: any) {
        if (err?.code === "ENOENT") return;
        throw err;
      }

      await Promise.all(
        entries
          .filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
          .map((name) =>
            mods.fs.unlink(mods.path.join(cacheDir, name)).catch((err: any) => {
              if (err?.code !== "ENOENT") throw err;
            }),
          ),
      );
    },
  };
};

export default FileCacheAdapter;
