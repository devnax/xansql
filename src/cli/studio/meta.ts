import fs from "node:fs";
import path from "node:path";
import type Xansql from "../../Xansql.js";
import type Model from "../../model/Model.js";
import {
  isManyField,
  isOneField,
  quoteIdent,
} from "../../model/build/sqlUtils.js";
import {
  findPrimaryKeyColumn,
  resolveRelationModel,
} from "../../model/registry.js";
import type { XansqlShardsConfig } from "../../types.js";
import { getMigrationsDir } from "../utils/fs.js";

export type StudioColumnMeta = {
  name: string;
  kind: string;
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
  hasDefault: boolean;
  primary: boolean;
  defaultNow: boolean;
  onUpdate: boolean;
  enumValues?: readonly string[];
  minLength?: number;
  maxLength?: number;
  exactLength?: number;
  min?: number;
  max?: number;
  scale?: number;
  mimeTypes?: readonly string[];
  maxFileSize?: number;
  hasSeed: boolean;
  relation?: {
    type: "one" | "many";
    targetTable: string;
    targetPk: string;
    columnName?: string;
    onDelete?: string;
    onUpdate?: string;
  };
};

export type StudioModelMeta = {
  table: string;
  modelName: string;
  pkColumn: string;
  rowCount: number | null;
  hooks: string[];
  hasTransform: boolean;
  columns: StudioColumnMeta[];
};

export type StudioMigrationEntry = {
  name: string;
  applied: boolean;
  appliedAt?: string;
};

export type StudioMetaPayload = {
  dbName: string;
  engine: string;
  shards: string[];
  activeShard: string | null;
  features: {
    cache: boolean;
    replicas: number;
    shards: boolean;
    realtime: string | null;
    bridge: string | null;
    file: boolean;
    filePath?: string | null;
    hooks: string[];
    cacheConfig?: {
      ttl?: number;
      maxEntries?: number;
      adapter: string;
    };
    idleTimeout?: number;
    tablePrefix?: string;
  };
  replicas: {
    index: number;
    engine: string;
    healthy: boolean;
  }[];
  migrations: StudioMigrationEntry[];
  models: StudioModelMeta[];
};

export function extractConfiguredShardKeys(
  shardsConfig?: XansqlShardsConfig,
): string[] {
  if (!shardsConfig) return [];
  if (Array.isArray(shardsConfig)) {
    return shardsConfig.map((_, idx) => String(idx));
  }
  const rec = shardsConfig as Record<string, unknown>;
  const isConfigObj =
    "nodes" in rec || "strategy" in rec || "engine" in rec || "resolve" in rec;
  if (isConfigObj) {
    const nodes = rec.nodes;
    if (Array.isArray(nodes)) {
      return nodes.map((_, idx) => String(idx));
    }
    if (nodes && typeof nodes === "object") {
      return Object.keys(nodes as Record<string, unknown>);
    }
    return [];
  }
  return Object.keys(rec);
}

function serializeModelColumns(model: Model): StudioColumnMeta[] {
  const pkCol = findPrimaryKeyColumn(model);
  const cols: StudioColumnMeta[] = [];

  for (const [name, field] of Object.entries(model.schema)) {
    const meta = field.meta;
    let relation: StudioColumnMeta["relation"];

    if (isOneField(field)) {
      const targetModel = resolveRelationModel(model, field.schema);
      relation = {
        type: "one",
        targetTable: targetModel.table,
        targetPk: findPrimaryKeyColumn(targetModel),
        onDelete: field.onDeleteAction,
        onUpdate: field.onUpdateAction,
      };
    } else if (isManyField(field)) {
      const targetModel = resolveRelationModel(model, field.schema);
      relation = {
        type: "many",
        targetTable: targetModel.table,
        targetPk: findPrimaryKeyColumn(targetModel),
        columnName: field.columnName,
      };
    }

    cols.push({
      name,
      kind: meta.kind,
      nullable: meta.nullable,
      unique: meta.unique,
      indexed: meta.indexed,
      hasDefault: meta.hasDefault,
      primary: Boolean(meta.primary) || name === pkCol,
      defaultNow: Boolean(meta.defaultNow),
      onUpdate: Boolean(meta.onUpdate),
      ...(meta.enumValues ? { enumValues: meta.enumValues } : {}),
      ...(meta.minLength !== undefined ? { minLength: meta.minLength } : {}),
      ...(meta.maxLength !== undefined ? { maxLength: meta.maxLength } : {}),
      ...(meta.exactLength !== undefined ? { exactLength: meta.exactLength } : {}),
      ...(meta.min !== undefined ? { min: meta.min } : {}),
      ...(meta.max !== undefined ? { max: meta.max } : {}),
      ...(meta.scale !== undefined ? { scale: meta.scale } : {}),
      ...(meta.kind === "file" && meta.mimeTypes ? { mimeTypes: meta.mimeTypes } : {}),
      ...(meta.kind === "file" && meta.length !== undefined ? { maxFileSize: meta.length } : {}),
      hasSeed: meta.seed !== undefined,
      ...(relation ? { relation } : {}),
    });
  }

  return cols;
}

