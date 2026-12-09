import XQLField, { SUBSCRIBE } from "./XQLField";

class XQLID extends XQLField<number> {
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
