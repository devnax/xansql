import XQLField, { isPlainObject, SUBSCRIBE } from "./XQLField.js";

class XQLRecord<
  V extends XQLField<any>,
  K extends XQLField<PropertyKey> = XQLField<string>,
> extends XQLField<Record<K["_valueType"], V["_valueType"]>> {
  readonly keySchema?: K;
  readonly valueSchema: V;

  constructor(keyOrValue: K | V, value?: V) {
    super("record");
    if (value) {
      this.keySchema = keyOrValue as K;
      this.valueSchema = value;
    } else {
      this.valueSchema = keyOrValue as V;
    }

    this[SUBSCRIBE]("record", (val, field) => {
      if (!isPlainObject(val)) {
        throw new Error(`${field ?? "Value"} must be a record object`);
      }
      for (const [k, v] of Object.entries(val)) {
        const path = field ? `${field}.${k}` : k;
        this.keySchema?.validate(k, `${path} (key)`);
        this.valueSchema.validate(v, path);
      }
    });
  }
}

export default XQLRecord;
