import { XansqlError, formatFieldLabel } from "../../XansqlError.js";
import XQLField, {
  type InferFieldOutput,
  SUBSCRIBE,
  TRANSFORM,
} from "./XQLField.js";

export type InferTupleItems<T extends readonly XQLField<any>[]> = {
  -readonly [K in keyof T]: T[K] extends XQLField<any>
    ? T[K]["_valueType"]
    : never;
};

export type InferOutputTupleItems<T extends readonly XQLField<any>[]> = {
  -readonly [K in keyof T]: T[K] extends XQLField<any>
    ? InferFieldOutput<T[K]>
    : never;
};

class XQLTuple<const T extends readonly XQLField<any>[]> extends XQLField<
  InferTupleItems<T>
> {
  declare readonly _outputType: InferOutputTupleItems<T>;
  constructor(public readonly items: T) {
    super("tuple");
    this[SUBSCRIBE]("tuple", (val, field) => {
      if (!Array.isArray(val) || val.length !== this.items.length) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a tuple of length ${this.items.length}.`,
          { code: "INVALID_TYPE", field },
        );
      }
      this.items.forEach((itemSchema, index) => {
        const path = field ? `${field}[${index}]` : `[${index}]`;
        itemSchema.validate(val[index], path);
      });
    });
  }

  [TRANSFORM](value: unknown, row: Record<string, unknown>): unknown {
    const current = Array.isArray(value)
      ? value.map((el, index) => {
          const itemSchema = this.items[index];
          return itemSchema ? itemSchema[TRANSFORM](el, row) : el;
        })
      : value;
    return super[TRANSFORM](current, row);
  }
}

export default XQLTuple;
