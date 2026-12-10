import { formatFieldLabel } from "../../../XansqlError.js";
import XQLString from "../XQLString.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class XQLUuid extends XQLString {
  constructor() {
    super();
    this.length(36).regex(
      UUID_REGEX,
      (field) => `${formatFieldLabel(field)} must be a valid UUID.`,
    );
  }
}

export default XQLUuid;
