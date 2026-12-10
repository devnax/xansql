import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, {
  type InferFieldOutput,
  isPlainObject,
  SUBSCRIBE,
  TRANSFORM,
} from "./XQLField.js";

class XQLRecord<
  V extends XQLField<any>,
  K extends XQLField<PropertyKey> = XQLField<string>,
> extends XQLField<Record<K["_valueType"], V["_valueType"]>> {
  declare readonly _outputType: Record<
    InferFieldOutput<K>,
    InferFieldOutput<V>
  >;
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
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a record object (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
      for (const [k, v] of Object.entries(val)) {
        const path = field ? `${field}.${k}` : k;
        this.keySchema?.validate(k, `${path} (key)`);
        this.valueSchema.validate(v, path);
      }
    });
  }

  [TRANSFORM](value: unknown, row: Record<string, unknown>): unknown {
    let current = value;
    if (isPlainObject(current)) {
      const transformed: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(current)) {
        const nextKey = this.keySchema
          ? String(this.keySchema[TRANSFORM](k, row))
          : k;
        const nextVal = this.valueSchema[TRANSFORM](v, row);
        if (nextVal !== undefined) {
          transformed[nextKey] = nextVal;
        }
      }
      current = transformed;
    }
    return super[TRANSFORM](current, row);
  }
}

export default XQLRecord;
