import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLJson<T = Record<string, unknown>> extends XQLField<T> {
  constructor() {
    super("json");
    this[SUBSCRIBE]("type", (val, field) => {
      try {
        JSON.stringify(val);
      } catch {
        throw new Error(`${field ?? "Value"} must be JSON-serializable`);
      }
    });
  }
}

export default XQLJson;
