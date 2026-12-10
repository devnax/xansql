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
      throw new Error(
        `${field ?? "Value"} does not match any allowed union type`,
      );
    });
  }
}

export default XQLUnion;
