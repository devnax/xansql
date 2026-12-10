import XQLField, { SUBSCRIBE } from "./XQLField.js";

class XQLFile extends XQLField<File> {
  constructor(maxSizeBytes?: number) {
    super("file");
    this[SUBSCRIBE]("type", (val, field) => {
      if (typeof File === "undefined" || !(val instanceof File)) {
        throw new Error(`${field ?? "Value"} must be a File`);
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
        throw new Error(
          `${field ?? "File"} size must be at most ${bytes} bytes`,
        );
      }
    });
    return this;
  }

  mime(types: readonly string[]) {
    this.meta.mimeTypes = types;
    this[SUBSCRIBE]("mime", (val, field) => {
      if (!types.includes(val.type)) {
        throw new Error(
          `${field ?? "File"} type must be one of: ${types.join(", ")}`,
        );
      }
    });
    return this;
  }
}

export default XQLFile;
