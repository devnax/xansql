import { XansqlError } from "../../XansqlError.js";
import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import { runAfterModelHook, runBeforeModelHook } from "../hooks.js";
import {
  findPrimaryKeyColumn,
  getModelDb,
  resolveRelationModel,
} from "../registry.js";
import type {
  ExportArgs,
  ExportFormat,
  ExportPayload,
  FindArgs,
} from "../types.js";
import FindExecutor from "./FindExecutor.js";
import {
  escapeStringLiteral,
  formatSqlValue,
  isManyField,
  isOneField,
  isPlainObject,
  quoteIdent,
} from "./sqlUtils.js";

const EXPORT_META: Record<ExportFormat, { mimeType: string; ext: string }> = {
  csv: { mimeType: "text/csv; charset=utf-8", ext: "csv" },
  tsv: { mimeType: "text/tab-separated-values; charset=utf-8", ext: "tsv" },
  json: { mimeType: "application/json; charset=utf-8", ext: "json" },
  ndjson: { mimeType: "application/x-ndjson; charset=utf-8", ext: "ndjson" },
  sql: { mimeType: "application/sql; charset=utf-8", ext: "sql" },
};

const EXPORT_ONLY_KEYS = new Set([
  "format",
  "headers",
  "batchSize",
  "bom",
  "delimiter",
  "pretty",
  "filename",
  "trigger",
]);

type ParsedExportOptions = {
  format: ExportFormat;
  headers?: Record<string, string>;
  batchSize: number;
  bom: boolean;
  delimiter?: string;
  pretty: boolean;
  filename?: string;
  trigger: boolean;
  findArgs: FindArgs<any>;
};

export function parseExportArgs(args?: ExportArgs<any>): ParsedExportOptions {
  const raw = (args ?? {}) as Record<string, unknown>;
  const format = (raw.format ?? "csv") as ExportFormat;
  if (!Object.prototype.hasOwnProperty.call(EXPORT_META, format)) {
    throw new XansqlError(
      `Unsupported export format "${String(format)}". Expected one of: ${Object.keys(EXPORT_META).join(", ")}.`,
      { code: "INVALID_VALUE", field: "format", action: "export" },
    );
  }

  const batchSize =
    raw.batchSize === undefined ? 500 : Number(raw.batchSize);
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new XansqlError(
      `Invalid export batchSize "${String(raw.batchSize)}". Expected a positive integer.`,
      { code: "INVALID_VALUE", field: "batchSize", action: "export" },
    );
  }

  if (
    raw.delimiter !== undefined &&
    (typeof raw.delimiter !== "string" || raw.delimiter.length === 0)
  ) {
    throw new XansqlError(
      `Invalid export delimiter. Expected a non-empty string.`,
      { code: "INVALID_VALUE", field: "delimiter", action: "export" },
    );
  }

  const findArgs: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!EXPORT_ONLY_KEYS.has(key) && value !== undefined) {
      findArgs[key] = value;
    }
  }

  return {
    format,
    headers: isPlainObject(raw.headers)
      ? (raw.headers as Record<string, string>)
      : undefined,
    batchSize,
    bom: Boolean(raw.bom),
    delimiter: raw.delimiter as string | undefined,
    pretty: Boolean(raw.pretty),
    filename: typeof raw.filename === "string" ? raw.filename : undefined,
    trigger: raw.trigger === undefined ? true : Boolean(raw.trigger),
    findArgs: findArgs as FindArgs<any>,
  };
}

