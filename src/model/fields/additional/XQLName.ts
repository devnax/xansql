import XQLString from "../XQLString.js";

const NAME_REGEX = /^[a-zA-Z\s'-]+$/;

class XQLName extends XQLString {
  constructor() {
    super();
    this.min(1).max(100).regex(NAME_REGEX, "Invalid name format");
  }
}

export default XQLName;
