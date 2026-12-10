import {
  XansqlError,
  formatFieldLabel,
  getValueTypeLabel,
} from "../../XansqlError.js";
import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLFile extends XQLField<File> {
  constructor(maxSizeBytes?: number) {
    super("file");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof File === "undefined" || !(val instanceof File)) {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a File (received ${getValueTypeLabel(val)}).`,
          { code: "INVALID_TYPE", field },
        );
      }
    });

    if (maxSizeBytes !== undefined) {
      this.maxSize(maxSizeBytes);
    }
  }

  maxSize(bytes: number) {
    this.meta.length = bytes;
    this[SUBSCRIBE]("maxSize", (val, field) => {
      if (val.size > bytes) {
        throw new XansqlError(
          `${formatFieldLabel(field, "File")} size must be at most ${bytes} bytes.`,
          { code: "INVALID_RANGE", field },
        );
      }
    });
    return this;
  }

  mime(types: readonly string[]) {
    this.meta.mimeTypes = types;
    this[SUBSCRIBE]("mime", (val, field) => {
      if (!types.includes(val.type)) {
        throw new XansqlError(
          `${formatFieldLabel(field, "File")} type must be one of: ${types.join(", ")}.`,
          { code: "INVALID_VALUE", field },
        );
      }
    });
    return this;
  }
}

export default XQLFile;
