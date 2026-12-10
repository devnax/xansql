import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLID extends XQLField<number> {
  declare readonly _isId: true;

  constructor() {
    super("id");
    this.meta.primary = true;
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "number" || !Number.isInteger(val) || val < 1) {
        throw new Error(`${field ?? "ID"} must be a positive integer`);
      }
    });
  }
}

export default XQLID;
