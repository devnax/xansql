import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLString extends XQLField<string> {
  constructor(length?: number) {
    super("string");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "string") {
        throw new Error(`${field ?? "Value"} must be a string`);
      }
    });

    if (length !== undefined) {
      this.max(length);
    }
  }

  min(length: number) {
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.length < length) {
        throw new Error(
          `${field ?? "Value"} must be at least ${length} characters`,
        );
      }
    });
    return this;
  }

  max(length: number) {
    this.meta.length = length;
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.length > length) {
        throw new Error(
          `${field ?? "Value"} must be at most ${length} characters`,
        );
      }
    });
    return this;
  }

  length(exactLength: number) {
    this.meta.length = exactLength;
    this[SUBSCRIBE]("length", (val, field) => {
      if (val.length !== exactLength) {
        throw new Error(
          `${field ?? "Value"} must be exactly ${exactLength} characters`,
        );
      }
    });
    return this;
  }

  regex(pattern: RegExp, message?: string) {
    this[SUBSCRIBE](`regex:${pattern.source}`, (val, field) => {
      if (!pattern.test(val)) {
        throw new Error(message ?? `${field ?? "Value"} has invalid format`);
      }
    });
    return this;
  }
}

export default XQLString;
