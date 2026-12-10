import { XansqlError, formatFieldLabel } from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLUnion<const T extends readonly XQLField<any>[]> extends XQLField<
  T[number]["_valueType"]
> {
  constructor(public readonly types: T) {
    super("union");
    this[SUBSCRIBE]("union", (val, field) => {
      for (const schema of this.types) {
        try {
          schema.validate(val, field);
          return;
        } catch {
          // try next union member
        }
      }
      throw new XansqlError(
        `${formatFieldLabel(field)} does not match any allowed union type.`,
        { code: "INVALID_TYPE", field },
      );
    });
  }
}

export default XQLUnion;
