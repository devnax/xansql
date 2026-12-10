import type { Context } from "xanout";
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

export type XansqlQueryOptions = {
  debug?: boolean;
  primary?: boolean;
  skipReplicaSync?: boolean;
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
};

export type XansqlMigrationsConfig = {
  dir?: string;
  table?: string;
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
  | "delete";

export type XansqlBridgeAuthMeta = {
  model: string;
  action: XansqlBridgeAction;
  args: unknown;
};

export type XansqlConfig = {
  dialect?: Dialect;
  replicas?: XansqlReplicaConfig;
  file?: string | FileHooks;
  debug?: boolean | ((log: XansqlQueryLog) => void);
  validate?: boolean;
  tablePrefix?: string;
  migrations?: XansqlMigrationsConfig;
  hooks?: XansqlHooks;
  bridge?: {
    basepath: string;
    engine?: DialectEngine;
    authorized?: (
      ctx: Context,
      meta?: XansqlBridgeAuthMeta,
    ) => boolean | Promise<boolean>;
  };
};
