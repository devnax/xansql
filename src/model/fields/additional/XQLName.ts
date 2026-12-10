import { formatFieldLabel } from "../../../XansqlError.js";
import XQLString from "../XQLString.js";

const NAME_REGEX = /^[a-zA-Z\s'-]+$/;

class XQLName extends XQLString {
  constructor() {
    super();
    this.min(1)
      .max(100)
      .regex(
        NAME_REGEX,
        (field) => `${formatFieldLabel(field)} has an invalid name format.`,
      );
  }
}

export default XQLName;
