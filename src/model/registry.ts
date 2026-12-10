import type Xansql from "../Xansql.js";
import type Model from "./Model.js";
import type XQLField from "./fields/XQLField.js";
import type { RelationConstructor } from "./types.js";

const MODEL_DB = new WeakMap<Model, Xansql>();

export function attachModelDb(model: Model, db: Xansql): void {
  MODEL_DB.set(model, db);
}

export function getModelDb(model: Model): Xansql {
  const db = MODEL_DB.get(model);
  if (!db) {
    throw new Error(
      `Model "${model.table}" is not bound to a Xansql instance. Register it with db.model(${model.constructor.name}).`,
    );
  }
  return db;
}

export function resolveRelationModel(
  parent: Model,
  SchemaClass: RelationConstructor,
): Model {
  const db = getModelDb(parent);
  for (const registered of db.models.values()) {
    if (registered.constructor === SchemaClass) {
      return registered;
    }
  }
  return db.model(SchemaClass as new () => Model);
}

export function findPrimaryKeyColumn(model: Model): string {
  for (const [col, field] of Object.entries(model.schema)) {
    const meta = (field as XQLField<any>).meta;
    if (meta?.primary || meta?.kind === "id") {
      return col;
    }
  }
  return "id";
}
