import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLBoolean extends XQLField<boolean> {
  constructor() {
    super("boolean");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "boolean") {
        throw new Error(`${field ?? "Value"} must be a boolean`);
      }
    });
  }
}

export default XQLBoolean;
