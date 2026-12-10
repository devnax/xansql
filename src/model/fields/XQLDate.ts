import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLDate extends XQLField<Date> {
  constructor() {
    super("date");
    this[SUBSCRIBE]("type", (val, field) => {
      if (!(val instanceof Date) || Number.isNaN(val.getTime())) {
        throw new Error(`${field ?? "Value"} must be a valid Date`);
      }
    });
  }

  now() {
    this.meta.defaultNow = true;
    return this.default(() => new Date());
  }

  onUpdate(): this & { readonly _optionalCreate?: true } {
    this.meta.onUpdate = true;
    return this as this & { readonly _optionalCreate?: true };
  }

  min(date: Date) {
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.getTime() < date.getTime()) {
        throw new Error(
          `${field ?? "Value"} must be on or after ${date.toISOString()}`,
        );
      }
    });
    return this;
  }

  max(date: Date) {
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.getTime() > date.getTime()) {
        throw new Error(
          `${field ?? "Value"} must be on or before ${date.toISOString()}`,
        );
      }
    });
    return this;
  }
}

export default XQLDate;
