import XQLField, { SUBSCRIBE } from "./XQLField.js";

export type InferTupleItems<T extends readonly XQLField<any>[]> = {
  -readonly [K in keyof T]: T[K] extends XQLField<any>
    ? T[K]["_valueType"]
    : never;
};

class XQLTuple<const T extends readonly XQLField<any>[]> extends XQLField<
  InferTupleItems<T>
> {
  constructor(public readonly items: T) {
    super("tuple");
    this[SUBSCRIBE]("tuple", (val, field) => {
      if (!Array.isArray(val) || val.length !== this.items.length) {
        throw new Error(
          `${field ?? "Value"} must be a tuple of length ${this.items.length}`,
        );
      }
      this.items.forEach((itemSchema, index) => {
        const path = field ? `${field}[${index}]` : `[${index}]`;
        itemSchema.validate(val[index], path);
      });
    });
  }
}

export default XQLTuple;
