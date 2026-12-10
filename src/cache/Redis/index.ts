import { XansqlError } from "../../XansqlError.js";
import {
  deserializeBridgePayload,
  serializeBridgePayload,
} from "../../bridge.js";
import type { XansqlCacheAdapter } from "../../types.js";
import { createLazyDriver } from "../../utils/lazyDriver.js";

export type RedisLikeClient = {
  get: (key: string) => Promise<string | null> | string | null;
  set: (key: string, value: string, ...args: any[]) => Promise<unknown> | unknown;
  del: (...keys: any[]) => Promise<unknown> | unknown;
  psetex?: (key: string, milliseconds: number, value: string) => Promise<unknown>;
  pSetEx?: (key: string, milliseconds: number, value: string) => Promise<unknown>;
  keys?: (pattern: string) => Promise<string[]> | string[];
  scan?: (...args: any[]) => Promise<any>;
  scanIterator?: (options?: { MATCH?: string; COUNT?: number }) => AsyncIterable<any>;
  quit?: () => Promise<unknown> | unknown;
};

export type RedisCacheOptions = {
  client?: RedisLikeClient;
  url?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  db?: number;
  driver?: "ioredis" | "redis";
  prefix?: string;
  ttl?: number;
};

export type RedisCacheAdapterInstance = XansqlCacheAdapter & {
  close: () => Promise<void>;
};

async function createRedisClientFromOptions(
  options: RedisCacheOptions,
): Promise<RedisLikeClient> {
  const tryIoredis = async () => {
    const getter = createLazyDriver<RedisLikeClient>(
      "RedisCacheAdapter",
      "ioredis",
      (RedisCtor) => {
        if (options.url) {
          return new RedisCtor(options.url) as RedisLikeClient;
        }
        return new RedisCtor({
          host: options.host ?? "127.0.0.1",
          port: options.port ?? 6379,
          ...(options.username ? { username: options.username } : {}),
          ...(options.password ? { password: options.password } : {}),
          ...(options.db !== undefined ? { db: options.db } : {}),
        }) as RedisLikeClient;
      },
    );
    return getter();
  };

  const tryNodeRedis = async () => {
    const getter = createLazyDriver<RedisLikeClient>(
      "RedisCacheAdapter",
      "redis",
      async (redisMod) => {
        const createClient = redisMod.createClient ?? redisMod.default?.createClient;
        if (typeof createClient !== "function") {
          throw new XansqlError('Package "redis" does not export createClient().', {
            code: "CONFIG_ERROR",
          });
        }
        const url =
          options.url ??
          `redis://${options.username || options.password ? `${encodeURIComponent(options.username ?? "")}:${encodeURIComponent(options.password ?? "")}@` : ""}${options.host ?? "127.0.0.1"}:${options.port ?? 6379}${options.db !== undefined ? `/${options.db}` : ""}`;
        const client = createClient({ url });
        if (typeof client.connect === "function") {
          await client.connect();
        }
        return client as RedisLikeClient;
      },
    );
    return getter();
  };

  if (options.driver === "ioredis") {
    return tryIoredis();
  }
  if (options.driver === "redis") {
    return tryNodeRedis();
  }

  try {
    return await tryIoredis();
  } catch (ioErr: any) {
    try {
      return await tryNodeRedis();
    } catch {
      throw new XansqlError(
        `RedisCacheAdapter requires a "client" instance or an installed "ioredis" / "redis" package (${ioErr instanceof Error ? ioErr.message : String(ioErr)}).`,
        { code: "CONFIG_ERROR", cause: ioErr },
      );
    }
  }
}

export const RedisCacheAdapter = (
  options: RedisCacheOptions = {},
): RedisCacheAdapterInstance => {
  const prefix = options.prefix ?? "xansql:cache:";
  const defaultTtl =
    typeof options.ttl === "number" && options.ttl > 0 ? options.ttl : undefined;

  let clientPromise: Promise<RedisLikeClient> | null = options.client
    ? Promise.resolve(options.client)
    : null;
  let ownedClient = !options.client;

  const getClient = async (): Promise<RedisLikeClient> => {
    if (typeof window !== "undefined") {
      throw new XansqlError(
        "RedisCacheAdapter can only execute in a server environment.",
        { code: "CONFIG_ERROR" },
      );
    }
    if (!clientPromise) {
      clientPromise = createRedisClientFromOptions(options).catch((err) => {
        clientPromise = null;
        throw err;
      });
    }
    return clientPromise;
  };

  const fullKey = (key: string) => `${prefix}${key}`;

  return {
    async get(key: string) {
      const client = await getClient();
      const raw = await client.get(fullKey(key));
      if (raw === null || raw === undefined) return undefined;
      try {
        return deserializeBridgePayload(JSON.parse(raw));
      } catch {
        return raw;
      }
    },

    async set(key: string, value: unknown, ttlMs?: number) {
      const client = await getClient();
      const k = fullKey(key);
      const serialized = JSON.stringify(serializeBridgePayload(value));
      const ttl =
        typeof ttlMs === "number" && Number.isFinite(ttlMs) && ttlMs > 0
          ? Math.ceil(ttlMs)
          : defaultTtl !== undefined
            ? Math.ceil(defaultTtl)
            : undefined;

      if (ttl !== undefined) {
        if (typeof client.psetex === "function") {
          await client.psetex(k, ttl, serialized);
          return;
        }
        if (typeof client.pSetEx === "function") {
          await client.pSetEx(k, ttl, serialized);
          return;
        }
        await client.set(k, serialized, { PX: ttl });
        return;
      }

      await client.set(k, serialized);
    },

    async delete(key: string) {
      const client = await getClient();
      await client.del(fullKey(key));
    },

    async clear() {
      const client = await getClient();
      const pattern = `${prefix}*`;
      const matched: string[] = [];

      if (typeof client.scanIterator === "function") {
        for await (const item of client.scanIterator({
          MATCH: pattern,
          COUNT: 200,
        })) {
          if (Array.isArray(item)) {
            matched.push(...item.map(String));
          } else if (item !== undefined && item !== null) {
            matched.push(String(item));
          }
        }
      } else if (typeof client.scan === "function") {
        let cursor: string | number = "0";
        do {
          const res = await client.scan(cursor, "MATCH", pattern, "COUNT", 200);
          if (Array.isArray(res)) {
            cursor = res[0];
            if (Array.isArray(res[1])) {
              matched.push(...res[1].map(String));
            }
          } else if (res && typeof res === "object" && "cursor" in res) {
            cursor = String(res.cursor);
            if (Array.isArray(res.keys)) {
              matched.push(...res.keys.map(String));
            }
          } else {
            break;
          }
        } while (String(cursor) !== "0");
      } else if (typeof client.keys === "function") {
        const keys = await client.keys(pattern);
        matched.push(...keys);
      }

      if (matched.length > 0) {
        for (let i = 0; i < matched.length; i += 500) {
          const batch = matched.slice(i, i + 500);
          await client.del(...batch);
        }
      }
    },

    async close() {
      if (!ownedClient || !clientPromise) return;
      const client = await clientPromise;
      await client.quit?.();
      clientPromise = null;
      ownedClient = false;
    },
  };
};

export default RedisCacheAdapter;
