import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { getMigrationsDir } from "../utils/fs.js";
import type Xansql from "../../Xansql.js";
import { XansqlError } from "../../XansqlError.js";
import type Model from "../../model/Model.js";
import {
  isManyField,
  isOneField,
  isPlainObject,
} from "../../model/build/sqlUtils.js";
import {
  findPrimaryKeyColumn,
  resolveRelationModel,
} from "../../model/registry.js";
import type { ExportFormat } from "../../model/types.js";
import { seedModelWithFaker } from "../seed/generator.js";
import { generatePushSql } from "../sql/snapshot.js";
import {
  buildSearchWhere,
  coerceMutationData,
  parseImportRows,
} from "./helpers.js";
import { buildStudioMeta } from "./meta.js";
import { renderStudioHtml } from "./ui.js";

export type StudioServerOptions = {
  db: Xansql;
  dbName: string;
  dbDir?: string;
  port?: number;
  host?: string;
  defaultShard?: string;
  token?: string;
};

export type StudioServerInstance = {
  url: string;
  baseUrl: string;
  port: number;
  host: string;
  token: string;
  close: () => Promise<void>;
};

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
): void {
  const json = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(json);
}

function sendError(res: http.ServerResponse, err: unknown): void {
  if (err instanceof XansqlError) {
    sendJson(res, 400, {
      error: err.message,
      code: err.code,
      field: err.field,
      model: err.model,
      table: err.table,
      action: err.action,
    });
    return;
  }
  const message = err instanceof Error ? err.message : String(err);
  sendJson(res, 400, { error: message });
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, any>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 5 * 1024 * 1024) {
      throw new Error("Request body exceeds 5MB limit.");
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  const parsed = JSON.parse(text);
  return isPlainObject(parsed) ? parsed : {};
}

async function readMutatePayload(
  req: http.IncomingMessage,
): Promise<Record<string, any>> {
  const contentType = String(req.headers["content-type"] ?? "");
  if (contentType.toLowerCase().includes("multipart/form-data")) {
    const webReq = new Request("http://127.0.0.1/api/rows/mutate", {
      method: "POST",
      headers: req.headers as Record<string, string>,
      body: Readable.toWeb(req) as any,
      duplex: "half",
    } as any);
    const formData = await webReq.formData();
    const rawPayload = formData.get("payload");
    let parsed: unknown = {};
    if (typeof rawPayload === "string" && rawPayload.trim()) {
      parsed = JSON.parse(rawPayload);
    }
    const body: Record<string, any> = isPlainObject(parsed) ? parsed : {};
    if (!isPlainObject(body.data)) {
      body.data = {};
    }
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("file:")) continue;
      const col = key.slice(5);
      if (col && typeof File !== "undefined" && value instanceof File) {
        body.data[col] = value;
      }
    }
    return body;
  }
  return readJsonBody(req);
}

function getModelOrThrow(db: Xansql, table: unknown): Model {
  if (typeof table !== "string" || !table) {
    throw new XansqlError("Table name is required.", {
      code: "INVALID_ARGS",
      action: "studio",
    });
  }
  const model = db.models.get(table);
  if (!model) {
    throw new XansqlError(`Unknown model table "${table}".`, {
      code: "INVALID_ARGS",
      table,
      action: "studio",
    });
  }
  return model;
}

function buildStudioSelect(model: Model): Record<string, boolean> {
  const select: Record<string, boolean> = {};
  for (const [col, field] of Object.entries(model.schema)) {
    if (!isManyField(field)) {
      select[col] = true;
    }
  }
  return select;
}

