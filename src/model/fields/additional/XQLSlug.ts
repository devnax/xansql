import { formatFieldLabel } from "../../../XansqlError.js";
import XQLString from "../XQLString.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

class XQLSlug extends XQLString {
  constructor() {
    super();
    this.regex(
      SLUG_REGEX,
      (field) => `${formatFieldLabel(field)} has an invalid slug format.`,
    );
  }
}

export default XQLSlug;
