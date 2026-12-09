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
  execute: (sql: string) => Promise<DialectResult>;
};
