export type XansqlErrorCode =
  | "XANSQL_ERROR"
  | "VALIDATION_ERROR"
  | "REQUIRED_FIELD"
  | "NULL_NOT_ALLOWED"
  | "INVALID_TYPE"
  | "INVALID_FORMAT"
  | "INVALID_RANGE"
  | "INVALID_VALUE"
  | "UNKNOWN_COLUMN"
  | "INVALID_RELATION"
  | "INVALID_ARGS"
  | "QUERY_ERROR"
  | "BRIDGE_ERROR"
  | "CONFIG_ERROR"
  | "REPLICA_ERROR"
  | "SHARD_ERROR"
  | "SHARD_NOT_FOUND";

export type XansqlErrorOptions = {
  code?: XansqlErrorCode | string;
  model?: string;
  table?: string;
  field?: string;
  action?: string;
  value?: unknown;
  dbCode?: string | number;
  cause?: unknown;
};

export class XansqlError extends Error {
  readonly code: XansqlErrorCode | string;
  readonly model?: string;
  readonly table?: string;
  readonly field?: string;
  readonly action?: string;
  readonly value?: unknown;
  readonly dbCode?: string | number;

  constructor(message: string, options: XansqlErrorOptions = {}) {
    super(
      message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "XansqlError";
    this.code = options.code ?? "XANSQL_ERROR";
    if (options.model !== undefined) this.model = options.model;
    if (options.table !== undefined) this.table = options.table;
    if (options.field !== undefined) this.field = options.field;
    if (options.action !== undefined) this.action = options.action;
    if (options.value !== undefined) this.value = options.value;
    if (options.dbCode !== undefined) this.dbCode = options.dbCode;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      ...(this.model !== undefined ? { model: this.model } : {}),
      ...(this.table !== undefined ? { table: this.table } : {}),
      ...(this.field !== undefined ? { field: this.field } : {}),
      ...(this.action !== undefined ? { action: this.action } : {}),
      ...(this.dbCode !== undefined ? { dbCode: this.dbCode } : {}),
    };
  }
}

export function formatFieldLabel(field?: string, fallback = "Value"): string {
  return field ? `Field "${field}"` : fallback;
}

export function getValueTypeLabel(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (value instanceof Date) return "Date";
  return typeof value;
}

export function enrichXansqlError(
  err: unknown,
  context: Omit<XansqlErrorOptions, "cause">,
): XansqlError {
  if (err instanceof XansqlError) {
    const mergedCode =
      err.code !== "XANSQL_ERROR"
        ? err.code
        : (context.code ?? err.code);
    const mergedField = err.field ?? context.field;
    const mergedModel = err.model ?? context.model;
    const mergedTable = err.table ?? context.table;
    const mergedAction = err.action ?? context.action;
    const mergedValue = err.value !== undefined ? err.value : context.value;
    const mergedDbCode = err.dbCode ?? context.dbCode;

    if (
      mergedCode === err.code &&
      mergedField === err.field &&
      mergedModel === err.model &&
      mergedTable === err.table &&
      mergedAction === err.action &&
      mergedValue === err.value &&
      mergedDbCode === err.dbCode
    ) {
      return err;
    }

    return new XansqlError(err.message, {
      code: mergedCode,
      model: mergedModel,
      table: mergedTable,
      field: mergedField,
      action: mergedAction,
      value: mergedValue,
      dbCode: mergedDbCode,
      cause: err.cause ?? err,
    });
  }

  const rawCode =
    err && typeof err === "object" ? (err as { code?: unknown }).code : undefined;
  const dbCode =
    typeof rawCode === "string" || typeof rawCode === "number"
      ? rawCode
      : context.dbCode;
  const message = err instanceof Error ? err.message : String(err);

  return new XansqlError(message, {
    ...context,
    code: context.code ?? "XANSQL_ERROR",
    dbCode,
    cause: err,
  });
}

export default XansqlError;
