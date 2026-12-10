import { XansqlError, formatFieldLabel } from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLJson<T = Record<string, unknown>> extends XQLField<T> {
  constructor() {
    super("json");
    this[SUBSCRIBE]("type", (val, field) => {
      try {
        JSON.stringify(val);
      } catch {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be JSON-serializable.`,
          { code: "INVALID_TYPE", field },
        );
      }
    });
  }
}

export default XQLJson;
