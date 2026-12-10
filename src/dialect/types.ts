export type DialectEngine = "mysql" | "postgres" | "sqlite";

export type DialectRow = Record<string, any>;

export type DialectResult<R = DialectRow> = {
  results: R[];
  insertId: number | null;
  affectedRows: number;
};

export type Dialect = {
  engine: DialectEngine;
  supportsTransactions?: boolean;
  filePath?: string;
  execute: (sql: string, params?: unknown[]) => Promise<DialectResult>;
  withConnection?: <T>(fn: (connDialect: Dialect) => Promise<T>) => Promise<T>;
  backupTo?: (targetPath: string) => Promise<void>;
  close?: () => Promise<void> | void;
};
