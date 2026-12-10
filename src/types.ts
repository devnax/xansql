import type { Context } from "xanout";
import type { Dialect, DialectEngine, DialectResult } from "./dialect/types.js";
import type { FileHooks } from "httpseal/server";

export type XansqlQueryLog = {
  sql: string;
  params?: unknown[];
  durationMs: number;
  engine: DialectEngine;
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
