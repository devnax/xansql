import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLNumber extends XQLField<number> {
  constructor() {
    super("number");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "number" || Number.isNaN(val)) {
        throw new Error(`${field ?? "Value"} must be a valid number`);
      }
    });
  }

  int() {
    this.meta.numericMode = "int";
    this[SUBSCRIBE]("int", (val, field) => {
      if (!Number.isInteger(val)) {
        throw new Error(`${field ?? "Value"} must be an integer`);
      }
    });
    return this;
  }

  float() {
    this.meta.numericMode = "float";
    return this;
  }

  decimal(precision: number, scale: number) {
    this.meta.numericMode = "decimal";
    this.meta.precision = precision;
    this.meta.scale = scale;
    return this;
  }

  min(value: number) {
    this[SUBSCRIBE]("min", (val, field) => {
      if (val < value) {
        throw new Error(`${field ?? "Value"} must be at least ${value}`);
      }
    });
    return this;
  }

  max(value: number) {
    this[SUBSCRIBE]("max", (val, field) => {
      if (val > value) {
        throw new Error(`${field ?? "Value"} must be at most ${value}`);
      }
    });
    return this;
  }

  positive() {
    return this.min(0);
  }
}

export default XQLNumber;
