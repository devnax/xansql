import type Xansql from "../../Xansql.js";
import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import type XQLField from "../fields/XQLField.js";
import type XQLMany from "../fields/XQLMany.js";
import type XQLOne from "../fields/XQLOne.js";
import { resolveRelationModel } from "../registry.js";

export function quoteIdent(name: string, engine: DialectEngine): string {
  if (name.includes("\0")) {
    throw new Error(`Invalid SQL identifier "${name}".`);
  }
  if (engine === "mysql") {
    return `\`${name.replace(/`/g, "``")}\``;
  }
  return `"${name.replace(/"/g, '""')}"`;
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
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

export function chunkValues<T>(items: T[], size = 500): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export class AliasAllocator {
  private counter = 0;

  next(): string {
    return `t${this.counter++}`;
  }
}

export class SqlParamBag {
  readonly values: unknown[] = [];

  constructor(private readonly engine: DialectEngine) {}

  add(value: unknown): string {
    this.values.push(value);
    if (this.engine === "postgres") {
      return `$${this.values.length}`;
    }
    return "?";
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

export function escapeStringLiteral(
  value: string,
  engine?: DialectEngine,
): string {
  if (value.includes("\0")) {
    throw new Error("String value cannot contain null bytes.");
  }
  let escaped = value.replace(/'/g, "''");
  if (engine === "mysql") {
    escaped = escaped.replace(/\\/g, "\\\\");
  }
  return `'${escaped}'`;
}

export function normalizeSqlParamValue(
  field: XQLField<any>,
  value: unknown,
  engine: DialectEngine,
  fieldName: string,
): unknown {
  if (value === null) {
    return null;
  }

  const kind = field.meta.kind;

  if (kind === "one" || kind === "id") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(
        `Invalid value for "${fieldName}": expected number, received ${typeof value}.`,
      );
    }
    return value;
  }

  if (value instanceof Date) {
    if (engine === "mysql") {
      return value.toISOString().slice(0, 23).replace("T", " ");
    }
    return value.toISOString();
  }

  if (typeof value === "boolean") {
    return engine === "sqlite" ? (value ? 1 : 0) : value;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid numeric value for "${fieldName}".`);
    }
    return value;
  }

  if (typeof value === "string") {
    return value;
  }

  if (value instanceof Uint8Array) {
    return value;
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

export function formatSqlValue(
  field: XQLField<any>,
  value: unknown,
  engine: DialectEngine,
  fieldName: string,
): string {
  const normalized = normalizeSqlParamValue(field, value, engine, fieldName);
  if (normalized === null) {
    return "NULL";
  }

  if (typeof normalized === "boolean") {
    if (engine === "sqlite") return normalized ? "1" : "0";
    return normalized ? "TRUE" : "FALSE";
  }

  if (typeof normalized === "number") {
    return String(normalized);
  }

  if (normalized instanceof Uint8Array) {
    const hex = Array.from(normalized, (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    if (engine === "postgres") return `E'\\\\x${hex}'`;
    return `X'${hex}'`;
  }

  return escapeStringLiteral(String(normalized), engine);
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
    if (typeof raw === "string")
      return raw === "1" || raw.toLowerCase() === "true";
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

function validateFileRefString(
  field: XQLField<any>,
  rawValue: string,
  column: string,
): void {
  if (rawValue.length === 0) {
    throw new Error(`${column} cannot be an empty file reference`);
  }
  if (rawValue.includes("\0") || rawValue.length > 512) {
    throw new Error(`Invalid file reference for "${column}"`);
  }
  void field;
}

export async function prepareWriteSqlParam(
  db: Xansql,
  model: Model,
  column: string,
  field: XQLField<any>,
  rawValue: unknown,
  uploadedRefs: string[],
): Promise<unknown> {
  const engine = db.config.dialect.engine;
  const shouldValidate = db.config.validate !== false;

  if (
    field.meta.kind === "file" &&
    typeof File !== "undefined" &&
    rawValue instanceof File
  ) {
    if (shouldValidate) {
      field.validate(rawValue as any, column);
    }
    const uploadedRef = await db.uploadFile(rawValue);
    uploadedRefs.push(uploadedRef);
    return uploadedRef;
  }

  if (field.meta.kind === "file" && typeof rawValue === "string") {
    if (shouldValidate) {
      validateFileRefString(field, rawValue, column);
    }
    return rawValue;
  }

  if (isOneField(field)) {
    if (rawValue === null) {
      if (!field.meta.nullable) {
        throw new Error(`"${column}" in "${model.table}" cannot be null.`);
      }
      return null;
    }
    if (
      typeof rawValue !== "number" ||
      !Number.isInteger(rawValue) ||
      rawValue < 1
    ) {
      throw new Error(
        `Invalid foreign key value for "${column}" in "${model.table}". Expected a positive integer.`,
      );
    }
    return rawValue;
  }

  if (shouldValidate) {
    field.validate(rawValue as any, column);
  }
  return normalizeSqlParamValue(field, rawValue, engine, column);
}

export async function uploadBridgeFiles(
  db: Xansql,
  model: Model,
  input: unknown,
  mode: "create" | "update",
  uploadedRefs: string[],
): Promise<unknown> {
  if (Array.isArray(input)) {
    return Promise.all(
      input.map((item) =>
        uploadBridgeFiles(db, model, item, mode, uploadedRefs),
      ),
    );
  }

  if (!isPlainObject(input)) {
    return input;
  }

  const out: Record<string, unknown> = {};
  const shouldValidate = db.config.validate !== false;

  for (const [col, val] of Object.entries(input)) {
    const field = model.schema[col];
    if (!field) {
      out[col] = val;
      continue;
    }

    if (isManyField(field) && val !== undefined) {
      const targetModel = resolveRelationModel(model, field.schema);
      if (mode === "update" && isPlainObject(val) && isPlainObject(val.data)) {
        out[col] = {
          ...val,
          data: await uploadBridgeFiles(
            db,
            targetModel,
            val.data,
            "update",
            uploadedRefs,
          ),
        };
      } else {
        out[col] = await uploadBridgeFiles(
          db,
          targetModel,
          val,
          "create",
          uploadedRefs,
        );
      }
      continue;
    }

    if (
      field.meta.kind === "file" &&
      typeof File !== "undefined" &&
      val instanceof File
    ) {
      if (shouldValidate) {
        field.validate(val as any, col);
      }
      const ref = await db.uploadFile(val);
      uploadedRefs.push(ref);
      out[col] = ref;
      continue;
    }

    out[col] = val;
  }

  return out;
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
