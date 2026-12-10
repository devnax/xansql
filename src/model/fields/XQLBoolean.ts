import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLBoolean extends XQLField<boolean> {
  constructor() {
    super("boolean");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof val !== "boolean") {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a boolean (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
    });
  }
}

export default XQLBoolean;
