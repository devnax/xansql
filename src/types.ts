import type { Context } from "xanout";
import type Xansql from "./Xansql.js";
import type { Dialect, DialectEngine, DialectResult } from "./dialect/types.js";
import type { FileHooks } from "httpseal/server";

export type XansqlQueryLog = {
  sql: string;
  params?: unknown[];
  durationMs: number;
  engine: DialectEngine;
  role?: "primary" | "replica";
};

export type XansqlReplicaStrategy = "round-robin" | "random";

export type XansqlReplicaConfig =
  | Dialect[]
  | {
      read: Dialect[];
      strategy?: XansqlReplicaStrategy;
      fallbackToPrimary?: boolean;
      sync?: boolean;
      syncRetries?: number;
      strictSync?: boolean;
    };

export type XansqlCacheAdapter = {
  get: (key: string) => Promise<unknown> | unknown;
  set: (
    key: string,
    value: unknown,
    ttlMs?: number,
  ) => Promise<void> | void;
  delete?: (key: string) => Promise<void> | void;
  clear?: () => Promise<void> | void;
};

export type XansqlCacheConfig = {
  ttl?: number;
  maxEntries?: number;
  adapter?: XansqlCacheAdapter;
};

export type XansqlCachePurgeTarget = {
  table?: string;
};

export type XansqlCachePurgeOptions = {
  all?: boolean;
  key?: string;
  keys?: string[];
  tag?: string;
  tags?: string[];
  table?: string;
  tables?: string[];
  shard?: XansqlShardKey;
  model?: XansqlCachePurgeTarget | (new () => XansqlCachePurgeTarget);
  models?: (XansqlCachePurgeTarget | (new () => XansqlCachePurgeTarget))[];
  expiredOnly?: boolean;
};

export type XansqlCacheOption =
  | boolean
  | number
  | {
      enabled?: boolean;
      ttl?: number;
      key?: string;
      tags?: string[];
    };

export type XansqlShardKey = string | number;

export type XansqlShardStrategy = "exact" | "hash";

export type XansqlShardsConfig =
  | Dialect[]
  | Record<string, Dialect>
  | {
      nodes?: Dialect[] | Record<string, Dialect>;
      strategy?: XansqlShardStrategy;
      engine?: DialectEngine;
      resolve?: (key: XansqlShardKey) => Dialect | Promise<Dialect>;
    };

export type XansqlTransactionOptions = {
  shard?: XansqlShardKey;
};

export type XansqlQueryOptions = {
  debug?: boolean;
  primary?: boolean;
  skipReplicaSync?: boolean;
  cache?: XansqlCacheOption;
  shard?: XansqlShardKey;
};

export type XansqlReplicaSyncOptions = {
  force?: boolean;
  index?: number;
};

export type XansqlReplicaSyncErrorInfo = {
  error: unknown;
  sql: string;
  params?: unknown[];
  replicaIndex: number;
};

export type XansqlModelHookAction =
  | "find"
  | "findOne"
  | "findById"
  | "paginate"
  | "aggregate"
  | "exists"
  | "count"
  | "min"
  | "max"
  | "sum"
  | "avg"
  | "create"
  | "update"
  | "delete";

export type XansqlModelHookContext = {
  db: Xansql;
  model: string;
  table: string;
  action: XansqlModelHookAction;
  shard?: XansqlShardKey;
};

export type XansqlBeforeHook<TArgs = any> = (
  args: TArgs,
  ctx: XansqlModelHookContext,
) => Promise<TArgs | void> | TArgs | void;

export type XansqlAfterHook<TResult = any, TArgs = any> = (
  results: TResult,
  args: TArgs,
  ctx: XansqlModelHookContext,
) => Promise<TResult | void> | TResult | void;

export type XansqlHooks = {
  beforeQuery?: (
    sql: string,
    params?: unknown[],
  ) => Promise<string | void> | string | void;
  afterQuery?: (
    sql: string,
    result: DialectResult,
    params?: unknown[],
  ) => Promise<DialectResult | void> | DialectResult | void;
  onError?: (error: unknown, sql: string, params?: unknown[]) => Promise<void> | void;
  onReplicaSyncError?: (info: XansqlReplicaSyncErrorInfo) => Promise<void> | void;
  beforeFind?: XansqlBeforeHook;
  afterFind?: XansqlAfterHook<any[]>;
  beforeAggregate?: XansqlBeforeHook;
  afterAggregate?: XansqlAfterHook<any[]>;
  beforeCreate?: XansqlBeforeHook;
  afterCreate?: XansqlAfterHook<Record<string, unknown>[]>;
  beforeUpdate?: XansqlBeforeHook;
  afterUpdate?: XansqlAfterHook<Record<string, unknown>[]>;
  beforeDelete?: XansqlBeforeHook;
  afterDelete?: XansqlAfterHook<Record<string, unknown>[]>;
};

export type XansqlMigrationsConfig = {
  dir?: string;
  table?: string;
};

export type XansqlRealtimeTransport = "sse" | "ws";

export type XansqlRealtimeAdapter = {
  publish: (channel: string, payload: string) => Promise<void> | void;
  subscribe: (
    channel: string,
    handler: (payload: string) => void,
  ) => Promise<(() => Promise<void> | void) | void> | (() => Promise<void> | void);
};

export type XansqlRealtimeConfig =
  | boolean
  | {
      transport?: XansqlRealtimeTransport;
      url?: string;
      path?: string;
      port?: number;
      debounceMs?: number;
      adapter?: XansqlRealtimeAdapter;
    };

export type XansqlRealtimeEvent = {
  model: string;
  table: string;
  action: "create" | "update" | "delete" | "emit";
  tables: string[];
  shard: XansqlShardKey | null;
  bucket: string;
  timestamp: number;
};

export type XansqlRealtimeQueryOption<TResult = any> = {
  bucket?: string;
  onUpdate: (data: TResult, event: XansqlRealtimeEvent) => void;
  onError?: (error: unknown) => void;
  signal?: AbortSignal;
};

export type XansqlBridgeAction =
  | "find"
  | "findOne"
  | "findById"
  | "aggregate"
  | "paginate"
  | "exists"
  | "count"
  | "min"
  | "max"
  | "sum"
  | "avg"
  | "create"
  | "update"
  | "delete"
  | "subscribe"
  | "unsubscribe";

export type XansqlBridgeAuthMeta = {
  model: string;
  action: XansqlBridgeAction;
  args: unknown;
};

export type XansqlConfig = {
  dialect?: Dialect;
  shards?: XansqlShardsConfig;
  replicas?: XansqlReplicaConfig;
  file?: string | FileHooks;
  debug?: boolean | ((log: XansqlQueryLog) => void);
  validate?: boolean;
  tablePrefix?: string;
  idleTimeout?: number;
  migrations?: XansqlMigrationsConfig;
  hooks?: XansqlHooks;
  cache?: XansqlCacheConfig;
  realtime?: XansqlRealtimeConfig;
  bridge?: {
    basepath: string;
    engine?: DialectEngine;
    authorized?: (
      ctx: Context,
      meta?: XansqlBridgeAuthMeta,
    ) => boolean | Promise<boolean>;
  };
};