async function readMigrationsStatus(
  db: Xansql,
  dbDir?: string,
): Promise<StudioMigrationEntry[]> {
  const cfg = db.config;
  const engine = cfg.dialect.engine;
  const tableName = cfg.migrations?.table ?? "_xansql_migrations";
  const appliedMap = new Map<string, string>();

  try {
    const res = await db.query(
      `SELECT ${quoteIdent("name", engine)}, ${quoteIdent("applied_at", engine)} FROM ${quoteIdent(tableName, engine)} ORDER BY ${quoteIdent("id", engine)} ASC`,
      [],
      { primary: true },
    );
    for (const row of res.results) {
      if (typeof row.name === "string") {
        appliedMap.set(
          row.name,
          row.applied_at ? String(row.applied_at) : "",
        );
      }
    }
  } catch {
    // Migrations table may not exist yet before first migrate
  }

  const diskNames = new Set<string>();
  if (dbDir) {
    const migDir = getMigrationsDir(dbDir, cfg.migrations?.dir);
    if (fs.existsSync(migDir)) {
      for (const file of fs.readdirSync(migDir)) {
        if (file.endsWith(".sql")) {
          diskNames.add(file);
        }
      }
    }
  }

  const allNames = new Set<string>([...appliedMap.keys(), ...diskNames]);
  return [...allNames]
    .sort()
    .map((name) => ({
      name,
      applied: appliedMap.has(name),
      ...(appliedMap.has(name) ? { appliedAt: appliedMap.get(name) } : {}),
    }));
}

const MODEL_HOOK_NAMES = [
  "beforeCreate",
  "afterCreate",
  "beforeUpdate",
  "afterUpdate",
  "beforeDelete",
  "afterDelete",
  "beforeFind",
  "afterFind",
  "beforeAggregate",
  "afterAggregate",
] as const;

function extractModelHooks(model: Model): string[] {
  const rec = model as unknown as Record<string, unknown>;
  return MODEL_HOOK_NAMES.filter((h) => typeof rec[h] === "function");
}

function modelHasTransforms(model: Model): boolean {
  return Object.values(model.schema).some(
    (field) => Boolean(field.meta.hasTransform),
  );
}

export async function buildStudioMeta(
  db: Xansql,
  dbName: string,
  dbDir?: string,
  shard?: string,
): Promise<StudioMetaPayload> {
  return db.runWithShard(shard || undefined, async () => {
    const cfg = db.config;
    const engine = cfg.dialect.engine;
    const models: StudioModelMeta[] = [];

    for (const model of db.models.values()) {
      let rowCount: number | null = null;
      try {
        rowCount = await model.count(undefined, { primary: true });
      } catch {
        rowCount = null; // Table may not exist before push/migrate
      }

      models.push({
        table: model.table,
        modelName: model.constructor.name,
        pkColumn: findPrimaryKeyColumn(model),
        rowCount,
        hooks: extractModelHooks(model),
        hasTransform: modelHasTransforms(model),
        columns: serializeModelColumns(model),
      });
    }

    const migrations = await readMigrationsStatus(db, dbDir);
    const realtimeMode = db.hasRealtime
      ? typeof cfg.realtime === "object" && cfg.realtime?.transport === "ws"
        ? "ws"
        : "sse"
      : null;

    const globalHooks = cfg.hooks
      ? Object.entries(cfg.hooks)
          .filter(([, fn]) => typeof fn === "function")
          .map(([k]) => k)
      : [];
    const cacheConfig = cfg.cache
      ? {
          ...(cfg.cache.ttl !== undefined ? { ttl: cfg.cache.ttl } : {}),
          ...(cfg.cache.maxEntries !== undefined
            ? { maxEntries: cfg.cache.maxEntries }
            : {}),
          adapter: cfg.cache.adapter?.constructor?.name ?? "MemoryCacheAdapter",
        }
      : undefined;
    const filePath =
      typeof cfg.file === "string"
        ? cfg.file
        : cfg.file
          ? "custom-adapter"
          : null;

    return {
      dbName,
      engine,
      shards: extractConfiguredShardKeys(cfg.shards),
      activeShard: shard || null,
      features: {
        cache: Boolean(cfg.cache),
        replicas: db.replicaCount,
        shards: Boolean(cfg.shards),
        realtime: realtimeMode,
        bridge: cfg.bridge?.basepath ?? null,
        file: Boolean(cfg.file),
        filePath,
        hooks: globalHooks,
        ...(cacheConfig ? { cacheConfig } : {}),
        ...(cfg.idleTimeout !== undefined ? { idleTimeout: cfg.idleTimeout } : {}),
        ...(cfg.tablePrefix ? { tablePrefix: cfg.tablePrefix } : {}),
      },
      replicas: db.getReplicaStatus(),
      migrations,
      models,
    };
  });
}
