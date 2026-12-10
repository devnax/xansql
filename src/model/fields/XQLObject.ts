import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, {
  type InferFieldOutput,
  isPlainObject,
  SUBSCRIBE,
  TRANSFORM,
} from "./XQLField.js";

export type XQLObjectShape = Record<string, XQLField<any>>;

export type InferObjectShape<T extends XQLObjectShape> = {
  [K in keyof T]: T[K]["_valueType"];
};

export type InferOutputObjectShape<T extends XQLObjectShape> = {
  [K in keyof T]: InferFieldOutput<T[K]>;
};

class XQLObject<const T extends XQLObjectShape> extends XQLField<
  InferObjectShape<T>
> {
  declare readonly _outputType: InferOutputObjectShape<T>;
  constructor(public readonly shape: T) {
    super("object");
    this[SUBSCRIBE]("shape", (val, field) => {
      if (!isPlainObject(val)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be an object (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
      for (const [key, fieldSchema] of Object.entries(this.shape)) {
        const path = field ? `${field}.${key}` : key;
        fieldSchema.validate(val[key], path);
      }
    });
  }

  [TRANSFORM](value: unknown, row: Record<string, unknown>): unknown {
    let current = value;
    if (isPlainObject(current)) {
      const transformed: Record<string, unknown> = { ...current };
      for (const [key, fieldSchema] of Object.entries(this.shape)) {
        if (!Object.prototype.hasOwnProperty.call(transformed, key)) continue;
        const nextVal = fieldSchema[TRANSFORM](transformed[key], row);
        if (nextVal === undefined) {
          delete transformed[key];
        } else {
          transformed[key] = nextVal;
        }
      }
      current = transformed;
    }
    return super[TRANSFORM](current, row);
  }
}

export default XQLObject;
