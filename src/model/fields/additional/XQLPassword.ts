import { formatFieldLabel } from "../../../XansqlError.js";
import XQLString from "../XQLString.js";

const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*(),.?":{}|<>]).+$/;

class XQLPassword extends XQLString {
  constructor(strong = false) {
    super();
    this.min(8).max(128);
    if (strong) {
      this.strong();
    }
  }

  strong() {
    this.meta.strongPassword = true;
    return this.regex(
      STRONG_PASSWORD_REGEX,
      (field) =>
        `${formatFieldLabel(field, "Password")} must include uppercase, lowercase, number, and special character.`,
    );
  }
}

export default XQLPassword;
