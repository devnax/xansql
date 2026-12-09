import type Xansql from "../../Xansql";
import type { DialectEngine } from "../../dialect/types";
import type Model from "../Model";
import type XQLField from "../fields/XQLField";
import type XQLMany from "../fields/XQLMany";
import type XQLOne from "../fields/XQLOne";

export function quoteIdent(name: string, engine: DialectEngine): string {
  return engine === "mysql" ? `\`${name}\`` : `"${name}"`;
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isRelationField(
  field: XQLField<any>,
): field is XQLOne<any> | XQLMany<any> {
  return field.meta.kind === "one" || field.meta.kind === "many";
}

export function isManyField(field: XQLField<any>): field is XQLMany<any> {
  return field.meta.kind === "many";
}

export function isOneField(field: XQLField<any>): field is XQLOne<any> {
  return field.meta.kind === "one";
}

export class AliasAllocator {
  private counter = 0;

  next(): string {
    return `t${this.counter++}`;
  }
}

export function assertColumnExists(
  model: Model,
  column: string,
  context: string,
): XQLField<any> {
  const field = model.schema[column];
  if (!field) {
    throw new Error(
      `Unknown column "${column}" in table "${model.table}" (${context}).`,
    );
  }
  return field;
}

export function assertScalarColumn(
  model: Model,
  column: string,
  context: string,
): XQLField<any> {
  const field = assertColumnExists(model, column, context);
  if (isManyField(field)) {
    throw new Error(
      `Virtual relation "${column}" in table "${model.table}" cannot be used in ${context}.`,
    );
  }
  return field;
}

export function getScalarColumns(model: Model): string[] {
  const cols: string[] = [];
  for (const [col, field] of Object.entries(model.schema)) {
    if (!isManyField(field)) {
      cols.push(col);
    }
  }
  return cols;
}

export function escapeStringLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function formatSqlValue(
  field: XQLField<any>,
  value: unknown,
  engine: DialectEngine,
  fieldName: string,
): string {
  if (value === null) {
    return "NULL";
  }

  const kind = field.meta.kind;

  if (kind === "one" || kind === "id") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(
        `Invalid value for "${fieldName}": expected number, received ${typeof value}.`,
      );
    }
    return String(value);
  }

  if (value instanceof Date) {
    const formatted =
      engine === "mysql"
        ? value.toISOString().slice(0, 23).replace("T", " ")
        : value.toISOString();
    return escapeStringLiteral(formatted);
  }

  if (typeof value === "boolean") {
    if (engine === "sqlite") return value ? "1" : "0";
    return value ? "TRUE" : "FALSE";
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid numeric value for "${fieldName}".`);
    }
    return String(value);
  }

  if (typeof value === "string") {
    return escapeStringLiteral(value);
  }

  if (value instanceof Uint8Array) {
    const hex = Array.from(value, (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    if (engine === "postgres") return `E'\\\\x${hex}'`;
    return `X'${hex}'`;
  }

  if (typeof value === "object") {
    return escapeStringLiteral(JSON.stringify(value));
  }

  return escapeStringLiteral(String(value));
}

const JSON_KINDS = new Set([
  "json",
  "object",
  "record",
  "union",
  "tuple",
  "array",
]);

export function parseSqlValue(field: XQLField<any>, raw: unknown): unknown {
  if (raw === null || raw === undefined) {
    return raw;
  }

  const kind = field.meta.kind;

  if (kind === "boolean") {
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "number") return raw !== 0;
    if (typeof raw === "string") return raw === "1" || raw.toLowerCase() === "true";
    return Boolean(raw);
  }

  if (kind === "number" || kind === "id" || kind === "one") {
    if (typeof raw === "number") return raw;
    const num = Number(raw);
    return Number.isNaN(num) ? raw : num;
  }

  if (kind === "date") {
    return raw instanceof Date ? raw : new Date(String(raw));
  }

  if (JSON_KINDS.has(kind)) {
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
    return raw;
  }

  return raw;
}

export async function prepareWriteSqlValue(
  db: Xansql,
  model: Model,
  column: string,
  field: XQLField<any>,
  rawValue: unknown,
  uploadedRefs: string[],
): Promise<string> {
  const engine = db.config.dialect.engine;

  if (
    field.meta.kind === "file" &&
    typeof File !== "undefined" &&
    rawValue instanceof File
  ) {
    field.validate(rawValue as any, column);
    const uploadedRef = await db.uploadFile(rawValue);
    uploadedRefs.push(uploadedRef);
    return escapeStringLiteral(uploadedRef);
  }

  if (
    field.meta.kind === "file" &&
    typeof rawValue === "string"
  ) {
    return escapeStringLiteral(rawValue);
  }

  if (isOneField(field)) {
    if (rawValue === null) {
      if (!field.meta.nullable) {
        throw new Error(`"${column}" in "${model.table}" cannot be null.`);
      }
      return "NULL";
    }
    if (typeof rawValue !== "number" || !Number.isInteger(rawValue) || rawValue < 1) {
      throw new Error(
        `Invalid foreign key value for "${column}" in "${model.table}". Expected a positive integer.`,
      );
    }
    return String(rawValue);
  }

  field.validate(rawValue as any, column);
  return formatSqlValue(field, rawValue, engine, column);
}

export async function cleanupFileRefs(
  db: Xansql,
  refs: string[],
): Promise<void> {
  if (refs.length === 0) return;

  for (const ref of refs) {
    try {
      await db.deleteFile(ref);
    } catch {
      // best-effort cleanup
    }
  }
}

