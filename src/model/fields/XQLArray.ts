import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLArray<T extends XQLField<any>> extends XQLField<T["_valueType"][]> {
  constructor(public readonly item: T) {
    super("array");
    this[SUBSCRIBE]("array", (val, field) => {
      if (!Array.isArray(val)) {
        throw new Error(`${field ?? "Value"} must be an array`);
      }
      val.forEach((el, index) => {
        const path = field ? `${field}[${index}]` : `[${index}]`;
        this.item.validate(el, path);
      });
    });
  }

  min(length: number) {
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.length < length) {
        throw new Error(
          `${field ?? "Value"} must have at least ${length} items`,
        );
      }
    });
    return this;
  }

  max(length: number) {
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.length > length) {
        throw new Error(
          `${field ?? "Value"} must have at most ${length} items`,
        );
      }
    });
    return this;
  }

  length(exactLength: number) {
    this[SUBSCRIBE]("length", (val, field) => {
      if (val.length !== exactLength) {
        throw new Error(
          `${field ?? "Value"} must have exactly ${exactLength} items`,
        );
      }
    });
    return this;
  }
}

export default XQLArray;