export function stripExportTriggerArgs(
  args?: ExportArgs<any>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args ?? {})) {
    if (key !== "trigger" && value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

export function sanitizeExportFilename(name: string): string {
  const cleaned = name.replace(/[\r\n"\\\/]/g, "_").trim();
  return cleaned.length > 0 ? cleaned : "export";
}

export function buildExportResponse(
  payload: ExportPayload,
  trigger = true,
): Response {
  const safeFilename = sanitizeExportFilename(payload.filename);
  if (!trigger) {
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "X-Export-Format": payload.format,
        "X-Export-Filename": safeFilename,
        "X-Export-Count": String(payload.count),
      },
    });
  }

  return new Response(payload.data, {
    status: 200,
    headers: {
      "Content-Type": payload.mimeType,
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "X-Export-Format": payload.format,
      "X-Export-Filename": safeFilename,
      "X-Export-Count": String(payload.count),
    },
  });
}

export function triggerBrowserDownload(payload: ExportPayload): void {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof Blob === "undefined"
  ) {
    return;
  }
  const blob = new Blob([payload.data], { type: payload.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = sanitizeExportFilename(payload.filename);
  anchor.style.display = "none";
  document.body?.appendChild?.(anchor);
  anchor.click();
  anchor.remove?.();
  URL.revokeObjectURL(url);
}

function encodeBytesBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function jsonExportReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Uint8Array) {
    return encodeBytesBase64(value);
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  return value;
}

function flattenRow(
  row: Record<string, unknown>,
  prefix = "",
  out: Record<string, unknown> = {},
): Record<string, unknown> {
  for (const [key, value] of Object.entries(row)) {
    const pathKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value) && Object.keys(value).length > 0) {
      flattenRow(value, pathKey, out);
    } else {
      out[pathKey] = value;
    }
  }
  return out;
}

function collectSelectColumns(
  select: Record<string, any>,
  prefix = "",
  cols: string[] = [],
): string[] {
  for (const [key, value] of Object.entries(select)) {
    if (!value) continue;
    const pathKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      collectSelectColumns(value, pathKey, cols);
    } else {
      cols.push(pathKey);
    }
  }
  return cols;
}

function serializeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return encodeBytesBase64(value);
  if (typeof value === "object") {
    return JSON.stringify(value, jsonExportReplacer);
  }
  return String(value);
}

