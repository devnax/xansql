import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLBinary extends XQLField<Uint8Array> {
  constructor() {
    super("binary");
    this[SUBSCRIBE]("type", (val, field) => {
      if (!(val instanceof Uint8Array)) {
        throw new Error(`${field ?? "Value"} must be a Uint8Array or Buffer`);
      }
    });
  }

  maxSize(bytes: number) {
    this.meta.length = bytes;
    this[SUBSCRIBE]("maxSize", (val, field) => {
      if (val.byteLength > bytes) {
        throw new Error(
          `${field ?? "Value"} must be at most ${bytes} bytes`,
        );
      }
    });
    return this;
  }
}

export default XQLBinary;
