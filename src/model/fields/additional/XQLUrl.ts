import { XansqlError, formatFieldLabel } from "../../../XansqlError.js";
import { SUBSCRIBE } from "../XQLField.js";
import XQLString from "../XQLString.js";

class XQLUrl extends XQLString {
  constructor() {
    super();
    this[SUBSCRIBE]("url", (val, field) => {
      try {
        new URL(val);
      } catch {
        throw new XansqlError(
          `${formatFieldLabel(field)} must be a valid URL.`,
          { code: "INVALID_FORMAT", field },
        );
      }
    });
  }
}

export default XQLUrl;
