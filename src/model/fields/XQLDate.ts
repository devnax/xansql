import { XansqlError, formatFieldLabel } from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLDate extends XQLField<Date> {
  constructor() {
    super("date");
    this[SUBSCRIBE]("type", (val, field) => {
      if (!(val instanceof Date) || Number.isNaN(val.getTime())) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a valid Date.`,
          { code: "INVALID_TYPE", field },
        );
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
    this.meta.minDate = date;
    this[SUBSCRIBE]("min", (val, field) => {
      if (val.getTime() < date.getTime()) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be on or after ${date.toISOString()}.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  max(date: Date) {
    this.meta.maxDate = date;
    this[SUBSCRIBE]("max", (val, field) => {
      if (val.getTime() > date.getTime()) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be on or before ${date.toISOString()}.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }
}

export default XQLDate;
