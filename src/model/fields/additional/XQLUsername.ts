import { formatFieldLabel } from "../../../XansqlError.js";
import XQLString from "../XQLString.js";

const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;

class XQLUsername extends XQLString {
  constructor() {
    super();
    this.min(3)
      .max(30)
      .unique()
      .index()
      .regex(
        USERNAME_REGEX,
        (field) => `${formatFieldLabel(field)} has an invalid username format.`,
      );
  }
}

export default XQLUsername;
