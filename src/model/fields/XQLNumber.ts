import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLNumber extends XQLField<number> {
  constructor() {
    super("number");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "number" || Number.isNaN(val)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a valid number (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
    });
  }

  int() {
    this.meta.numericMode = "int";
    this[SUBSCRIBE]("int", (val, field) => {
      if (!Number.isInteger(val)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be an integer.`,
          { code: "INVALID_TYPE", field },
        );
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
    this.meta.min = value;
    this[SUBSCRIBE]("min", (val, field) => {
      if (val < value) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be at least ${value}.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  max(value: number) {
    this.meta.max = value;
    this[SUBSCRIBE]("max", (val, field) => {
      if (val > value) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be at most ${value}.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  positive() {
    return this.min(0);
  }
}

export default XQLNumber;
