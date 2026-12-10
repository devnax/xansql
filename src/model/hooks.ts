import type Xansql from "../Xansql.js";
import type {
  XansqlAfterHook,
  XansqlBeforeHook,
  XansqlModelHookAction,
  XansqlModelHookContext,
} from "../types.js";
import type Model from "./Model.js";

export type BeforeHookName =
  | "beforeFind"
  | "beforeAggregate"
  | "beforeCreate"
  | "beforeUpdate"
  | "beforeDelete";

export type AfterHookName =
  | "afterFind"
  | "afterAggregate"
  | "afterCreate"
  | "afterUpdate"
  | "afterDelete";

export function buildHookContext(
  db: Xansql,
  model: Model,
  action: XansqlModelHookAction,
): XansqlModelHookContext {
  const shard = db.getShard();
  return {
    db,
    model: model.constructor.name,
    table: model.table,
    action,
    ...(shard !== undefined ? { shard } : {}),
  };
}

export async function runBeforeModelHook<TArgs>(
  db: Xansql,
  model: Model,
  action: XansqlModelHookAction,
  hookName: BeforeHookName,
  args: TArgs,
): Promise<TArgs> {
  const globalHook = db.config.hooks?.[hookName] as
    | XansqlBeforeHook<TArgs>
    | undefined;
  const modelHook = (model as unknown as Record<string, unknown>)[hookName] as
    | XansqlBeforeHook<TArgs>
    | undefined;

  if (!globalHook && typeof modelHook !== "function") {
    return args;
  }

  const ctx = buildHookContext(db, model, action);
  let current = args;

  if (globalHook) {
    const next = await globalHook(current, ctx);
    if (next !== undefined) {
      current = next;
    }
  }

  if (typeof modelHook === "function") {
    const next = await modelHook.call(model, current, ctx);
    if (next !== undefined) {
      current = next;
    }
  }

  return current;
}

export async function runAfterModelHook<TResult, TArgs>(
  db: Xansql,
  model: Model,
  action: XansqlModelHookAction,
  hookName: AfterHookName,
  results: TResult,
  args: TArgs,
): Promise<TResult> {
  const modelHook = (model as unknown as Record<string, unknown>)[hookName] as
    | XansqlAfterHook<TResult, TArgs>
    | undefined;
  const globalHook = db.config.hooks?.[hookName] as
    | XansqlAfterHook<TResult, TArgs>
    | undefined;

  if (typeof modelHook !== "function" && !globalHook) {
    return results;
  }

  const ctx = buildHookContext(db, model, action);
  let current = results;

  if (typeof modelHook === "function") {
    const next = await modelHook.call(model, current, args, ctx);
    if (next !== undefined) {
      current = next;
    }
  }

  if (globalHook) {
    const next = await globalHook(current, args, ctx);
    if (next !== undefined) {
      current = next;
    }
  }

  return current;
}