function escapeDelimited(cell: string, delimiter: string): string {
  if (
    cell.includes(delimiter) ||
    cell.includes('"') ||
    cell.includes("\n") ||
    cell.includes("\r")
  ) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function formatSqlExportLiteral(
  model: Model,
  column: string,
  value: unknown,
  engine: DialectEngine,
): string {
  if (value === null || value === undefined) return "NULL";

  const field = model.schema[column];
  if (field) {
    let rawValue: unknown = value;
    if (isOneField(field) && isPlainObject(value)) {
      const targetModel = resolveRelationModel(model, field.schema);
      const targetPk = findPrimaryKeyColumn(targetModel);
      rawValue = targetPk in value ? value[targetPk] : value;
    }
    try {
      return formatSqlValue(field, rawValue, engine, column);
    } catch {
      // Fall back for custom .transform() outputs (e.g. formatted IDs/dates)
    }
  }

  if (typeof value === "boolean") {
    if (engine === "sqlite") return value ? "1" : "0";
    return value ? "TRUE" : "FALSE";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "NULL";
  }
  if (value instanceof Date) {
    const formatted =
      engine === "mysql"
        ? value.toISOString().slice(0, 23).replace("T", " ")
        : value.toISOString();
    return escapeStringLiteral(formatted, engine);
  }
  if (value instanceof Uint8Array) {
    const hex = Array.from(value, (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    return engine === "postgres" ? `E'\\\\x${hex}'` : `X'${hex}'`;
  }
  if (typeof value === "object") {
    return escapeStringLiteral(
      JSON.stringify(value, jsonExportReplacer),
      engine,
    );
  }
  return escapeStringLiteral(String(value), engine);
}

class ExportExecutor {
  private readonly opts: ParsedExportOptions;

  constructor(
    args: ExportArgs<any> | undefined,
    private readonly model: Model,
  ) {
    this.opts = parseExportArgs(args);
  }

  private resolveBatchOrder(findArgs: FindArgs<any>): Record<string, any> {
    if (findArgs.order) return findArgs.order;
    if (Array.isArray(findArgs.group) && findArgs.group.length > 0) {
      return { [findArgs.group[0]]: "asc" };
    }
    if (Array.isArray(findArgs.distinct) && findArgs.distinct.length > 0) {
      return { [findArgs.distinct[0]]: "asc" };
    }
    const pkCol = findPrimaryKeyColumn(this.model);
    return { [pkCol]: "asc" };
  }

  private async fetchAllRows(): Promise<Record<string, unknown>[]> {
    const db = getModelDb(this.model);
    const activeFindArgs = await runBeforeModelHook(
      db,
      this.model,
      "export",
      "beforeFind",
      { ...this.opts.findArgs } as FindArgs<any>,
    );

    const requestedTake = activeFindArgs.limit?.take ?? 0;
    const baseSkip = activeFindArgs.limit?.skip ?? 0;
    const activeOrder = this.resolveBatchOrder(activeFindArgs);

    const rows: Record<string, unknown>[] = [];
    let consumed = 0;

    for (;;) {
      const remaining =
        requestedTake > 0 ? requestedTake - consumed : this.opts.batchSize;
      if (remaining <= 0) break;

      const take =
        requestedTake > 0
          ? Math.min(this.opts.batchSize, remaining)
          : this.opts.batchSize;

      const batchArgs: FindArgs<any> = {
        ...activeFindArgs,
        order: activeOrder,
        limit: {
          ...(activeFindArgs.limit ?? {}),
          take,
          skip: baseSkip + consumed,
        },
      };

      const rawBatch = await new FindExecutor(batchArgs, this.model).execute();
      if (rawBatch.length === 0) break;

      const batch = await runAfterModelHook(
        db,
        this.model,
        "export",
        "afterFind",
        rawBatch,
        batchArgs,
      );

      rows.push(...batch);
      consumed += rawBatch.length;
      if (rawBatch.length < take) break;
    }

    return rows;
  }

  private resolveTabularColumns(
    flatRows: Record<string, unknown>[],
  ): string[] {
    const seen = new Set<string>();
    const cols: string[] = [];

    for (const row of flatRows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          cols.push(key);
        }
      }
    }

    if (cols.length > 0) return cols;

    if (this.opts.headers && Object.keys(this.opts.headers).length > 0) {
      return Object.keys(this.opts.headers);
    }

    if (isPlainObject(this.opts.findArgs.select)) {
      return collectSelectColumns(this.opts.findArgs.select);
    }

    return Object.entries(this.model.schema)
      .filter(([, field]) => !isManyField(field))
      .map(([col]) => col);
  }

  private formatDelimited(rows: Record<string, unknown>[]): string {
    const delimiter =
      this.opts.delimiter ?? (this.opts.format === "tsv" ? "\t" : ",");
    const flatRows = rows.map((row) => flattenRow(row));
    const cols = this.resolveTabularColumns(flatRows);

    const headerRow = cols
      .map((col) =>
        escapeDelimited(this.opts.headers?.[col] ?? col, delimiter),
      )
      .join(delimiter);

    const lines = [headerRow];
    for (const row of flatRows) {
      lines.push(
        cols
          .map((col) => escapeDelimited(serializeCell(row[col]), delimiter))
          .join(delimiter),
      );
    }

    const body = lines.join("\n");
    return this.opts.bom ? `\uFEFF${body}` : body;
  }

  private formatSql(
    rows: Record<string, unknown>[],
    engine: DialectEngine,
  ): string {
    if (rows.length === 0) return "";
    const tableIdent = quoteIdent(this.model.table, engine);
    const statements: string[] = [];

    for (const row of rows) {
      const cols: string[] = [];
      const vals: string[] = [];

      for (const [col, val] of Object.entries(row)) {
        if (val === undefined) continue;
        const field = this.model.schema[col];
        if (field && isManyField(field)) continue;
        cols.push(quoteIdent(col, engine));
        vals.push(formatSqlExportLiteral(this.model, col, val, engine));
      }

      if (cols.length > 0) {
        statements.push(
          `INSERT INTO ${tableIdent} (${cols.join(", ")}) VALUES (${vals.join(", ")});`,
        );
      }
    }

    return statements.join("\n");
  }

  async execute(): Promise<ExportPayload> {
    const db = getModelDb(this.model);
    const rows = await this.fetchAllRows();
    const { format, pretty, filename } = this.opts;
    const meta = EXPORT_META[format];

    let data: string;
    if (format === "json") {
      data = JSON.stringify(rows, jsonExportReplacer, pretty ? 2 : 0);
    } else if (format === "ndjson") {
      data = rows.map((r) => JSON.stringify(r, jsonExportReplacer)).join("\n");
    } else if (format === "sql") {
      data = this.formatSql(rows, db.config.dialect.engine);
    } else {
      data = this.formatDelimited(rows);
    }

    return {
      data,
      format,
      mimeType: meta.mimeType,
      filename: filename ?? `${this.model.table}.${meta.ext}`,
      count: rows.length,
    };
  }
}

export default ExportExecutor;
