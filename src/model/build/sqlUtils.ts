import type Xansql from "../../Xansql.js";
import {
  XansqlError,
  enrichXansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import type XQLField from "../fields/XQLField.js";
import type XQLMany from "../fields/XQLMany.js";
import type XQLOne from "../fields/XQLOne.js";
import { findPrimaryKeyColumn, resolveRelationModel } from "../registry.js";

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
    throw new XansqlError(
      `Unknown column "${column}" in model "${model.constructor.name}" (table "${model.table}", ${context}).`,
      {
        code: "UNKNOWN_COLUMN",
        model: model.constructor.name,
        table: model.table,
        field: column,
        action: context,
      },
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
    throw new XansqlError(
      `Virtual relation "${column}" in model "${model.constructor.name}" (table "${model.table}") cannot be used in ${context}.`,
      {
        code: "INVALID_RELATION",
        model: model.constructor.name,
        table: model.table,
        field: column,
        action: context,
      },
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
      throw new XansqlError(
        `${formatFieldLabel(fieldName)} must be a valid number (received ${getValueTypeLabel(value)}).`,
        { code: "INVALID_TYPE", field: fieldName },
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
      throw new XansqlError(
        `${formatFieldLabel(fieldName)} must be a finite number.`,
        { code: "INVALID_TYPE", field: fieldName },
      );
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
    throw new XansqlError(
      `${formatFieldLabel(column)} cannot be an empty file reference.`,
      { code: "INVALID_VALUE", field: column },
    );
  }
  if (rawValue.includes("\0") || rawValue.length > 512) {
    throw new XansqlError(
      `${formatFieldLabel(column)} has an invalid file reference.`,
      { code: "INVALID_FORMAT", field: column },
    );
  }
  void field;
}

export function validateWriteFieldValue(
  db: Xansql,
  model: Model,
  column: string,
  field: XQLField<any>,
  rawValue: unknown,
): void {
  const shouldValidate = db.config.validate !== false;
  const modelContext = {
    model: model.constructor.name,
    table: model.table,
    field: column,
  };

  try {
    if (
      field.meta.kind === "file" &&
      typeof File !== "undefined" &&
      rawValue instanceof File
    ) {
      if (shouldValidate) {
        field.validate(rawValue as any, column);
      }
      return;
    }

    if (field.meta.kind === "file" && typeof rawValue === "string") {
      if (shouldValidate) {
        validateFileRefString(field, rawValue, column);
      }
      return;
    }

    if (isOneField(field)) {
      if (rawValue === null) {
        if (!field.meta.nullable) {
          throw new XansqlError(
            `${formatFieldLabel(column)} cannot be null.`,
            { ...modelContext, code: "NULL_NOT_ALLOWED" },
          );
        }
        return;
      }
      if (
        typeof rawValue !== "number" ||
        !Number.isInteger(rawValue) ||
        rawValue < 1
      ) {
        throw new XansqlError(
          `${formatFieldLabel(column)} must be a positive integer foreign key.`,
          { ...modelContext, code: "INVALID_TYPE" },
        );
      }
      return;
    }

    if (shouldValidate) {
      field.validate(rawValue as any, column);
    }
    normalizeSqlParamValue(field, rawValue, db.config.dialect.engine, column);
  } catch (err) {
    throw enrichXansqlError(err, modelContext);
  }
}

export function resolveCreateFieldValue(
  model: Model,
  column: string,
  field: XQLField<any>,
  data: Record<string, unknown>,
): unknown {
  if (column in data && data[column] !== undefined) {
    return data[column];
  }
  if (field.meta.defaultNow || field.meta.onUpdate) {
    return new Date();
  }
  if (field.meta.hasDefault) {
    return typeof field.meta.defaultValue === "function"
      ? (field.meta.defaultValue as () => unknown)()
      : field.meta.defaultValue;
  }
  if (isOneField(field) && !field.meta.nullable) {
    throw new XansqlError(
      `${formatFieldLabel(column)} is required.`,
      {
        code: "REQUIRED_FIELD",
        model: model.constructor.name,
        table: model.table,
        field: column,
        action: "create",
      },
    );
  }
  if (field.meta.nullable) {
    return null;
  }
  return undefined;
}

export function validateCreateItemShape(
  model: Model,
  item: unknown,
): asserts item is Record<string, unknown> {
  if (!isPlainObject(item)) {
    throw new XansqlError(
      `Expected "data" item for model "${model.constructor.name}" to be an object.`,
      {
        code: "INVALID_ARGS",
        model: model.constructor.name,
        table: model.table,
        action: "create",
      },
    );
  }
  for (const col of Object.keys(item)) {
    assertColumnExists(model, col, "create");
  }
}

export function validateBridgeCreateData(
  db: Xansql,
  model: Model,
  data: unknown,
  parentFkCol?: string,
): void {
  const items = Array.isArray(data) ? data : [data];

  for (const item of items) {
    validateCreateItemShape(model, item);
  }

  for (const item of items) {
    for (const [col, field] of Object.entries(model.schema)) {
      if (isManyField(field)) {
        if (col in item && item[col] !== undefined) {
          const targetModel = resolveRelationModel(model, field.schema);
          const relItems = Array.isArray(item[col]) ? item[col] : [item[col]];
          for (const child of relItems) {
            if (!isPlainObject(child)) {
              throw new XansqlError(
                `Invalid nested relation item for "${col}" in model "${model.constructor.name}".`,
                {
                  code: "INVALID_RELATION",
                  model: model.constructor.name,
                  table: model.table,
                  field: col,
                  action: "create",
                },
              );
            }
          }
          validateBridgeCreateData(db, targetModel, relItems, field.columnName);
        }
        continue;
      }

      if (field.meta.kind === "id") {
        if (col in item && item[col] !== undefined) {
          validateWriteFieldValue(db, model, col, field, item[col]);
        }
        continue;
      }

      if (parentFkCol && col === parentFkCol && !(col in item && item[col] !== undefined)) {
        continue;
      }

      const resolved = resolveCreateFieldValue(model, col, field, item);
      validateWriteFieldValue(db, model, col, field, resolved);
    }
  }
}

export function validateBridgeUpdateArgs(
  model: Model,
  args: { data?: unknown; where?: unknown },
): void {
  const ctx = {
    model: model.constructor.name,
    table: model.table,
    action: "update",
  };
  if (!isPlainObject(args.data)) {
    throw new XansqlError(
      `Expected "data" for "${model.constructor.name}.update" to be an object.`,
      { ...ctx, code: "INVALID_ARGS" },
    );
  }
  if (
    !args.where ||
    (!isPlainObject(args.where) && !Array.isArray(args.where))
  ) {
    throw new XansqlError(
      `"where" is required for "${model.constructor.name}.update".`,
      { ...ctx, code: "INVALID_ARGS" },
    );
  }
  const pkCol = findPrimaryKeyColumn(model);
  if (pkCol in args.data) {
    throw new XansqlError(
      `Cannot update primary key "${pkCol}" in model "${model.constructor.name}".`,
      { ...ctx, code: "INVALID_ARGS", field: pkCol },
    );
  }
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
  validateWriteFieldValue(db, model, column, field, rawValue);

  if (
    field.meta.kind === "file" &&
    typeof File !== "undefined" &&
    rawValue instanceof File
  ) {
    const uploadedRef = await db.uploadFile(rawValue);
    uploadedRefs.push(uploadedRef);
    return uploadedRef;
  }

  if (field.meta.kind === "file" && typeof rawValue === "string") {
    return rawValue;
  }

  if (isOneField(field)) {
    return rawValue;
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
