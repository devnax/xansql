import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLBinary extends XQLField<Uint8Array> {
  constructor() {
    super("binary");
    this[SUBSCRIBE]("type", (val, field) => {
      if (!(val instanceof Uint8Array)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a Uint8Array or Buffer (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
    });
  }

  maxSize(bytes: number) {
    this.meta.length = bytes;
    this[SUBSCRIBE]("maxSize", (val, field) => {
      if (val.byteLength > bytes) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be at most ${bytes} bytes.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }
}

export default XQLBinary;
