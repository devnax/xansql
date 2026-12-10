import { XansqlError, formatFieldLabel } from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLEnum<T extends readonly string[]> extends XQLField<T[number]> {
  constructor(public readonly values: T) {
    super("enum");
    this.meta.enumValues = values;
    this[SUBSCRIBE]("enum", (val, field) => {
      if (!values.includes(val)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be one of: ${values.join(", ")}.`,
          { code: "INVALID_VALUE", field },
        );
      }
    });
  }
}

export default XQLEnum;
