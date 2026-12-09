import type { Context } from "xanout";
import type { Dialect, DialectEngine, DialectResult } from "./dialect/types";
import type { FileHooks } from "httpseal/server";

export type XansqlQueryLog = {
  sql: string;
  durationMs: number;
  engine: DialectEngine;
};

export type XansqlHooks = {
  beforeQuery?: (sql: string) => Promise<string | void> | string | void;
  afterQuery?: (
    sql: string,
    result: DialectResult,
  ) => Promise<DialectResult | void> | DialectResult | void;
  onError?: (error: unknown, sql: string) => Promise<void> | void;
};

export type XansqlMigrationsConfig = {
  dir?: string;
  table?: string;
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
    authorized?: (ctx: Context) => boolean | Promise<boolean>;
  };
};
