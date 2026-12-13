import { XansqlError } from "../../XansqlError.js";
import type Model from "../../model/Model.js";
import { isManyField, isPlainObject } from "../../model/build/sqlUtils.js";

const JSON_FIELD_KINDS = new Set([
  "json",
  "object",
  "record",
  "union",
  "tuple",
  "array",
]);

export function coerceMutationData(
  model: Model,
  rawData: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [col, val] of Object.entries(rawData)) {
    if (val === undefined) continue;
    const field = model.schema[col];
    if (!field || isManyField(field)) continue;

    if (val === null) {
      out[col] = null;
      continue;
    }

    const kind = field.meta.kind;
    if (kind === "file") {
      out[col] = val;
      continue;
    }

    if (kind === "date") {
      if (val instanceof Date) {
        out[col] = val;
      } else if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) {
          if (field.meta.nullable) out[col] = null;
          continue;
        }
        const parsedDate = new Date(trimmed);
        if (Number.isNaN(parsedDate.getTime())) {
          throw new XansqlError(`Invalid date value for "${col}".`, {
            code: "INVALID_TYPE",
            field: col,
            model: model.constructor.name,
            table: model.table,
          });
        }
        out[col] = parsedDate;
      } else {
        out[col] = val;
      }
      continue;
    }

    if (kind === "number" || kind === "one" || kind === "id") {
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) {
          if (field.meta.nullable) out[col] = null;
          continue;
        }
        const num = Number(trimmed);
        if (!Number.isFinite(num)) {
          throw new XansqlError(`"${col}" must be a valid number.`, {
            code: "INVALID_TYPE",
            field: col,
            model: model.constructor.name,
            table: model.table,
          });
        }
        out[col] = num;
      } else {
        out[col] = val;
      }
      continue;
    }

    if (kind === "boolean") {
      if (typeof val === "string") {
        const low = val.trim().toLowerCase();
        out[col] = low === "true" || low === "1";
      } else {
        out[col] = Boolean(val);
      }
      continue;
    }

    if (JSON_FIELD_KINDS.has(kind) && typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) {
        if (field.meta.nullable) out[col] = null;
        continue;
      }
      try {
        out[col] = JSON.parse(trimmed);
      } catch {
        throw new XansqlError(`"${col}" must be valid JSON.`, {
          code: "INVALID_FORMAT",
          field: col,
          model: model.constructor.name,
          table: model.table,
        });
      }
      continue;
    }

    out[col] = val;
  }
  return out;
}

export function buildSearchWhere(
  model: Model,
  search: string | undefined,
  baseWhere: unknown,
): Record<string, any> | undefined {
  const trimmed = typeof search === "string" ? search.trim() : "";
  if (!trimmed) {
    return isPlainObject(baseWhere) ? (baseWhere as Record<string, any>) : undefined;
  }

  const orParts: Record<string, unknown>[] = [];
  for (const [col, field] of Object.entries(model.schema)) {
    if (field.meta.kind === "string") {
      orParts.push({ [col]: { contains: trimmed, mode: "insensitive" } });
    } else if (
      (field.meta.kind === "id" || field.meta.kind === "number") &&
      /^-?\d+(\.\d+)?$/.test(trimmed)
    ) {
      orParts.push({ [col]: Number(trimmed) });
    }
  }

  if (orParts.length === 0) {
    return isPlainObject(baseWhere) ? (baseWhere as Record<string, any>) : undefined;
  }

  const searchClause = orParts.length === 1 ? orParts[0] : { OR: orParts };
  if (isPlainObject(baseWhere) && Object.keys(baseWhere).length > 0) {
    return { AND: [baseWhere, searchClause] };
  }
  return searchClause;
}

function parseCsvRecords(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((v) => v.length > 0));
}

export function parseImportRows(
  model: Model,
  format: "json" | "csv",
  rawText: string,
): Record<string, unknown>[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new XansqlError("Import payload is empty.", {
      code: "INVALID_ARGS",
      table: model.table,
      action: "create",
    });
  }

  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new XansqlError("Import JSON must be a valid JSON array of objects.", {
        code: "INVALID_FORMAT",
        table: model.table,
        action: "create",
      });
    }
    if (!Array.isArray(parsed) || parsed.some((item) => !isPlainObject(item))) {
      throw new XansqlError("Import JSON must be an array of row objects.", {
        code: "INVALID_ARGS",
        table: model.table,
        action: "create",
      });
    }
    return parsed.map((item) => coerceMutationData(model, item));
  }

  const matrix = parseCsvRecords(trimmed);
  if (matrix.length < 2) {
    throw new XansqlError("CSV import requires a header row and at least one data row.", {
      code: "INVALID_ARGS",
      table: model.table,
      action: "create",
    });
  }

  const headers = matrix[0].map((h) => h.trim());
  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const vals = matrix[i];
    const rawObj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const col = headers[c];
      if (!col || !(col in model.schema)) continue;
      const cell = vals[c] ?? "";
      if (cell === "" && (model.schema[col].meta.nullable || model.schema[col].meta.kind === "id" || model.schema[col].meta.hasDefault)) {
        if (model.schema[col].meta.nullable && !model.schema[col].meta.hasDefault) {
          rawObj[col] = null;
        }
        continue;
      }
      rawObj[col] = cell;
    }
    rows.push(coerceMutationData(model, rawObj));
  }
  return rows;
}
