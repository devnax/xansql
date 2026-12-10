import type { DialectEngine } from "../../dialect/types.js";
import {
  escapeStringLiteral,
  quoteIdent,
} from "../../model/build/sqlUtils.js";
import type { ColumnSnapshot, ForeignKeyReference } from "./types.js";

export { quoteIdent };

export function escapeSqlString(
  value: string,
  engine?: DialectEngine,
): string {
  return escapeStringLiteral(value, engine);
}

export function formatDefaultLiteral(
  value: unknown,
  engine: DialectEngine,
): string | null {
  if (typeof value === "function") return null;
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") {
    if (engine === "sqlite") return value ? "1" : "0";
    return value ? "TRUE" : "FALSE";
  }
  if (typeof value === "string") return escapeSqlString(value, engine);
  if (value instanceof Date) return escapeSqlString(value.toISOString(), engine);
  if (typeof value === "object")
    return escapeSqlString(JSON.stringify(value), engine);
  return null;
}

function resolveNumberSqlType(
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string {
  if (meta.numericMode === "decimal") {
    const p = meta.precision ?? 10;
    const s = meta.scale ?? 2;
    return engine === "sqlite" ? "REAL" : `DECIMAL(${p}, ${s})`;
  }
  if (meta.numericMode === "float") {
    if (engine === "postgres") return "DOUBLE PRECISION";
    return engine === "mysql" ? "DOUBLE" : "REAL";
  }
  return engine === "mysql" ? "INT" : "INTEGER";
}

export function resolveColumnType(
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string {
  switch (meta.kind) {
    case "id":
      if (engine === "mysql") return "INT AUTO_INCREMENT PRIMARY KEY";
      if (engine === "postgres") return "SERIAL PRIMARY KEY";
      return "INTEGER PRIMARY KEY AUTOINCREMENT";
    case "string":
      if (engine === "sqlite") return "TEXT";
      if (meta.length && meta.length <= 65535) return `VARCHAR(${meta.length})`;
      return "TEXT";
    case "number":
      return resolveNumberSqlType(meta, engine);
    case "boolean":
      if (engine === "mysql") return "TINYINT(1)";
      return engine === "postgres" ? "BOOLEAN" : "INTEGER";
    case "date":
      if (engine === "mysql") return "DATETIME";
      return engine === "postgres" ? "TIMESTAMP" : "TEXT";
    case "enum": {
      const vals = meta.enumValues ?? [];
      if (engine === "mysql" && vals.length > 0) {
        return `ENUM(${vals.map((v) => escapeSqlString(v, engine)).join(", ")})`;
      }
      return "TEXT";
    }
    case "json":
    case "object":
    case "record":
    case "union":
    case "tuple":
    case "array":
      if (engine === "mysql") return "JSON";
      return engine === "postgres" ? "JSONB" : "TEXT";
    case "binary":
      return engine === "postgres" ? "BYTEA" : "BLOB";
    case "file":
      return engine === "mysql" ? "VARCHAR(512)" : "TEXT";
    case "one":
      return engine === "mysql" ? "INT" : "INTEGER";
    case "many":
      throw new Error("XQLMany is a virtual relation and has no SQL column.");
  }
}

export function columnDefinitionSql(
  columnName: string,
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string {
  const parts: string[] = [
    quoteIdent(columnName, engine),
    resolveColumnType(meta, engine),
  ];

  if (meta.kind === "id") return parts.join(" ");

  parts.push(meta.nullable ? "NULL" : "NOT NULL");
  if (meta.unique) parts.push("UNIQUE");

  if (meta.kind === "enum" && engine !== "mysql" && meta.enumValues?.length) {
    const allowed = meta.enumValues
      .map((v) => escapeSqlString(v, engine))
      .join(", ");
    parts.push(`CHECK (${quoteIdent(columnName, engine)} IN (${allowed}))`);
  }

  if (meta.defaultNow) {
    parts.push("DEFAULT CURRENT_TIMESTAMP");
  } else if (meta.hasDefault) {
    const literal = formatDefaultLiteral(meta.defaultValue, engine);
    if (literal !== null) parts.push(`DEFAULT ${literal}`);
  }

  if (meta.onUpdate && engine === "mysql" && meta.kind === "date") {
    parts.push("ON UPDATE CURRENT_TIMESTAMP");
  }

  return parts.join(" ");
}

export function createIndexSql(
  table: string,
  columnName: string,
  engine: DialectEngine,
): string {
  const indexName = `idx_${table}_${columnName}`;
  const ifNotExists = engine === "mysql" ? "" : "IF NOT EXISTS ";
  return `CREATE INDEX ${ifNotExists}${quoteIdent(indexName, engine)} ON ${quoteIdent(table, engine)} (${quoteIdent(columnName, engine)});`;
}

export function formatReferencesClause(
  ref: ForeignKeyReference,
  engine: DialectEngine,
): string {
  const parts = [
    `REFERENCES ${quoteIdent(ref.table, engine)} (${quoteIdent(ref.column, engine)})`,
  ];
  if (ref.onDelete) parts.push(`ON DELETE ${ref.onDelete}`);
  if (ref.onUpdate) parts.push(`ON UPDATE ${ref.onUpdate}`);
  return parts.join(" ");
}

export function foreignKeyConstraintSql(
  table: string,
  columnName: string,
  ref: ForeignKeyReference,
  engine: DialectEngine,
): string {
  const fkName = `fk_${table}_${columnName}`;
  return `CONSTRAINT ${quoteIdent(fkName, engine)} FOREIGN KEY (${quoteIdent(columnName, engine)}) ${formatReferencesClause(ref, engine)}`;
}
