import XQLField, { isPlainObject, SUBSCRIBE } from "./XQLField.js";

export type XQLObjectShape = Record<string, XQLField<any>>;

export type InferObjectShape<T extends XQLObjectShape> = {
  [K in keyof T]: T[K]["_valueType"];
};

class XQLObject<const T extends XQLObjectShape> extends XQLField<
  InferObjectShape<T>
> {
  constructor(public readonly shape: T) {
    super("object");
    this[SUBSCRIBE]("shape", (val, field) => {
      if (!isPlainObject(val)) {
        throw new Error(`${field ?? "Value"} must be an object`);
      }
      for (const [key, fieldSchema] of Object.entries(this.shape)) {
        const path = field ? `${field}.${key}` : key;
        fieldSchema.validate(val[key], path);
      }
    });
  }
}

export default XQLObject;
