import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLString extends XQLField<string> {
  constructor(length?: number) {
    super("string");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "string") {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a string (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
    });

    if (length !== undefined) {
      this.max(length);
    }
  }

  min(length: number) {
    this.meta.minLength = length;
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.length < length) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be at least ${length} characters.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  max(length: number) {
    this.meta.length = length;
    this.meta.maxLength = length;
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.length > length) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be at most ${length} characters.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  length(exactLength: number) {
    this.meta.length = exactLength;
    this.meta.exactLength = exactLength;
    this[SUBSCRIBE]("length", (val, field) => {
      if (val.length !== exactLength) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be exactly ${exactLength} characters.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  regex(pattern: RegExp, message?: string | ((field?: string) => string)) {
    this[SUBSCRIBE](`regex:${pattern.source}`, (val, field) => {
      if (!pattern.test(val)) {
        const msg =
          typeof message === "function"
            ? message(field)
            : (message ?? `${formatFieldLabel(field)} has an invalid format.`);
        throw new XansqlError(msg, { code: "INVALID_FORMAT", field });
      }
    });
    return this;
  }
}

export default XQLString;
