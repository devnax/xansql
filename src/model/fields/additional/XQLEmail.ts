import XQLString from "../XQLString.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class XQLEmail extends XQLString {
  constructor() {
    super(255);
    this.regex(EMAIL_REGEX, "Invalid email address");
  }
}

export default XQLEmail;
