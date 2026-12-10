import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, {
  type InferFieldOutput,
  SUBSCRIBE,
  TRANSFORM,
} from "./XQLField.js";

class XQLArray<T extends XQLField<any>> extends XQLField<T["_valueType"][]> {
  declare readonly _outputType: InferFieldOutput<T>[];
  constructor(public readonly item: T) {
    super("array");
    this[SUBSCRIBE]("array", (val, field) => {
      if (!Array.isArray(val)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be an array (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
      val.forEach((el, index) => {
        const path = field ? `${field}[${index}]` : `[${index}]`;
        this.item.validate(el, path);
      });
    });
  }

  min(length: number) {
    this.meta.minItems = length;
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.length < length) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must have at least ${length} items.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  max(length: number) {
    this.meta.maxItems = length;
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.length > length) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must have at most ${length} items.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  length(exactLength: number) {
    this.meta.minItems = exactLength;
    this.meta.maxItems = exactLength;
    this[SUBSCRIBE]("length", (val, field) => {
      if (val.length !== exactLength) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must have exactly ${exactLength} items.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  [TRANSFORM](value: unknown, row: Record<string, unknown>): unknown {
    const current = Array.isArray(value)
      ? value.map((el) => this.item[TRANSFORM](el, row))
      : value;
    return super[TRANSFORM](current, row);
  }
}

export default XQLArray;