export async function startStudioServer(
  options: StudioServerOptions,
): Promise<StudioServerInstance> {
  const { db, dbName, dbDir, defaultShard } = options;
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 4567;
  const token = options.token ?? crypto.randomBytes(24).toString("hex");

  const isAuthorized = (
    req: http.IncomingMessage,
    url: URL,
  ): boolean => {
    const headerToken = req.headers["x-studio-token"];
    if (typeof headerToken === "string" && headerToken === token) return true;
    const queryToken = url.searchParams.get("token");
    if (queryToken === token) return true;
    const cookies = parseCookies(req.headers.cookie);
    return cookies.xansql_studio_token === token;
  };

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://${host}:${requestedPort}`);
    const pathname = reqUrl.pathname;

    if (req.method === "GET" && pathname === "/") {
      if (!isAuthorized(req, reqUrl)) {
        res.statusCode = 401;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Unauthorized. Open Studio using the tokenized URL printed by the CLI.");
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Set-Cookie",
        `xansql_studio_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/`,
      );
      res.end(renderStudioHtml({ dbName, token, defaultShard: defaultShard ?? null }));
      return;
    }

    if (!pathname.startsWith("/api/")) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    if (!isAuthorized(req, reqUrl)) {
      sendJson(res, 401, { error: "Unauthorized studio request." });
      return;
    }

    try {
      if (req.method === "GET" && pathname === "/api/meta") {
        const shard = reqUrl.searchParams.get("shard") || defaultShard || undefined;
        const meta = await buildStudioMeta(db, dbName, dbDir, shard);
        sendJson(res, 200, meta);
        return;
      }

      if (req.method !== "POST") {
        sendJson(res, 405, { error: "Method not allowed." });
        return;
      }

      const body =
        pathname === "/api/rows/mutate"
          ? await readMutatePayload(req)
          : await readJsonBody(req);
      const shard =
        typeof body.shard === "string" && body.shard.length > 0
          ? body.shard
          : defaultShard || undefined;

      if (pathname === "/api/rows/paginate") {
        const model = getModelOrThrow(db, body.table);
        const page = Math.max(1, Number(body.page ?? 1));
        const perpage = Math.min(200, Math.max(1, Number(body.perpage ?? 25)));
        const where = buildSearchWhere(model, body.search, body.where);
        const pkCol = findPrimaryKeyColumn(model);
        const order = isPlainObject(body.order) ? body.order : { [pkCol]: "asc" };
        const transform = body.transform === true;
        const select = buildStudioSelect(model);

        const start = performance.now();
        const result = await model.paginate({
          page,
          perpage,
          where,
          order: order as any,
          select,
          primary: true,
          transform,
          shard,
        });
        const durationMs = Number((performance.now() - start).toFixed(2));
        sendJson(res, 200, { ...result, durationMs });
        return;
      }

      if (pathname === "/api/rows/mutate") {
        const model = getModelOrThrow(db, body.table);
        const action = body.action;
        const pkCol = findPrimaryKeyColumn(model);

        if (action === "create") {
          if (!isPlainObject(body.data)) {
            throw new XansqlError("Create payload requires a data object.", {
              code: "INVALID_ARGS",
              table: model.table,
              action: "create",
            });
          }
          const coerced = coerceMutationData(model, body.data);
          const created = await model.create({
            data: coerced as any,
            transform: false,
            shard,
          });
          sendJson(res, 200, { rows: created });
          return;
        }

        if (action === "update") {
          if (!isPlainObject(body.data)) {
            throw new XansqlError("Update payload requires a data object.", {
              code: "INVALID_ARGS",
              table: model.table,
              action: "update",
            });
          }
          const where = isPlainObject(body.where)
            ? body.where
            : body.pkValue !== undefined
              ? { [pkCol]: body.pkValue }
              : null;
          if (!where) {
            throw new XansqlError("Update requires where or pkValue.", {
              code: "INVALID_ARGS",
              table: model.table,
              action: "update",
            });
          }
          const coerced = coerceMutationData(model, body.data);
          const updated = await model.update({
            where: where as any,
            data: coerced as any,
            transform: false,
            shard,
          });
          sendJson(res, 200, { rows: updated });
          return;
        }

        if (action === "delete") {
          const where = isPlainObject(body.where)
            ? body.where
            : Array.isArray(body.pkValues) && body.pkValues.length > 0
              ? { [pkCol]: { in: body.pkValues } }
              : body.pkValue !== undefined
                ? { [pkCol]: body.pkValue }
                : null;
          if (!where) {
            throw new XansqlError("Delete requires where or pkValue.", {
              code: "INVALID_ARGS",
              table: model.table,
              action: "delete",
            });
          }
          const deleted = await model.delete({
            where: where as any,
            transform: false,
            shard,
          });
          sendJson(res, 200, { rows: deleted });
          return;
        }

        throw new XansqlError(`Unknown mutate action "${String(action)}".`, {
          code: "INVALID_ARGS",
          table: model.table,
        });
      }

      if (pathname === "/api/rows/export") {
        const model = getModelOrThrow(db, body.table);
        const format = (body.format ?? "csv") as ExportFormat;
        const where = buildSearchWhere(model, body.search, body.where);
        const pkCol = findPrimaryKeyColumn(model);
        const order = isPlainObject(body.order) ? body.order : { [pkCol]: "asc" };

        const response = await model.export({
          format,
          where,
          order: order as any,
          bom: Boolean(body.bom),
          pretty: format === "json",
          shard,
          trigger: false,
        });
        const payload = await response.json();
        sendJson(res, 200, payload);
        return;
      }

      if (pathname === "/api/rows/seed") {
        const model = getModelOrThrow(db, body.table);
        const count = Number(body.count ?? 10);
        const seedNum =
          body.seed !== undefined && body.seed !== "" ? Number(body.seed) : undefined;
        const reset = Boolean(body.reset);

        const result = await db.runWithShard(shard, () =>
          seedModelWithFaker(db, model, {
            count,
            seed: seedNum,
            reset,
          }),
        );
        sendJson(res, 200, result);
        return;
      }

      if (pathname === "/api/rows/detail") {
        const model = getModelOrThrow(db, body.table);
        const pkCol = findPrimaryKeyColumn(model);
        const pkValue = body.pkValue;
        if (pkValue === undefined || pkValue === null) {
          throw new XansqlError("pkValue is required.", {
            code: "INVALID_ARGS",
            table: model.table,
          });
        }
        const row = await model.findById(pkValue, {
          select: buildStudioSelect(model),
          primary: true,
          transform: body.transform === true,
          shard,
        });
        const children: Array<{
          relation: string;
          targetTable: string;
          count: number;
          rows: Record<string, unknown>[];
        }> = [];
        for (const [col, field] of Object.entries(model.schema)) {
          if (!isManyField(field)) continue;
          const targetModel = resolveRelationModel(model, field.schema);
          const fkCol = field.columnName;
          const [cnt, childRows] = await Promise.all([
            targetModel.count({ [fkCol]: pkValue } as any, { primary: true, shard }),
            targetModel.find({
              where: { [fkCol]: pkValue } as any,
              select: buildStudioSelect(targetModel),
              limit: { take: 20, skip: 0 },
              primary: true,
              transform: false,
              shard,
            }),
          ]);
          children.push({
            relation: col,
            targetTable: targetModel.table,
            count: cnt,
            rows: childRows,
          });
        }
        void pkCol;
        sendJson(res, 200, { row, children });
        return;
      }

      if (pathname === "/api/rows/import") {
        const model = getModelOrThrow(db, body.table);
        const format = body.format === "csv" ? "csv" : "json";
        const parsedRows = parseImportRows(
          model,
          format,
          String(body.data ?? ""),
        );
        const chunkSize = 50;
        let inserted = 0;
        for (let i = 0; i < parsedRows.length; i += chunkSize) {
          const created = await model.create({
            data: parsedRows.slice(i, i + chunkSize) as any,
            transform: false,
            shard,
          });
          inserted += created.length;
        }
        sendJson(res, 200, { table: model.table, inserted });
        return;
      }

      if (pathname === "/api/relation-options") {
        const model = getModelOrThrow(db, body.table);
        const column = String(body.column ?? "");
        const field = model.schema[column];
        if (!field || !isOneField(field)) {
          sendJson(res, 200, { options: [], selected: null });
          return;
        }
        const targetModel = resolveRelationModel(model, field.schema);
        const targetPk = findPrimaryKeyColumn(targetModel);
        const labelCols = Object.keys(targetModel.schema)
          .filter(
            (k) =>
              k !== targetPk && targetModel.schema[k].meta.kind === "string",
          )
          .slice(0, 2);

        const formatOpt = (row: Record<string, unknown>) => {
          const pkStr = String(row[targetPk]);
          const parts = labelCols
            .map((k) => row[k])
            .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
            .map((v) => String(v));
          return {
            value: row[targetPk],
            label: parts.length > 0 ? `${pkStr} — ${parts.join(" · ")}` : pkStr,
          };
        };

        const search = typeof body.search === "string" ? body.search : undefined;
        const take = Math.min(50, Math.max(5, Number(body.limit ?? 20)));
        const where = buildSearchWhere(targetModel, search, undefined);
        const rows = await targetModel.find({
          where,
          limit: { take, skip: 0 },
          order: { [targetPk]: "asc" },
          primary: true,
          transform: false,
          shard,
        });

        let selected: { value: unknown; label: string } | null = null;
        if (
          body.value !== undefined &&
          body.value !== null &&
          body.value !== ""
        ) {
          const existing = await targetModel.findById(body.value, {
            primary: true,
            transform: false,
            shard,
          });
          if (existing) {
            selected = formatOpt(existing);
          }
        }

        sendJson(res, 200, {
          options: rows.map(formatOpt),
          selected,
          targetTable: targetModel.table,
        });
        return;
      }

      if (pathname === "/api/sql") {
        const sql = typeof body.sql === "string" ? body.sql.trim() : "";
        if (!sql) {
          throw new XansqlError("SQL statement is required.", {
            code: "INVALID_ARGS",
            action: "sql",
          });
        }
        const start = performance.now();
        const result = await db.query(sql, [], { shard });
        const durationMs = Number((performance.now() - start).toFixed(2));
        sendJson(res, 200, {
          results: result.results,
          insertId: result.insertId,
          affectedRows: result.affectedRows,
          durationMs,
        });
        return;
      }

      if (pathname === "/api/ops") {
        const action = body.action;
        if (action === "purgeCache") {
          const opts: Record<string, unknown> = {};
          if (body.expiredOnly) opts.expiredOnly = true;
          if (typeof body.table === "string" && body.table) opts.table = body.table;
          if (typeof body.tag === "string" && body.tag) opts.tag = body.tag;
          if (typeof body.key === "string" && body.key) opts.key = body.key;
          if (shard) opts.shard = shard;
          const hasFilter = Boolean(opts.expiredOnly || opts.table || opts.tag || opts.key || opts.shard);
          if (!hasFilter || body.all) {
            opts.all = true;
          }
          const removed = await db.purgeCache(opts as any);
          sendJson(res, 200, { action, removed });
          return;
        }

        if (action === "readMigration") {
          const name = typeof body.name === "string" ? path.basename(body.name) : "";
          if (!dbDir || !name || !name.endsWith(".sql")) {
            sendJson(res, 200, { action, name, sql: null });
            return;
          }
          const migDir = getMigrationsDir(dbDir, db.config.migrations?.dir);
          const filePath = path.join(migDir, name);
          const sql = fs.existsSync(filePath)
            ? fs.readFileSync(filePath, "utf8")
            : null;
          sendJson(res, 200, { action, name, sql });
          return;
        }

        if (action === "syncReplicas") {
          const summary = await db.syncReplicas({ force: Boolean(body.force) });
          sendJson(res, 200, {
            action,
            summary,
            replicas: db.getReplicaStatus(),
          });
          return;
        }

        if (action === "previewPush") {
          const statements = await db.runWithShard(shard, async () => {
            return generatePushSql(db.models, db.config.dialect.engine);
          });
          sendJson(res, 200, { action, statements });
          return;
        }

        if (action === "pushSchema") {
          const statements = await db.runWithShard(shard, async () => {
            const engine = db.config.dialect.engine;
            const stmts = generatePushSql(db.models, engine);
            const disableFkSql =
              engine === "mysql"
                ? "SET FOREIGN_KEY_CHECKS = 0;"
                : engine === "sqlite"
                  ? "PRAGMA foreign_keys = OFF;"
                  : null;
            const enableFkSql =
              engine === "mysql"
                ? "SET FOREIGN_KEY_CHECKS = 1;"
                : engine === "sqlite"
                  ? "PRAGMA foreign_keys = ON;"
                  : null;
            if (disableFkSql) await db.query(disableFkSql);
            try {
              for (const sql of stmts) {
                await db.query(sql);
              }
            } finally {
              if (enableFkSql) await db.query(enableFkSql);
            }
            return stmts.length;
          });
          sendJson(res, 200, { action, statements });
          return;
        }

        throw new XansqlError(`Unknown ops action "${String(action)}".`, {
          code: "INVALID_ARGS",
        });
      }

      sendJson(res, 404, { error: "Unknown studio API endpoint." });
    } catch (err) {
      sendError(res, err);
    }
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    server.once("error", onError);
    server.listen(requestedPort, host, () => {
      server.off("error", onError);
      resolve();
    });
  });

  const addr = server.address() as { port: number };
  const baseUrl = `http://${host}:${addr.port}`;
  const url = `${baseUrl}/?token=${encodeURIComponent(token)}`;

  return {
    url,
    baseUrl,
    port: addr.port,
    host,
    token,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
