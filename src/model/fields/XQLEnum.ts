import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLEnum<T extends readonly string[]> extends XQLField<T[number]> {
  constructor(public readonly values: T) {
    super("enum");
    this.meta.enumValues = values;
    this[SUBSCRIBE]("enum", (val, field) => {
      if (!values.includes(val)) {
        throw new Error(
          `${field ?? "Value"} must be one of: ${values.join(", ")}`,
        );
      }
    });
  }
}

export default XQLEnum;
